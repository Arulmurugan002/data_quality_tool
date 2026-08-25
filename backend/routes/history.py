"""
history.py
==========
FastAPI routes for assessment history listing.
Provides paginated history of past assessments with filtering
by team and date range.

Endpoints:
    GET  /api/history                — Get assessment history
    GET  /api/history/summary        — Get quick summary stats
"""

from datetime import datetime
from typing import Optional

from fastapi import APIRouter, HTTPException, Depends, Query
from sqlalchemy.orm import Session
from sqlalchemy import func

from backend.models.database import get_db, Assessment
from backend.models.schemas import (
    AssessmentSummary,
    HistoryResponse,
    HistoryTrendPoint,
    ErrorResponse,
)
from backend.services.assessment_service import AssessmentService

# ---------------------------------------------------------------------------
# Router setup
# ---------------------------------------------------------------------------
router = APIRouter(prefix="/api/history", tags=["History"])

# Service instance (shared across requests)
service = AssessmentService()

# ---------------------------------------------------------------------------
# Helper — convert Assessment ORM to AssessmentSummary schema
# ---------------------------------------------------------------------------

def _to_assessment_summary(assessment) -> AssessmentSummary:
    """
    @brief Convert an Assessment ORM object to an AssessmentSummary schema.
    @param assessment The Assessment database object.
    @return AssessmentSummary pydantic model.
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

# ---------------------------------------------------------------------------
# Endpoints
# ---------------------------------------------------------------------------

@router.get(
    "",
    response_model=HistoryResponse,
    responses={
        500: {"model": ErrorResponse, "description": "Server error"},
    },
    summary="Get assessment history",
    description=(
        "Retrieve a list of past assessments with optional filtering "
        "by team, date range, and status. Includes trend data for "
        "historical line charts."
    ),
)
def get_history(
    team_id: Optional[str] = Query(
        default=None,
        description="Filter by team ID (e.g., 'wp'). Omit for all teams.",
    ),
    status: Optional[str] = Query(
        default=None,
        description="Filter by status: 'completed', 'failed', 'running', 'pending'.",
    ),
    date_from: Optional[str] = Query(
        default=None,
        description="Start date filter (ISO format: YYYY-MM-DD).",
        examples=["2026-01-01"],
    ),
    date_to: Optional[str] = Query(
        default=None,
        description="End date filter (ISO format: YYYY-MM-DD).",
        examples=["2026-12-31"],
    ),
    limit: int = Query(
        default=50,
        ge=1,
        le=200,
        description="Maximum number of records to return",
    ),
    db: Session = Depends(get_db),
) -> HistoryResponse:
    """
    @brief Get assessment history with filters.
    @param team_id Optional team filter (query parameter).
    @param status Optional status filter (query parameter).
    @param date_from Optional start date filter (query parameter).
    @param date_to Optional end date filter (query parameter).
    @param limit Max records to return (query parameter).
    @param db Database session (injected by FastAPI).
    @return HistoryResponse with assessments list and trend data.
    """

    # -------------------------------------------------------------------------
    # Validate team_id if provided
    # -------------------------------------------------------------------------
    if team_id:
        team_cfg, error = service.get_team_config(team_id)
        if team_cfg is None:
            raise HTTPException(
                status_code=404,
                detail=f"Team '{team_id}' not found in configuration.",
            )

    # -------------------------------------------------------------------------
    # Validate status if provided
    # -------------------------------------------------------------------------
    valid_statuses = {"pending", "running", "completed", "failed"}
    if status and status not in valid_statuses:
        raise HTTPException(
            status_code=400,
            detail=(
                f"Invalid status: '{status}'. "
                f"Valid values: {', '.join(sorted(valid_statuses))}"
            ),
        )

    # -------------------------------------------------------------------------
    # Parse date filters
    # -------------------------------------------------------------------------
    parsed_date_from: Optional[datetime] = None
    parsed_date_to: Optional[datetime] = None

    if date_from:
        try:
            parsed_date_from = datetime.strptime(date_from, "%Y-%m-%d")
        except ValueError:
            raise HTTPException(
                status_code=400,
                detail=(
                    f"Invalid date_from format: '{date_from}'. "
                    f"Expected: YYYY-MM-DD"
                ),
            )

    if date_to:
        try:
            # Set to end of day
            parsed_date_to = datetime.strptime(date_to, "%Y-%m-%d").replace(
                hour=23, minute=59, second=59
            )
        except ValueError:
            raise HTTPException(
                status_code=400,
                detail=(
                    f"Invalid date_to format: '{date_to}'. "
                    f"Expected: YYYY-MM-DD"
                ),
            )

    # -------------------------------------------------------------------------
    # Build query
    # -------------------------------------------------------------------------
    query = db.query(Assessment)

    # Apply team filter
    if team_id:
        query = query.filter(Assessment.team_id == team_id)

    # Apply status filter
    if status:
        query = query.filter(Assessment.status == status)

    # Apply date range filters
    if parsed_date_from:
        query = query.filter(Assessment.created_at >= parsed_date_from)

    if parsed_date_to:
        query = query.filter(Assessment.created_at <= parsed_date_to)

    # Get total count before limiting
    total_count: int = query.count()

    # Order and limit
    assessments = query.order_by(
        Assessment.created_at.desc()
    ).limit(limit).all()

    # -------------------------------------------------------------------------
    # Convert to schema objects
    # -------------------------------------------------------------------------
    assessment_summaries: list[AssessmentSummary] = [
        _to_assessment_summary(a) for a in assessments
    ]

    # -------------------------------------------------------------------------
    # Get trend data (completed assessments only)
    # -------------------------------------------------------------------------
    trend_query = db.query(Assessment).filter(
        Assessment.status == "completed"
    )

    if team_id:
        trend_query = trend_query.filter(Assessment.team_id == team_id)

    if parsed_date_from:
        trend_query = trend_query.filter(
            Assessment.created_at >= parsed_date_from
        )

    if parsed_date_to:
        trend_query = trend_query.filter(
            Assessment.created_at <= parsed_date_to
        )

    trend_assessments = trend_query.order_by(
        Assessment.created_at.asc()
    ).limit(limit).all()

    trend_points: list[HistoryTrendPoint] = [
        HistoryTrendPoint(
            assessment_id=int(a.id),  # type: ignore[arg-type]
            team_id=str(a.team_id),  # type: ignore[arg-type]
            team_name=str(a.team_name),  # type: ignore[arg-type]
            mean_rating=(
                float(a.mean_rating)  # type: ignore[arg-type]
                if a.mean_rating else None # type: ignore
            ),
            assessed_count=int(a.assessed_count),  # type: ignore[arg-type]
            needs_improvement_percent=(
                float(a.needs_improvement_percent)  # type: ignore[arg-type]
                if a.needs_improvement_percent else None # type: ignore
            ),
            created_at=a.created_at,  # type: ignore[arg-type]
        )
        for a in trend_assessments
    ]

    # -------------------------------------------------------------------------
    # Return response
    # -------------------------------------------------------------------------
    return HistoryResponse(
        assessments=assessment_summaries,
        trend_data=trend_points,
        total_count=total_count,
    )

@router.get(
    "/summary",
    responses={
        500: {"model": ErrorResponse, "description": "Server error"},
    },
    summary="Get quick history summary",
    description=(
        "Get a quick summary of assessment history including "
        "total assessments, assessments per team, and overall stats."
    ),
)
def get_history_summary(
    db: Session = Depends(get_db),
) -> dict:
    """
    @brief Get a quick summary of all assessment history.
    @param db Database session (injected by FastAPI).
    @return Dictionary with summary statistics.
    """

    # -------------------------------------------------------------------------
    # Total assessments
    # -------------------------------------------------------------------------
    total_assessments: int = db.query(Assessment).count()

    completed_assessments: int = db.query(Assessment).filter(
        Assessment.status == "completed"
    ).count()

    failed_assessments: int = db.query(Assessment).filter(
        Assessment.status == "failed"
    ).count()

    # -------------------------------------------------------------------------
    # Per-team stats
    # -------------------------------------------------------------------------
    team_stats = (
        db.query(
            Assessment.team_id,
            Assessment.team_name,
            func.count(Assessment.id).label("total_runs"),
            func.avg(Assessment.mean_rating).label("avg_rating"),
            func.sum(Assessment.assessed_count).label("total_assessed"),
            func.max(Assessment.created_at).label("last_run"),
        )
        .filter(Assessment.status == "completed")
        .group_by(Assessment.team_id, Assessment.team_name)
        .all()
    )

    teams_summary: list[dict] = []
    for stat in team_stats:
        teams_summary.append({
            "team_id": str(stat.team_id),
            "team_name": str(stat.team_name),
            "total_runs": int(stat.total_runs),
            "avg_rating": (
                round(float(stat.avg_rating), 2)
                if stat.avg_rating else None
            ),
            "total_assessed": int(stat.total_assessed or 0),
            "last_run": stat.last_run,
        })

    # -------------------------------------------------------------------------
    # Overall average rating
    # -------------------------------------------------------------------------
    overall_avg = db.query(
        func.avg(Assessment.mean_rating)
    ).filter(
        Assessment.status == "completed"
    ).scalar()

    # -------------------------------------------------------------------------
    # Return summary
    # -------------------------------------------------------------------------
    return {
        "total_assessments": total_assessments,
        "completed_assessments": completed_assessments,
        "failed_assessments": failed_assessments,
        "overall_avg_rating": (
            round(float(overall_avg), 2) if overall_avg else None
        ),
        "teams": teams_summary,
    }