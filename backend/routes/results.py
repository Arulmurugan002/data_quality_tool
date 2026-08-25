"""
results.py
==========
FastAPI routes for retrieving and downloading assessment results.
Handles paginated result listing, filtering, searching,
and file downloads (.xlsx and histogram .png).

Endpoints:
    GET  /api/results/{assessment_id}              — Get paginated results
    GET  /api/results/{assessment_id}/download      — Download output .xlsx
    GET  /api/results/{assessment_id}/histogram     — Download histogram .png
"""

import os
from typing import Optional

from fastapi import APIRouter, HTTPException, Depends, Query
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session

from backend.models.database import get_db
from backend.models.schemas import (
    AssessmentSummary,
    ResultItem,
    PaginatedResults,
    ErrorResponse,
)
from backend.services.assessment_service import AssessmentService

# ---------------------------------------------------------------------------
# Router setup
# ---------------------------------------------------------------------------
router = APIRouter(prefix="/api/results", tags=["Results"])

# Service instance (shared across requests)
service = AssessmentService()

# ---------------------------------------------------------------------------
# Helper — convert Assessment ORM object to AssessmentSummary schema
# ---------------------------------------------------------------------------

def _to_assessment_summary(assessment) -> AssessmentSummary:
    """
    @brief Convert an Assessment ORM object to an AssessmentSummary schema.
    @param assessment The Assessment database object.
    @return AssessmentSummary pydantic model.
    @details
    Centralizes the ORM-to-schema mapping to avoid code duplication.
    Handles all Column[type] to native type conversions.
    """
    return AssessmentSummary(
        id=int(assessment.id),  # type: ignore[arg-type]
        team_id=str(assessment.team_id),  # type: ignore[arg-type]
        team_name=str(assessment.team_name),  # type: ignore[arg-type]
        input_filename=str(assessment.input_filename),  # type: ignore[arg-type]
        total_input_count=int(assessment.total_input_count),  # type: ignore[arg-type]
        system_closed_count=int(assessment.system_closed_count),  # type: ignore[arg-type]
        assessed_count=int(assessment.assessed_count),  # type: ignore[arg-type]
        mean_rating=(
            float(assessment.mean_rating)  # type: ignore[arg-type]
            if assessment.mean_rating else None
        ),
        median_rating=(
            float(assessment.median_rating)  # type: ignore[arg-type]
            if assessment.median_rating else None
        ),
        std_rating=(
            float(assessment.std_rating)  # type: ignore[arg-type]
            if assessment.std_rating else None
        ),
        needs_improvement_count=(
            int(assessment.needs_improvement_count)  # type: ignore[arg-type]
            if assessment.needs_improvement_count else None
        ),
        needs_improvement_percent=(
            float(assessment.needs_improvement_percent)  # type: ignore[arg-type]
            if assessment.needs_improvement_percent else None
        ),
        status=str(assessment.status),  # type: ignore[arg-type]
        error_message=(
            str(assessment.error_message)  # type: ignore[arg-type]
            if assessment.error_message else None
        ),
        created_at=assessment.created_at,  # type: ignore[arg-type]
        completed_at=assessment.completed_at,  # type: ignore[arg-type]
    )

def _to_result_item(result) -> ResultItem:
    """
    @brief Convert an AssessmentResult ORM object to a ResultItem schema.
    @param result The AssessmentResult database object.
    @return ResultItem pydantic model.
    """
    return ResultItem(
        id=int(result.id),  # type: ignore[arg-type]
        incident_number=str(result.incident_number),  # type: ignore[arg-type]
        resolved_by=(
            str(result.resolved_by)  # type: ignore[arg-type]
            if result.resolved_by else None
        ),
        resolution_notes=(
            str(result.resolution_notes)  # type: ignore[arg-type]
            if result.resolution_notes else None
        ),
        quality_rating=int(result.quality_rating),  # type: ignore[arg-type]
        overall_score=float(result.overall_score),  # type: ignore[arg-type]
        completeness=float(result.completeness),  # type: ignore[arg-type]
        length=float(result.length),  # type: ignore[arg-type]
        sentiment=float(result.sentiment),  # type: ignore[arg-type]
        keywords=float(result.keywords),  # type: ignore[arg-type]
        grammar=float(result.grammar),  # type: ignore[arg-type]
        issues=(
            str(result.issues)  # type: ignore[arg-type]
            if result.issues else None
        ),
        needs_improvement=bool(result.needs_improvement),  # type: ignore[arg-type]
        reopen_info=(
            str(result.reopen_info)  # type: ignore[arg-type]
            if result.reopen_info else None
        ),
    )

# ---------------------------------------------------------------------------
# Endpoints
# ---------------------------------------------------------------------------

