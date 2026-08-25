"""
dashboard.py
============
FastAPI routes for dashboard statistics and data aggregation.
Provides summary cards, rating distribution, criteria averages,
and trend data for charts.

Endpoints:
    GET  /api/dashboard              — Get dashboard data (all teams)
    GET  /api/dashboard/{team_id}    — Get dashboard data for a specific team
    GET  /api/dashboard/trends/all   — Get historical trend data
"""

from typing import Optional

from fastapi import APIRouter, HTTPException, Depends, Query
from sqlalchemy.orm import Session

from backend.models.database import get_db
from backend.models.schemas import (
    AssessmentSummary,
    RatingDistribution,
    CriteriaAverage,
    DashboardResponse,
    HistoryTrendPoint,
    ErrorResponse,
)
from backend.services.assessment_service import AssessmentService

# ---------------------------------------------------------------------------
# Router setup
# ---------------------------------------------------------------------------
router = APIRouter(prefix="/api/dashboard", tags=["Dashboard"])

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
    "/trends/all",
    response_model=list[HistoryTrendPoint],
    responses={
        500: {"model": ErrorResponse, "description": "Server error"},
    },
    summary="Get historical trend data",
    description=(
        "Retrieve historical assessment trend data for line charts. "
        "Optionally filter by team. Returns mean rating, assessed count, "
        "and needs improvement percentage over time."
    ),
)
def get_trends(
    team_id: Optional[str] = Query(
        default=None,
        description="Filter by team ID (e.g., 'wp'). Omit for all teams.",
    ),
    limit: int = Query(
        default=20,
        ge=1,
        le=100,
        description="Maximum number of data points to return",
    ),
    db: Session = Depends(get_db),
) -> list[HistoryTrendPoint]:
    """
    @brief Get trend data for historical line charts.
    @param team_id Optional team filter (query parameter).
    @param limit Max data points (query parameter).
    @param db Database session (injected by FastAPI).
    @return List of HistoryTrendPoint for charting.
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
    # Get trend data
    # -------------------------------------------------------------------------
    trend_data = service.get_trend_data(
        db=db,
        team_id=team_id,
        limit=limit,
    )

    # -------------------------------------------------------------------------
    # Convert to schema objects
    # -------------------------------------------------------------------------
    trend_points: list[HistoryTrendPoint] = []
    for point in trend_data:
        trend_points.append(
            HistoryTrendPoint(
                assessment_id=point["assessment_id"],
                team_id=point["team_id"],
                team_name=point["team_name"],
                mean_rating=point["mean_rating"],
                assessed_count=point["assessed_count"],
                needs_improvement_percent=point["needs_improvement_percent"],
                created_at=point["created_at"],
            )
        )

    return trend_points

@router.get(
    "/{team_id}",
    response_model=DashboardResponse,
    responses={
        404: {"model": ErrorResponse, "description": "Team not found"},
    },
    summary="Get dashboard data for a specific team",
    description=(
        "Retrieve dashboard statistics for a specific team including "
        "summary cards, rating distribution, and criteria averages "
        "from the latest completed assessment."
    ),
)
def get_team_dashboard(
    team_id: str,
    db: Session = Depends(get_db),
) -> DashboardResponse:
    """
    @brief Get dashboard data for a specific team.
    @param team_id The team identifier (path parameter).
    @param db Database session (injected by FastAPI).
    @return DashboardResponse with stats, charts, and latest assessment.
    @raises HTTPException 404 if team not found.
    """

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
    # Get dashboard data from service
    # -------------------------------------------------------------------------
    data = service.get_dashboard_data(db=db, team_id=team_id)

    # -------------------------------------------------------------------------
    # Build response
    # -------------------------------------------------------------------------
    return _build_dashboard_response(data)

@router.get(
    "",
    response_model=DashboardResponse,
    summary="Get dashboard data for all teams",
    description=(
        "Retrieve aggregated dashboard statistics across all teams "
        "from the latest completed assessment."
    ),
)
def get_overall_dashboard(
    db: Session = Depends(get_db),
) -> DashboardResponse:
    """
    @brief Get dashboard data across all teams.
    @param db Database session (injected by FastAPI).
    @return DashboardResponse with aggregated stats.
    """

    # -------------------------------------------------------------------------
    # Get dashboard data (no team filter)
    # -------------------------------------------------------------------------
    data = service.get_dashboard_data(db=db, team_id=None)

    # -------------------------------------------------------------------------
    # Build response
    # -------------------------------------------------------------------------
    return _build_dashboard_response(data)

# ---------------------------------------------------------------------------
# Helper — build DashboardResponse from service data dict
# ---------------------------------------------------------------------------

def _build_dashboard_response(data: dict) -> DashboardResponse:
    """
    @brief Convert service data dictionary to DashboardResponse schema.
    @param data Dictionary returned by AssessmentService.get_dashboard_data().
    @return DashboardResponse pydantic model.
    @details
    Maps raw dict data to typed schema objects for:
    - Rating distribution (bar chart)
    - Criteria averages (radar chart)
    - Latest assessment summary
    """

    # Convert rating distribution dicts to schema objects
    rating_dist: list[RatingDistribution] = [
        RatingDistribution(
            rating=item["rating"],
            label=item["label"],
            count=item["count"],
            percentage=item["percentage"],
        )
        for item in data.get("rating_distribution", [])
    ]

    # Convert criteria average dicts to schema objects
    criteria_avg: list[CriteriaAverage] = [
        CriteriaAverage(
            criteria=item["criteria"],
            average_score=item["average_score"],
        )
        for item in data.get("criteria_averages", [])
    ]

    # Convert latest assessment ORM to schema (if exists)
    latest_summary: Optional[AssessmentSummary] = None
    latest_assessment = data.get("latest_assessment")
    if latest_assessment is not None:
        latest_summary = _to_assessment_summary(latest_assessment)

    return DashboardResponse(
        team_id=data.get("team_id"),
        team_name=data.get("team_name"),
        total_tickets=data.get("total_tickets", 0),
        system_closed=data.get("system_closed", 0),
        assessed_tickets=data.get("assessed_tickets", 0),
        mean_rating=data.get("mean_rating"),
        needs_improvement_count=data.get("needs_improvement_count", 0),
        needs_improvement_percent=data.get("needs_improvement_percent", 0.0),
        rating_distribution=rating_dist,
        criteria_averages=criteria_avg,
        latest_assessment=latest_summary,
    )