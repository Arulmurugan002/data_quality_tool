"""
app.py
======
FastAPI application entry point.
Registers all route modules, configures CORS middleware,
sets up exception handlers, serves the built React frontend,
and provides health check endpoint.

Usage:
    Development:
        uvicorn backend.app:app --reload --port 8000

    Production:
        uvicorn backend.app:app --host 0.0.0.0 --port 8000 --workers 4
"""
import matplotlib
matplotlib.use('Agg')

import os
import sys
from datetime import datetime
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, FileResponse
from fastapi.staticfiles import StaticFiles

from backend.models.database import init_db
from backend.routes.upload import router as upload_router
from backend.routes.assess import router as assess_router
from backend.routes.results import router as results_router
from backend.routes.dashboard import router as dashboard_router
from backend.routes.config_routes import router as config_router
from backend.routes.history import router as history_router
from backend.routes.ticket_compliance import router as compliance_router

# ---------------------------------------------------------------------------
# Path to the built React frontend
# ---------------------------------------------------------------------------

# Resolve the project root (parent of backend/)
PROJECT_ROOT = Path(__file__).resolve().parent.parent
FRONTEND_DIST = PROJECT_ROOT / "frontend" / "dist"

# ---------------------------------------------------------------------------
# Lifespan — startup and shutdown events
# ---------------------------------------------------------------------------

@asynccontextmanager
async def lifespan(app: FastAPI):
    """
    @brief Application lifespan handler for startup and shutdown.
    @param app The FastAPI application instance.
    @details
    Startup:
        - Ensures database tables exist
        - Checks if frontend build exists
        - Logs startup message
    Shutdown:
        - Logs shutdown message
    """
    # --- Startup ---
    init_db()

    # Check if frontend build exists
    frontend_ready = (FRONTEND_DIST / "index.html").exists()

    print("=" * 60)
    print("  SIEMENS Data Quality Assessment Tool — Server")
    print("=" * 60)
    print(f"  Started at : {datetime.utcnow().strftime('%Y-%m-%d %H:%M:%S')} UTC")
    print(f"  App URL    : http://localhost:8000")
    print(f"  Swagger UI : http://localhost:8000/docs")
    print(f"  ReDoc      : http://localhost:8000/redoc")
    print(f"  Health     : http://localhost:8000/api/health")
    print(f"  Frontend   : {'Serving built React app' if frontend_ready else 'NOT FOUND — run setup.bat'}")
    print("=" * 60)

    yield

    # --- Shutdown ---
    print("\n[DQT] Server shutting down...")

# ---------------------------------------------------------------------------
# FastAPI app initialization
# ---------------------------------------------------------------------------

app = FastAPI(
    title="Siemens Data Quality Assessment Tool",
    description=(
        "REST API for the Siemens Data Quality Assessment Tool (DQT). "
        "Upload input files, run quality assessments, view results, "
        "manage configuration, and track historical trends."
    ),
    version="2.0.0",
    docs_url="/docs",
    redoc_url="/redoc",
    lifespan=lifespan,
    responses={
        500: {
            "description": "Internal Server Error",
            "content": {
                "application/json": {
                    "example": {
                        "success": False,
                        "error": "Internal server error",
                        "detail": "An unexpected error occurred.",
                    }
                }
            },
        }
    },
)

# ---------------------------------------------------------------------------
# CORS middleware — allows React frontend to call the API
# ---------------------------------------------------------------------------

# Allowed origins for CORS
ALLOWED_ORIGINS: list[str] = [
    "http://localhost:3000",      # React dev server (Vite default)
    "http://localhost:5173",      # React dev server (Vite alternate)
    "http://localhost:5174",      # React dev server (Vite alternate)
    "http://localhost:8000",      # Self — when frontend is served by FastAPI
    "http://127.0.0.1:3000",
    "http://127.0.0.1:5173",
    "http://127.0.0.1:5174",
    "http://127.0.0.1:8000",     # Self — when frontend is served by FastAPI
]

# Allow additional origins from environment variable
env_origins = os.environ.get("DQT_CORS_ORIGINS", "")
if env_origins:
    ALLOWED_ORIGINS.extend(
        origin.strip() for origin in env_origins.split(",") if origin.strip()
    )

app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=["Content-Disposition"],  # For file download filenames
)

# ---------------------------------------------------------------------------
# Global exception handler
# ---------------------------------------------------------------------------

