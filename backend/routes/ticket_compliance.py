"""
ticket_compliance.py
====================
FastAPI routes for ticket compliance assessment.
Handles running compliance checks, querying results,
dashboard data, Excel export, and config management.

Endpoints:
    POST   /api/compliance/assess              — Run compliance assessment
    GET    /api/compliance/assess/{id}          — Get assessment summary
    DELETE /api/compliance/assess/{id}          — Delete assessment & results

    GET    /api/compliance/results/{id}         — Paginated compliance results
    GET    /api/compliance/dashboard            — Dashboard data (latest assessment)
    GET    /api/compliance/aged-tickets/{id}    — Aged tickets list
    GET    /api/compliance/work-notes/{id}      — Work notes issues list

    GET    /api/compliance/export/{id}          — Download Excel report
    GET    /api/compliance/history              — Compliance assessment history

    GET    /api/compliance/config               — Get compliance config
    PUT    /api/compliance/config/thresholds    — Update thresholds
"""

import os
from datetime import date, datetime
from typing import Any, Optional

from fastapi import APIRouter, HTTPException, Depends, Query
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session

from backend.models.database import get_db
from backend.models.schemas import (
    ComplianceRunRequest,
    ComplianceAssessmentSummary,
    ComplianceResultItem,
    PaginatedComplianceResults,
    ComplianceDashboardResponse,
    AgedTicketItem,
    WorkNotesIssueItem,
    ComplianceConfigResponse,
    ComplianceThresholdsUpdateRequest,
    ComplianceHistoryResponse,
    MessageResponse,
    ErrorResponse,
)
from backend.services.compliance_service import ComplianceService

# ---------------------------------------------------------------------------
# Router setup
# ---------------------------------------------------------------------------

router = APIRouter(prefix="/api/compliance", tags=["Ticket Compliance"])

# Service instance shared across requests
service = ComplianceService()

# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

def _format_date_only(value: Any) -> Optional[str]:
    """
    @brief Format a date/datetime value as YYYY-MM-DD for API display.
    @param value datetime/date/string/None.
    @return Date string in YYYY-MM-DD format or None.
    @details
    The database may store full datetime, but API response should expose only
    the date for Last Updated Work Note Time as per business requirement.
    """
    if value is None:
        return None

    if isinstance(value, datetime):
        return value.date().isoformat()

    if isinstance(value, date):
        return value.isoformat()

    # Defensive handling in case DB driver returns a string.
    value_str = str(value).strip()
    if not value_str:
        return None

    # If already YYYY-MM-DD or ISO datetime, first 10 chars are the date.
    # Example: 2026-09-22T13:27:49 -> 2026-09-22
    if len(value_str) >= 10:
        return value_str[:10]

    return value_str

def _parse_optional_date_range(
    date_from: Optional[str],
    date_to: Optional[str],
) -> tuple[Optional[datetime], Optional[datetime]]:
    """
    @brief Parse optional YYYY-MM-DD date range query parameters.
    @param date_from Optional start date string.
    @param date_to Optional end date string.
    @return Tuple of parsed datetime values.
    @raises HTTPException 400 if date format is invalid or range is invalid.
    """
    parsed_from = None
    parsed_to = None

    if date_from:
        try:
            parsed_from = datetime.strptime(date_from, "%Y-%m-%d")
        except ValueError:
            raise HTTPException(
                status_code=400,
                detail=(
                    f"Invalid date_from format: '{date_from}'. "
                    f"Use YYYY-MM-DD."
                ),
            )

    if date_to:
        try:
            parsed_to = datetime.strptime(date_to, "%Y-%m-%d")
            parsed_to = parsed_to.replace(hour=23, minute=59, second=59)
        except ValueError:
            raise HTTPException(
                status_code=400,
                detail=(
                    f"Invalid date_to format: '{date_to}'. "
                    f"Use YYYY-MM-DD."
                ),
            )

    if parsed_from and parsed_to and parsed_from > parsed_to:
        raise HTTPException(
            status_code=400,
            detail="date_from cannot be later than date_to.",
        )

    return parsed_from, parsed_to

