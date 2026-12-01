"""
upload.py
=========
FastAPI route for file upload.
Handles multipart file uploads (.csv, .xlsx, .xls) and saves
them to the correct team input directory.
Now also captures file_last_modified from the browser's File API.

Endpoints:
    POST /api/upload/{team_id}  — Upload input file for a team
"""

import os
from datetime import datetime
from typing import Optional

from fastapi import APIRouter, UploadFile, File, Form, HTTPException, Depends
from sqlalchemy.orm import Session

from backend.models.database import get_db
from backend.models.schemas import UploadResponse, ErrorResponse
from backend.services.assessment_service import AssessmentService

# ---------------------------------------------------------------------------
# Router setup
# ---------------------------------------------------------------------------
router = APIRouter(prefix="/api/upload", tags=["Upload"])

# Service instance (shared across requests)
service = AssessmentService()

# Allowed file extensions
ALLOWED_EXTENSIONS = {".csv", ".xlsx", ".xls"}

# Max file size: 50 MB
MAX_FILE_SIZE = 50 * 1024 * 1024

# ---------------------------------------------------------------------------
# Endpoints
# ---------------------------------------------------------------------------

@router.post(
    "/{team_id}",
    response_model=UploadResponse,
    responses={
        400: {"model": ErrorResponse, "description": "Invalid file"},
        404: {"model": ErrorResponse, "description": "Team not found"},
        413: {"model": ErrorResponse, "description": "File too large"},
        500: {"model": ErrorResponse, "description": "Server error"},
    },
    summary="Upload input file for a team",
    description=(
        "Upload a .csv, .xlsx, or .xls file to the specified team's "
        "input directory. Optionally includes file_last_modified "
        "(epoch ms) from the browser's File.lastModified property."
    ),
)
async def upload_file(
    team_id: str,
    file: UploadFile = File(
        ...,
        description="Input file (.csv, .xlsx, or .xls)",
    ),
    file_last_modified: Optional[str] = Form(
        None,
        description=(
            "File's last modified timestamp from user's PC "
            "(epoch milliseconds from JavaScript File.lastModified)"
        ),
    ),
    db: Session = Depends(get_db),
) -> UploadResponse:
    """
    @brief Upload an input file for a specific team.
    @param team_id The team identifier (e.g., "wp" or "se").
    @param file The uploaded file (multipart form data).
    @param file_last_modified Epoch ms from browser's File.lastModified.
    @param db Database session (injected by FastAPI).
    @return UploadResponse with filename, size, path, and message.
    @raises HTTPException 400 if file extension is not allowed.
    @raises HTTPException 400 if no file is provided.
    @raises HTTPException 404 if team_id is invalid.
    @raises HTTPException 413 if file exceeds size limit.
    @raises HTTPException 500 if file save fails.
    """

    # -------------------------------------------------------------------------
    # Validate: file is provided
    # -------------------------------------------------------------------------
    if not file or not file.filename:
        raise HTTPException(
            status_code=400,
            detail="No file provided. Please select a file to upload.",
        )

    # -------------------------------------------------------------------------
    # Validate: file extension
    # -------------------------------------------------------------------------
    filename = file.filename
    file_ext = os.path.splitext(filename)[1].lower()

    if file_ext not in ALLOWED_EXTENSIONS:
        raise HTTPException(
            status_code=400,
            detail=(
                f"Unsupported file format: '{file_ext}'. "
                f"Allowed formats: {', '.join(sorted(ALLOWED_EXTENSIONS))}"
            ),
        )

    # -------------------------------------------------------------------------
    # Validate: team_id exists
    # -------------------------------------------------------------------------
    team_cfg, error = service.get_team_config(team_id)
    if team_cfg is None:
        raise HTTPException(
            status_code=404,
            detail=f"Team '{team_id}' not found in configuration.",
        )

    # -------------------------------------------------------------------------
    # Parse file_last_modified from browser (epoch milliseconds → datetime)
    # -------------------------------------------------------------------------
    parsed_file_modified = None
    if file_last_modified:
        try:
            epoch_ms = int(float(file_last_modified))
            parsed_file_modified = datetime.fromtimestamp(epoch_ms / 1000.0)
        except (ValueError, TypeError, OSError):
            # If parsing fails, silently ignore — not critical
            parsed_file_modified = None

    # -------------------------------------------------------------------------
    # Read file content and validate size
    # -------------------------------------------------------------------------
    try:
        file_content = await file.read()
    except Exception as e:
        raise HTTPException(
            status_code=500,
            detail=f"Failed to read uploaded file: {str(e)}",
        )

    file_size = len(file_content)

    if file_size == 0:
        raise HTTPException(
            status_code=400,
            detail="Uploaded file is empty.",
        )

    if file_size > MAX_FILE_SIZE:
        raise HTTPException(
            status_code=413,
            detail=(
                f"File size ({file_size / (1024 * 1024):.1f} MB) exceeds "
                f"maximum allowed size ({MAX_FILE_SIZE / (1024 * 1024):.0f} MB)."
            ),
        )

    # -------------------------------------------------------------------------
    # Save file to team input directory
    # -------------------------------------------------------------------------
    file_path, save_error = service.save_uploaded_file(
        team_id, file_content, filename
    )

    if file_path is None:
        raise HTTPException(
            status_code=500,
            detail=f"Failed to save file: {save_error}",
        )

    # -------------------------------------------------------------------------
    # Return success response
    # -------------------------------------------------------------------------
    return UploadResponse(
        filename=filename,
        file_size=file_size,
        file_path=file_path,
        team_id=team_id,
        file_last_modified=parsed_file_modified,
        message=(
            f"File '{filename}' uploaded successfully "
            f"for team '{team_cfg['name']}' "
            f"({file_size / 1024:.1f} KB)."
        ),
    )