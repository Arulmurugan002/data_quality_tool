"""
assess.py
=========
FastAPI routes for triggering and managing quality assessments.
Handles running assessments, checking status, and deleting records.

Endpoints:
    POST   /api/assess              — Run a new assessment
    GET    /api/assess/{id}         — Get assessment status/summary
    DELETE /api/assess/{id}         — Delete an assessment
"""

from fastapi import APIRouter, HTTPException, Depends
from sqlalchemy.orm import Session

from backend.models.database import get_db
from backend.models.schemas import (
    AssessmentRunRequest,
    AssessmentSummary,
    MessageResponse,
    ErrorResponse,
)
from backend.services.assessment_service import AssessmentService

# ---------------------------------------------------------------------------
# Router setup
# ---------------------------------------------------------------------------
router = APIRouter(prefix="/api/assess", tags=["Assessment"])

# Service instance (shared across requests)
service = AssessmentService()

# ---------------------------------------------------------------------------
# Endpoints
# ---------------------------------------------------------------------------

@router.post(
    "",
    response_model=AssessmentSummary,
    responses={
        400: {"model": ErrorResponse, "description": "Invalid request"},
        404: {"model": ErrorResponse, "description": "Team not found"},
        500: {"model": ErrorResponse, "description": "Assessment failed"},
    },
    summary="Run a new quality assessment",
    description=(
        "Triggers the full assessment pipeline for a team. "
        "Reads the input file, scores each ticket, writes output .xlsx, "
        "generates histogram, and stores results in the database. "
        "Optionally override the input filename (defaults to config value)."
    ),
)
def run_assessment(
    request: AssessmentRunRequest,
    db: Session = Depends(get_db),
) -> AssessmentSummary:
    """
    @brief Run the full assessment pipeline for a team.
    @param request AssessmentRunRequest with team_id and optional filename.
    @param db Database session (injected by FastAPI).
    @return AssessmentSummary with assessment metadata and stats.
    @raises HTTPException 404 if team_id is invalid.
    @raises HTTPException 500 if assessment pipeline fails.
    """

    # -------------------------------------------------------------------------
    # Validate: team_id exists
    # -------------------------------------------------------------------------
    team_cfg, error = service.get_team_config(request.team_id)
    if team_cfg is None:
        raise HTTPException(
            status_code=404,
            detail=f"Team '{request.team_id}' not found in configuration.",
        )

    # -------------------------------------------------------------------------
    # Run assessment pipeline
    # -------------------------------------------------------------------------
    assessment, error = service.run_assessment(
        db=db,
        team_id=request.team_id,
        input_filename=request.input_filename,
    )

    if assessment is None:
        raise HTTPException(
            status_code=500,
            detail=f"Assessment failed: {error}",
        )

    # -------------------------------------------------------------------------
    # Return assessment summary
    # -------------------------------------------------------------------------
    return AssessmentSummary(
        id=int(assessment.id),  # type: ignore[arg-type]
        team_id=str(assessment.team_id),  # type: ignore[arg-type]
        team_name=str(assessment.team_name),  # type: ignore[arg-type]
        input_filename=str(assessment.input_filename),  # type: ignore[arg-type]
        total_input_count=int(assessment.total_input_count),  # type: ignore[arg-type]
        system_closed_count=int(assessment.system_closed_count),  # type: ignore[arg-type]
        assessed_count=int(assessment.assessed_count),  # type: ignore[arg-type]
        mean_rating=float(assessment.mean_rating) if assessment.mean_rating else None,  # type: ignore[arg-type]
        median_rating=float(assessment.median_rating) if assessment.median_rating else None,  # type: ignore[arg-type]
        std_rating=float(assessment.std_rating) if assessment.std_rating else None,  # type: ignore[arg-type]
        needs_improvement_count=int(assessment.needs_improvement_count) if assessment.needs_improvement_count else None,  # type: ignore[arg-type]
        needs_improvement_percent=float(assessment.needs_improvement_percent) if assessment.needs_improvement_percent else None,  # type: ignore[arg-type]
        status=str(assessment.status),  # type: ignore[arg-type]
        error_message=str(assessment.error_message) if assessment.error_message else None,  # type: ignore[arg-type]
        created_at=assessment.created_at,  # type: ignore[arg-type]
        completed_at=assessment.completed_at,  # type: ignore[arg-type]
    )