def _to_summary(assessment) -> ComplianceAssessmentSummary:
    """
    @brief Convert a ComplianceAssessment DB object to Pydantic summary.
    @param assessment ComplianceAssessment SQLAlchemy object.
    @return ComplianceAssessmentSummary Pydantic model.
    """
    return ComplianceAssessmentSummary(
        id=int(assessment.id),
        team_id=str(assessment.team_id),
        team_name=str(assessment.team_name),
        input_filename=str(assessment.input_filename),
        file_last_modified=assessment.file_last_modified,
        total_input_count=int(assessment.total_input_count),
        active_ticket_count=int(assessment.active_ticket_count),
        excluded_ticket_count=int(assessment.excluded_ticket_count),
        compliant_count=int(assessment.compliant_count),
        partial_compliant_count=int(assessment.partial_compliant_count),
        non_compliant_count=int(assessment.non_compliant_count),
        mean_compliance_score=(
            float(assessment.mean_compliance_score)
            if assessment.mean_compliance_score is not None
            else None
        ),
        reopen_pass_count=int(assessment.reopen_pass_count),
        reopen_fail_count=int(assessment.reopen_fail_count),
        work_notes_pass_count=int(assessment.work_notes_pass_count),
        work_notes_fail_count=int(assessment.work_notes_fail_count),
        aged_pass_count=int(assessment.aged_pass_count),
        aged_fail_count=int(assessment.aged_fail_count),
        threshold_work_notes_days=int(assessment.threshold_work_notes_days),
        threshold_aged_days=int(assessment.threshold_aged_days),
        status=str(assessment.status),
        error_message=(
            str(assessment.error_message)
            if assessment.error_message
            else None
        ),
        created_at=assessment.created_at,
        completed_at=assessment.completed_at,
    )

def _to_result_item(result) -> ComplianceResultItem:
    """
    @brief Convert a ComplianceResult DB object to Pydantic result item.
    @param result ComplianceResult SQLAlchemy object.
    @return ComplianceResultItem Pydantic model.
    """
    return ComplianceResultItem(
        id=int(result.id),
        incident_number=str(result.incident_number),
        state=str(result.state),
        priority=result.priority,
        category=result.category,
        short_description=result.short_description,
        assigned_to=result.assigned_to,
        assignment_group=result.assignment_group,
        opened_date=result.opened_date,
        last_updated_date=result.last_updated_date,
        reopen_count=int(result.reopen_count),
        reopen_score=int(result.reopen_score),
        last_reopened_at=result.last_reopened_at,
        last_reopened_by=result.last_reopened_by,
        work_notes_score=int(result.work_notes_score),
        last_work_note_time=_format_date_only(result.last_work_note_time),
        last_work_note_by=result.last_work_note_by,
        work_notes_days_since=(
            float(result.work_notes_days_since)
            if result.work_notes_days_since is not None
            else None
        ),
        has_work_notes=bool(result.has_work_notes),
        human_work_notes_count=int(result.human_work_notes_count),
        aged_score=int(result.aged_score),
        days_open=(
            float(result.days_open)
            if result.days_open is not None
            else None
        ),
        total_score=int(result.total_score),
        compliance_status=str(result.compliance_status),
    )

# ===========================================================================
# ASSESSMENT ENDPOINTS
# ===========================================================================