@router.get(
    "/{assessment_id}",
    response_model=PaginatedResults,
    responses={
        404: {"model": ErrorResponse, "description": "Assessment not found"},
    },
    summary="Get paginated assessment results",
    description=(
        "Retrieve assessment results with pagination, filtering by "
        "quality rating, and text search across ticket number, "
        "resolved by, and resolution notes."
    ),
)
def get_results(
    assessment_id: int,
    page: int = Query(
        default=1,
        ge=1,
        description="Page number (1-based)",
    ),
    page_size: int = Query(
        default=50,
        ge=1,
        le=500,
        description="Number of results per page (max 500)",
    ),
    rating: Optional[int] = Query(
        default=None,
        ge=1,
        le=5,
        description="Filter by quality rating (1-5)",
    ),
    search: Optional[str] = Query(
        default=None,
        max_length=200,
        description="Search in ticket number, resolved by, or resolution notes",
    ),
    db: Session = Depends(get_db),
) -> PaginatedResults:
    """
    @brief Get paginated results for a specific assessment.
    @param assessment_id The assessment ID (path parameter).
    @param page Page number, 1-based (query parameter).
    @param page_size Results per page, max 500 (query parameter).
    @param rating Filter by quality rating 1-5 (query parameter).
    @param search Text search filter (query parameter).
    @param db Database session (injected by FastAPI).
    @return PaginatedResults with assessment summary, results, and pagination info.
    @raises HTTPException 404 if assessment not found.
    """

    # -------------------------------------------------------------------------
    # Validate: assessment exists
    # -------------------------------------------------------------------------
    assessment = service.get_assessment(db, assessment_id)

    if assessment is None:
        raise HTTPException(
            status_code=404,
            detail=f"Assessment #{assessment_id} not found.",
        )

    # -------------------------------------------------------------------------
    # Get paginated results
    # -------------------------------------------------------------------------
    results, total_count, total_pages = service.get_assessment_results(
        db=db,
        assessment_id=assessment_id,
        page=page,
        page_size=page_size,
        rating_filter=rating,
        search=search,
    )

    # -------------------------------------------------------------------------
    # Convert ORM objects to schema objects
    # -------------------------------------------------------------------------
    result_items: list[ResultItem] = [
        _to_result_item(r) for r in results
    ]

    assessment_summary: AssessmentSummary = _to_assessment_summary(assessment)

    # -------------------------------------------------------------------------
    # Return paginated response
    # -------------------------------------------------------------------------
    return PaginatedResults(
        assessment=assessment_summary,
        results=result_items,
        total_count=total_count,
        page=page,
        page_size=page_size,
        total_pages=total_pages,
    )

@router.get(
    "/{assessment_id}/download",
    responses={
        200: {
            "content": {
                "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": {}
            },
            "description": "Output .xlsx file download",
        },
        404: {"model": ErrorResponse, "description": "File not found"},
    },
    summary="Download assessment output file",
    description=(
        "Download the generated .xlsx output file containing "
        "all assessment results for a specific assessment."
    ),
)
def download_results(
    assessment_id: int,
    db: Session = Depends(get_db),
) -> FileResponse:
    """
    @brief Download the output .xlsx file for an assessment.
    @param assessment_id The assessment ID (path parameter).
    @param db Database session (injected by FastAPI).
    @return FileResponse with the .xlsx file.
    @raises HTTPException 404 if assessment or file not found.
    """

    # -------------------------------------------------------------------------
    # Get file path
    # -------------------------------------------------------------------------
    filepath: Optional[str] = service.get_output_filepath(db, assessment_id)

    if filepath is None:
        raise HTTPException(
            status_code=404,
            detail=(
                f"Output file not found for assessment #{assessment_id}. "
                f"The assessment may not have completed or the file was deleted."
            ),
        )

    # -------------------------------------------------------------------------
    # Return file download
    # -------------------------------------------------------------------------
    filename: str = os.path.basename(filepath)

    return FileResponse(
        path=filepath,
        filename=filename,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={
            "Content-Disposition": f'attachment; filename="{filename}"'
        },
    )

@router.get(
    "/{assessment_id}/histogram",
    responses={
        200: {
            "content": {"image/png": {}},
            "description": "Histogram .png image",
        },
        404: {"model": ErrorResponse, "description": "Histogram not found"},
    },
    summary="Download assessment histogram",
    description=(
        "Download the quality rating distribution histogram "
        "(.png image) for a specific assessment."
    ),
)
def download_histogram(
    assessment_id: int,
    db: Session = Depends(get_db),
) -> FileResponse:
    """
    @brief Download the histogram .png for an assessment.
    @param assessment_id The assessment ID (path parameter).
    @param db Database session (injected by FastAPI).
    @return FileResponse with the .png image.
    @raises HTTPException 404 if assessment or histogram not found.
    """

    # -------------------------------------------------------------------------
    # Get file path
    # -------------------------------------------------------------------------
    filepath: Optional[str] = service.get_histogram_filepath(db, assessment_id)

    if filepath is None:
        raise HTTPException(
            status_code=404,
            detail=(
                f"Histogram not found for assessment #{assessment_id}. "
                f"The assessment may not have completed or the file was deleted."
            ),
        )

    # -------------------------------------------------------------------------
    # Return image file
    # -------------------------------------------------------------------------
    filename: str = os.path.basename(filepath)

    return FileResponse(
        path=filepath,
        filename=filename,
        media_type="image/png",
        headers={
            "Content-Disposition": f'inline; filename="{filename}"'
        },
    )