@router.get(
    "/{assessment_id}",
    response_model=AssessmentSummary,
    responses={
        404: {"model": ErrorResponse, "description": "Assessment not found"},
    },
    summary="Get assessment status and summary",
    description=(
        "Retrieve the status and summary statistics for a specific "
        "assessment by its ID."
    ),
)
def get_assessment(
    assessment_id: int,
    db: Session = Depends(get_db),
) -> AssessmentSummary:
    """
    @brief Get assessment details by ID.
    @param assessment_id The assessment ID (path parameter).
    @param db Database session (injected by FastAPI).
    @return AssessmentSummary with full assessment metadata.
    @raises HTTPException 404 if assessment not found.
    """

    # -------------------------------------------------------------------------
    # Lookup assessment
    # -------------------------------------------------------------------------
    assessment = service.get_assessment(db, assessment_id)

    if assessment is None:
        raise HTTPException(
            status_code=404,
            detail=f"Assessment #{assessment_id} not found.",
        )

    # -------------------------------------------------------------------------
    # Return assessment summary
    # -------------------------------------------------------------------------
    return AssessmentSummary(
        id=int(assessment.id),  # type: ignore[arg-type]
        team_id=str(assessment.team_id),  # type: ignore[arg-type]
        team_name=str(assessment.team_name),  # type: ignore[arg-type]
        input_filename=str(assessment.input_filename),  # type: ignore[arg-type]
        total_input_count=int(assessment.total_input_count),  # type: ignore[arg-type]
        system_closed_count=int(assessment.system_closed_count),  # type: ignore[arg-type]
        assessed_count=int(assessment.assessed_count),  # type: ignore[arg-type]
        mean_rating=float(assessment.mean_rating) if assessment.mean_rating else None,  # type: ignore[arg-type]
        median_rating=float(assessment.median_rating) if assessment.median_rating else None,  # type: ignore[arg-type]
        std_rating=float(assessment.std_rating) if assessment.std_rating else None,  # type: ignore[arg-type]
        needs_improvement_count=int(assessment.needs_improvement_count) if assessment.needs_improvement_count else None,  # type: ignore[arg-type]
        needs_improvement_percent=float(assessment.needs_improvement_percent) if assessment.needs_improvement_percent else None,  # type: ignore[arg-type]
        status=str(assessment.status),  # type: ignore[arg-type]
        error_message=str(assessment.error_message) if assessment.error_message else None,  # type: ignore[arg-type]
        created_at=assessment.created_at,  # type: ignore[arg-type]
        completed_at=assessment.completed_at,  # type: ignore[arg-type]
    )

@router.delete(
    "/{assessment_id}",
    response_model=MessageResponse,
    responses={
        404: {"model": ErrorResponse, "description": "Assessment not found"},
    },
    summary="Delete an assessment",
    description=(
        "Delete an assessment and all its associated results. "
        "This action is irreversible."
    ),
)
def delete_assessment(
    assessment_id: int,
    db: Session = Depends(get_db),
) -> MessageResponse:
    """
    @brief Delete an assessment and all its results.
    @param assessment_id The assessment ID (path parameter).
    @param db Database session (injected by FastAPI).
    @return MessageResponse confirming deletion.
    @raises HTTPException 404 if assessment not found.
    """

    # -------------------------------------------------------------------------
    # Delete assessment
    # -------------------------------------------------------------------------
    deleted = service.delete_assessment(db, assessment_id)

    if not deleted:
        raise HTTPException(
            status_code=404,
            detail=f"Assessment #{assessment_id} not found.",
        )

    return MessageResponse(
        success=True,
        message=f"Assessment #{assessment_id} and all results deleted successfully.",
    )