@router.post(
    "/assess",
    response_model=ComplianceAssessmentSummary,
    responses={
        404: {"model": ErrorResponse, "description": "Team not found"},
        500: {"model": ErrorResponse, "description": "Assessment failed"},
    },
    summary="Run a new compliance assessment",
    description=(
        "Triggers the compliance assessment pipeline for a team. "
        "Reads the input file, filters active tickets, scores each "
        "ticket on 3 checks (Reopen, Work Notes, Aged), stores "
        "results in the database, and generates an Excel report. "
        "Optionally override thresholds and reference date for this run."
    ),
)
def run_compliance_assessment(
    request: ComplianceRunRequest,
    db: Session = Depends(get_db),
) -> ComplianceAssessmentSummary:
    """
    @brief Run the full compliance assessment pipeline.
    @param request ComplianceRunRequest with team_id and optional overrides.
    @param db Database session injected by FastAPI.
    @return ComplianceAssessmentSummary with assessment metadata and stats.
    @raises HTTPException 404 if team_id is invalid.
    @raises HTTPException 500 if assessment pipeline fails.
    """
    # Validate team exists using the same configuration service used elsewhere.
    from backend.services.assessment_service import AssessmentService

    assessment_svc = AssessmentService()
    team_cfg, error = assessment_svc.get_team_config(request.team_id)

    if team_cfg is None:
        raise HTTPException(
            status_code=404,
            detail=f"Team '{request.team_id}' not found in configuration.",
        )

    assessment, error = service.run_compliance(
        db=db,
        team_id=request.team_id,
        input_filename=request.input_filename,
        work_notes_freshness_days=request.work_notes_freshness_days,
        aged_ticket_days=request.aged_ticket_days,
        file_last_modified=request.file_last_modified,
        reference_date=request.reference_date,
    )

    if assessment is None:
        raise HTTPException(
            status_code=500,
            detail=f"Compliance assessment failed: {error}",
        )

    return _to_summary(assessment)

@router.get(
    "/assess/{assessment_id}",
    response_model=ComplianceAssessmentSummary,
    responses={
        404: {"model": ErrorResponse, "description": "Assessment not found"},
    },
    summary="Get compliance assessment summary",
    description="Retrieve the summary and statistics for a compliance assessment.",
)
def get_compliance_assessment(
    assessment_id: int,
    db: Session = Depends(get_db),
) -> ComplianceAssessmentSummary:
    """
    @brief Get compliance assessment details by ID.
    @param assessment_id The compliance assessment ID.
    @param db Database session injected by FastAPI.
    @return ComplianceAssessmentSummary with full metadata.
    @raises HTTPException 404 if assessment not found.
    """
    assessment = service.get_compliance_assessment(db, assessment_id)

    if assessment is None:
        raise HTTPException(
            status_code=404,
            detail=f"Compliance assessment #{assessment_id} not found.",
        )

    return _to_summary(assessment)

@router.delete(
    "/assess/{assessment_id}",
    response_model=MessageResponse,
    responses={
        404: {"model": ErrorResponse, "description": "Assessment not found"},
    },
    summary="Delete a compliance assessment",
    description=(
        "Delete a compliance assessment and all its associated results. "
        "Also removes the generated Excel report file. "
        "This action is irreversible."
    ),
)
def delete_compliance_assessment(
    assessment_id: int,
    db: Session = Depends(get_db),
) -> MessageResponse:
    """
    @brief Delete a compliance assessment and all its results.
    @param assessment_id The compliance assessment ID.
    @param db Database session injected by FastAPI.
    @return MessageResponse confirming deletion.
    @raises HTTPException 404 if assessment not found.
    """
    deleted = service.delete_compliance_assessment(db, assessment_id)

    if not deleted:
        raise HTTPException(
            status_code=404,
            detail=f"Compliance assessment #{assessment_id} not found.",
        )

    return MessageResponse(
        success=True,
        message=(
            f"Compliance assessment #{assessment_id} and all results "
            f"deleted successfully."
        ),
    )

# ===========================================================================
# RESULTS ENDPOINTS
# ===========================================================================