@app.exception_handler(Exception)
async def global_exception_handler(
    request: Request, exc: Exception
) -> JSONResponse:
    """
    @brief Catches all unhandled exceptions and returns a clean JSON response.
    @param request The incoming HTTP request.
    @param exc The unhandled exception.
    @return JSONResponse with error details.
    @details
    Prevents stack traces from leaking to the client.
    Logs the full exception for debugging.
    """
    print(f"[DQT ERROR] {request.method} {request.url} — {str(exc)}")

    return JSONResponse(
        status_code=500,
        content={
            "success": False,
            "error": "Internal server error",
            "detail": str(exc) if os.environ.get("DQT_DEBUG") else (
                "An unexpected error occurred. Check server logs for details."
            ),
        },
    )

# ---------------------------------------------------------------------------
# Register API route modules (MUST be before static file mount)
# ---------------------------------------------------------------------------

app.include_router(upload_router)
app.include_router(assess_router)
app.include_router(results_router)
app.include_router(dashboard_router)
app.include_router(config_router)
app.include_router(history_router)
app.include_router(compliance_router)

# ---------------------------------------------------------------------------
# Health check endpoint
# ---------------------------------------------------------------------------

@app.get(
    "/api/health",
    tags=["System"],
    summary="Health check",
    description="Check if the API server is running and healthy.",
)
def health_check() -> dict:
    """
    @brief Health check endpoint.
    @return Dictionary with server status and metadata.
    """
    return {
        "status": "healthy",
        "app": "Siemens Data Quality Assessment Tool",
        "version": "2.0.0",
        "timestamp": datetime.utcnow().isoformat(),
    }

# ---------------------------------------------------------------------------
# Serve React frontend (built static files)
# ---------------------------------------------------------------------------

if FRONTEND_DIST.exists() and (FRONTEND_DIST / "index.html").exists():
    # Mount static assets (JS, CSS, images) at /assets
    assets_dir = FRONTEND_DIST / "assets"
    if assets_dir.exists():
        app.mount(
            "/assets",
            StaticFiles(directory=str(assets_dir)),
            name="frontend-assets",
        )

    # Serve other static files in dist root (favicon, manifest, etc.)
    @app.get("/favicon.ico", include_in_schema=False)
    async def favicon():
        """Serve favicon from frontend build."""
        favicon_path = FRONTEND_DIST / "favicon.ico"
        if favicon_path.exists():
            return FileResponse(str(favicon_path))
        return JSONResponse(status_code=404, content={"detail": "Not found"})

    @app.get("/vite.svg", include_in_schema=False)
    async def vite_svg():
        """Serve Vite SVG from frontend build."""
        svg_path = FRONTEND_DIST / "vite.svg"
        if svg_path.exists():
            return FileResponse(str(svg_path))
        return JSONResponse(status_code=404, content={"detail": "Not found"})

    # -----------------------------------------------------------------------
    # Catch-all route — serves index.html for all non-API routes
    # This enables React Router (client-side routing) to work properly.
    # MUST be the LAST route registered.
    # -----------------------------------------------------------------------
    @app.get("/{full_path:path}", include_in_schema=False)
    async def serve_react_app(request: Request, full_path: str):
        """
        @brief Catch-all route to serve the React SPA.
        @param request The incoming HTTP request.
        @param full_path The requested URL path.
        @return FileResponse with index.html for client-side routing.
        @details
        - If the path matches a real file in dist/, serve that file
        - Otherwise, serve index.html (React Router handles the route)
        - API routes (/api/*) are handled by routers above, so they
          never reach this catch-all
        """
        # Check if it's a real file in the dist directory
        file_path = FRONTEND_DIST / full_path
        if file_path.exists() and file_path.is_file():
            return FileResponse(str(file_path))

        # For all other routes, serve index.html (React Router handles it)
        return FileResponse(str(FRONTEND_DIST / "index.html"))

else:
    # Frontend not built — show helpful message at root
    @app.get(
        "/",
        tags=["System"],
        summary="Root endpoint",
        description="API root — frontend not built yet.",
    )
    def root() -> dict:
        """
        @brief Root endpoint when frontend is not built.
        @return Dictionary with setup instructions.
        """
        return {
            "message": "Siemens Data Quality Assessment Tool — API",
            "version": "2.0.0",
            "frontend": "Not built. Run setup.bat to build the frontend.",
            "docs": "/docs",
            "redoc": "/redoc",
            "health": "/api/health",
        }