@router.get(
    "/results/{assessment_id}",
    response_model=PaginatedComplianceResults,
    responses={
        404: {"model": ErrorResponse, "description": "Assessment not found"},
    },
    summary="Get paginated compliance results",
    description=(
        "Retrieve paginated compliance results for an assessment. "
        "Supports filtering by state, compliance status, and search."
    ),
)
def get_compliance_results(
    assessment_id: int,
    page: int = Query(1, ge=1, description="Page number"),
    page_size: int = Query(50, ge=10, le=200, description="Results per page"),
    state: Optional[str] = Query(
        None, description="Filter by ticket state, e.g. 'In Progress'"
    ),
    compliance_status: Optional[str] = Query(
        None, description="Filter: compliant | partial | non_compliant"
    ),
    search: Optional[str] = Query(
        None, description="Search in incident number, assigned to, or group"
    ),
    db: Session = Depends(get_db),
) -> PaginatedComplianceResults:
    """
    @brief Get paginated compliance results with filters.
    @param assessment_id The compliance assessment ID.
    @param page Page number, 1-based.
    @param page_size Results per page.
    @param state Filter by ticket state.
    @param compliance_status Filter by compliance status.
    @param search Search text.
    @param db Database session.
    @return PaginatedComplianceResults with results and metadata.
    @raises HTTPException 404 if assessment not found.
    """
    assessment = service.get_compliance_assessment(db, assessment_id)
    if assessment is None:
        raise HTTPException(
            status_code=404,
            detail=f"Compliance assessment #{assessment_id} not found.",
        )

    results, total_count, total_pages = service.get_compliance_results(
        db=db,
        assessment_id=assessment_id,
        page=page,
        page_size=page_size,
        state_filter=state,
        compliance_filter=compliance_status,
        search=search,
    )

    return PaginatedComplianceResults(
        assessment=_to_summary(assessment),
        results=[_to_result_item(r) for r in results],
        total_count=total_count,
        page=page,
        page_size=page_size,
        total_pages=total_pages,
    )

# ===========================================================================
# DASHBOARD ENDPOINTS
# ===========================================================================

@router.get(
    "/dashboard",
    response_model=ComplianceDashboardResponse,
    summary="Get compliance dashboard data",
    description=(
        "Get dashboard data from the latest completed compliance assessment. "
        "Includes summary cards, aged tickets list, and work notes issues list. "
        "Optionally filter by team."
    ),
)
def get_compliance_dashboard(
    team_id: Optional[str] = Query(None, description="Filter by team ID"),
    db: Session = Depends(get_db),
) -> ComplianceDashboardResponse:
    """
    @brief Get compliance dashboard data from latest assessment.
    @param team_id Optional team filter.
    @param db Database session.
    @return ComplianceDashboardResponse with summary and issue lists.
    """
    latest = service.get_latest_compliance_assessment(db, team_id)

    if latest is None:
        return ComplianceDashboardResponse(
            assessment=None,
            aged_tickets=[],
            work_notes_issues=[],
            total_aged_count=0,
            total_work_notes_issues_count=0,
        )

    latest_id = int(latest.id)

    aged_results = service.get_aged_tickets(db, latest_id)
    aged_items = [
        AgedTicketItem(
            incident_number=str(r.incident_number),
            state=str(r.state),
            assigned_to=r.assigned_to,
            assignment_group=r.assignment_group,
            opened_date=r.opened_date,
            days_open=(
                float(r.days_open) if r.days_open is not None else None
            ),
            priority=r.priority,
            short_description=r.short_description,
            total_score=int(r.total_score),
            compliance_status=str(r.compliance_status),
        )
        for r in aged_results
    ]

    wn_results = service.get_work_notes_issues(db, latest_id)
    wn_items = [
        WorkNotesIssueItem(
            incident_number=str(r.incident_number),
            state=str(r.state),
            assigned_to=r.assigned_to,
            assignment_group=r.assignment_group,
            opened_date=r.opened_date,
            last_work_note_time=_format_date_only(r.last_work_note_time),
            last_work_note_by=r.last_work_note_by,
            work_notes_days_since=(
                float(r.work_notes_days_since)
                if r.work_notes_days_since is not None
                else None
            ),
            has_work_notes=bool(r.has_work_notes),
            human_work_notes_count=int(r.human_work_notes_count),
            total_score=int(r.total_score),
            compliance_status=str(r.compliance_status),
        )
        for r in wn_results
    ]

    return ComplianceDashboardResponse(
        assessment=_to_summary(latest),
        aged_tickets=aged_items,
        work_notes_issues=wn_items,
        total_aged_count=len(aged_items),
        total_work_notes_issues_count=len(wn_items),
    )

@router.get(
    "/aged-tickets/{assessment_id}",
    response_model=list[AgedTicketItem],
    responses={
        404: {"model": ErrorResponse, "description": "Assessment not found"},
        400: {"model": ErrorResponse, "description": "Invalid date filter"},
    },
    summary="Get aged tickets for an assessment",
    description=(
        "Get all tickets that exceeded the aged ticket threshold. "
        "Supports date range filtering on opened date."
    ),
)
def get_aged_tickets(
    assessment_id: int,
    date_from: Optional[str] = Query(
        None,
        description="Filter: opened after this date, YYYY-MM-DD",
        examples=["2026-08-01"],
    ),
    date_to: Optional[str] = Query(
        None,
        description="Filter: opened before this date, YYYY-MM-DD",
        examples=["2026-08-31"],
    ),
    db: Session = Depends(get_db),
) -> list[AgedTicketItem]:
    """
    @brief Get aged tickets with optional date range filter.
    @param assessment_id The compliance assessment ID.
    @param date_from Filter tickets opened after this date.
    @param date_to Filter tickets opened before this date.
    @param db Database session.
    @return List of AgedTicketItem.
    @raises HTTPException 404 if assessment not found.
    @raises HTTPException 400 if date format is invalid.
    """
    assessment = service.get_compliance_assessment(db, assessment_id)
    if assessment is None:
        raise HTTPException(
            status_code=404,
            detail=f"Compliance assessment #{assessment_id} not found.",
        )

    parsed_from, parsed_to = _parse_optional_date_range(date_from, date_to)

    results = service.get_aged_tickets(
        db, assessment_id, parsed_from, parsed_to
    )

    return [
        AgedTicketItem(
            incident_number=str(r.incident_number),
            state=str(r.state),
            assigned_to=r.assigned_to,
            assignment_group=r.assignment_group,
            opened_date=r.opened_date,
            days_open=(
                float(r.days_open) if r.days_open is not None else None
            ),
            priority=r.priority,
            short_description=r.short_description,
            total_score=int(r.total_score),
            compliance_status=str(r.compliance_status),
        )
        for r in results
    ]

@router.get(
    "/work-notes/{assessment_id}",
    response_model=list[WorkNotesIssueItem],
    responses={
        404: {"model": ErrorResponse, "description": "Assessment not found"},
    },
    summary="Get work notes issues for an assessment",
    description=(
        "Get all tickets where work notes were not updated within "
        "the threshold period by a human user. System-generated messages "
        "are excluded."
    ),
)
def get_work_notes_issues(
    assessment_id: int,
    db: Session = Depends(get_db),
) -> list[WorkNotesIssueItem]:
    """
    @brief Get tickets with work notes issues.
    @param assessment_id The compliance assessment ID.
    @param db Database session.
    @return List of WorkNotesIssueItem.
    @raises HTTPException 404 if assessment not found.
    """
    assessment = service.get_compliance_assessment(db, assessment_id)
    if assessment is None:
        raise HTTPException(
            status_code=404,
            detail=f"Compliance assessment #{assessment_id} not found.",
        )

    results = service.get_work_notes_issues(db, assessment_id)

    return [
        WorkNotesIssueItem(
            incident_number=str(r.incident_number),
            state=str(r.state),
            assigned_to=r.assigned_to,
            assignment_group=r.assignment_group,
            opened_date=r.opened_date,
            last_work_note_time=_format_date_only(r.last_work_note_time),
            last_work_note_by=r.last_work_note_by,
            work_notes_days_since=(
                float(r.work_notes_days_since)
                if r.work_notes_days_since is not None
                else None
            ),
            has_work_notes=bool(r.has_work_notes),
            human_work_notes_count=int(r.human_work_notes_count),
            total_score=int(r.total_score),
            compliance_status=str(r.compliance_status),
        )
        for r in results
    ]

# ===========================================================================
# EXPORT ENDPOINT
# ===========================================================================

@router.get(
    "/export/{assessment_id}",
    responses={
        200: {
            "content": {
                "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": {}
            },
            "description": "Excel compliance report file",
        },
        404: {"model": ErrorResponse, "description": "Assessment or file not found"},
    },
    summary="Download compliance Excel report",
    description=(
        "Download the generated Excel report for a compliance assessment. "
        "The report includes all scored tickets with filterable headers."
    ),
)
def download_compliance_report(
    assessment_id: int,
    db: Session = Depends(get_db),
):
    """
    @brief Download the compliance Excel report.
    @param assessment_id The compliance assessment ID.
    @param db Database session.
    @return FileResponse with the Excel file.
    @raises HTTPException 404 if assessment or file not found.
    """
    filepath = service.get_output_filepath(db, assessment_id)

    if filepath is None:
        raise HTTPException(
            status_code=404,
            detail=(
                f"Compliance report for assessment #{assessment_id} "
                f"not found or file does not exist."
            ),
        )

    filename = filepath.split(os.sep)[-1] if os.sep in filepath else filepath

    return FileResponse(
        path=filepath,
        media_type=(
            "application/vnd.openxmlformats-officedocument"
            ".spreadsheetml.sheet"
        ),
        filename=filename,
        headers={
            "Content-Disposition": f'attachment; filename="{filename}"'
        },
    )

@router.get(
    "/export/{assessment_id}/aged-tickets",
    responses={
        200: {
            "content": {
                "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": {}
            },
            "description": "Excel aged tickets report file",
        },
        400: {"model": ErrorResponse, "description": "Invalid date filter"},
        404: {"model": ErrorResponse, "description": "Assessment not found"},
        500: {"model": ErrorResponse, "description": "Report generation failed"},
    },
    summary="Download aged tickets Excel report",
    description=(
        "Download a separate Excel report containing only aged tickets "
        "for a compliance assessment. Supports the same opened-date range "
        "filters used by the Aged Tickets tab."
    ),
)
def download_aged_tickets_report(
    assessment_id: int,
    date_from: Optional[str] = Query(
        None,
        description="Filter: opened after this date, YYYY-MM-DD",
        examples=["2026-08-01"],
    ),
    date_to: Optional[str] = Query(
        None,
        description="Filter: opened before this date, YYYY-MM-DD",
        examples=["2026-08-31"],
    ),
    db: Session = Depends(get_db),
):
    """
    @brief Download a separate aged tickets Excel report.
    @param assessment_id Compliance assessment ID.
    @param date_from Optional opened-date filter start in YYYY-MM-DD format.
    @param date_to Optional opened-date filter end in YYYY-MM-DD format.
    @param db Database session.
    @return FileResponse with generated Excel file.
    @raises HTTPException 400 if date filters are invalid.
    @raises HTTPException 404 if assessment does not exist.
    @raises HTTPException 500 if report generation fails.
    """
    assessment = service.get_compliance_assessment(db, assessment_id)

    if assessment is None:
        raise HTTPException(
            status_code=404,
            detail=f"Compliance assessment #{assessment_id} not found.",
        )

    parsed_from, parsed_to = _parse_optional_date_range(date_from, date_to)

    filepath = service.generate_aged_tickets_report(
        db=db,
        assessment_id=assessment_id,
        date_from=parsed_from,
        date_to=parsed_to,
    )

    if filepath is None or not os.path.exists(filepath):
        raise HTTPException(
            status_code=500,
            detail=(
                f"Failed to generate aged tickets report for assessment "
                f"#{assessment_id}."
            ),
        )

    filename = filepath.split(os.sep)[-1] if os.sep in filepath else filepath

    return FileResponse(
        path=filepath,
        media_type=(
            "application/vnd.openxmlformats-officedocument"
            ".spreadsheetml.sheet"
        ),
        filename=filename,
        headers={
            "Content-Disposition": f'attachment; filename="{filename}"'
        },
    )

@router.get(
    "/export/{assessment_id}/work-notes",
    responses={
        200: {
            "content": {
                "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": {}
            },
            "description": "Excel work notes issues report file",
        },
        404: {"model": ErrorResponse, "description": "Assessment not found"},
        500: {"model": ErrorResponse, "description": "Report generation failed"},
    },
    summary="Download work notes issues Excel report",
    description=(
        "Download a separate Excel report containing only tickets where "
        "work notes are stale or missing for a compliance assessment."
    ),
)
def download_work_notes_issues_report(
    assessment_id: int,
    db: Session = Depends(get_db),
):
    """
    @brief Download a separate work notes issues Excel report.
    @param assessment_id Compliance assessment ID.
    @param db Database session.
    @return FileResponse with generated Excel file.
    @raises HTTPException 404 if assessment does not exist.
    @raises HTTPException 500 if report generation fails.
    """
    assessment = service.get_compliance_assessment(db, assessment_id)

    if assessment is None:
        raise HTTPException(
            status_code=404,
            detail=f"Compliance assessment #{assessment_id} not found.",
        )

    filepath = service.generate_work_notes_issues_report(
        db=db,
        assessment_id=assessment_id,
    )

    if filepath is None or not os.path.exists(filepath):
        raise HTTPException(
            status_code=500,
            detail=(
                f"Failed to generate work notes issues report for assessment "
                f"#{assessment_id}."
            ),
        )

    filename = filepath.split(os.sep)[-1] if os.sep in filepath else filepath

    return FileResponse(
        path=filepath,
        media_type=(
            "application/vnd.openxmlformats-officedocument"
            ".spreadsheetml.sheet"
        ),
        filename=filename,
        headers={
            "Content-Disposition": f'attachment; filename="{filename}"'
        },
    )
# ===========================================================================
# HISTORY ENDPOINT
# ===========================================================================

@router.get(
    "/history",
    response_model=ComplianceHistoryResponse,
    summary="Get compliance assessment history",
    description=(
        "Get historical compliance assessments, optionally filtered by team."
    ),
)
def get_compliance_history(
    team_id: Optional[str] = Query(None, description="Filter by team ID"),
    limit: int = Query(20, ge=1, le=100, description="Max records"),
    db: Session = Depends(get_db),
) -> ComplianceHistoryResponse:
    """
    @brief Get compliance assessment history.
    @param team_id Optional team filter.
    @param limit Maximum records to return.
    @param db Database session.
    @return ComplianceHistoryResponse with assessment list.
    """
    assessments = service.get_compliance_history(db, team_id, limit)

    return ComplianceHistoryResponse(
        assessments=[_to_summary(a) for a in assessments],
        total_count=len(assessments),
    )

# ===========================================================================
# CONFIG ENDPOINTS
# ===========================================================================

@router.get(
    "/config",
    response_model=ComplianceConfigResponse,
    summary="Get compliance configuration",
    description=(
        "Get current compliance thresholds, scoring definitions, "
        "active states, and column mappings."
    ),
)
def get_compliance_config() -> ComplianceConfigResponse:
    """
    @brief Get current compliance configuration.
    @return ComplianceConfigResponse with all config details.
    """
    config = service.get_compliance_config()

    return ComplianceConfigResponse(
        enabled=config.get("enabled", True),
        thresholds=config.get("thresholds", {}),
        scoring=config.get("scoring", {}),
        max_total_score=config.get("max_total_score", 3),
        active_states=config.get("active_states", []),
        excluded_states=config.get("excluded_states", []),
        column_mapping=config.get("column_mapping", {}),
    )

@router.put(
    "/config/thresholds",
    response_model=MessageResponse,
    summary="Update compliance thresholds",
    description=(
        "Update the work notes freshness and aged ticket thresholds. "
        "Changes are saved to config.json and take effect on next assessment."
    ),
)
def update_compliance_thresholds(
    request: ComplianceThresholdsUpdateRequest,
) -> MessageResponse:
    """
    @brief Update compliance thresholds in config.
    @param request ComplianceThresholdsUpdateRequest with new values.
    @return MessageResponse confirming update.
    """
    updated = service.update_compliance_thresholds(
        work_notes_freshness_days=request.work_notes_freshness_days,
        aged_ticket_days=request.aged_ticket_days,
    )

    return MessageResponse(
        success=True,
        message=(
            f"Compliance thresholds updated: "
            f"work_notes_freshness_days={updated.get('work_notes_freshness_days')}, "
            f"aged_ticket_days={updated.get('aged_ticket_days')}"
        ),
    )