"""
schemas.py
==========
Pydantic models for request validation and response serialization.
Defines the data contracts between the React frontend and FastAPI backend.
Each schema maps to an API endpoint's input or output format.

Usage:
    from backend.models.schemas import AssessmentResponse, ResultResponse
    from backend.models.schemas import ComplianceAssessmentSummary, ComplianceResultItem

    @router.get("/results/{id}", response_model=AssessmentResponse)
    def get_results(id: int):
        ...
"""

from datetime import date, datetime
from typing import Optional

from pydantic import BaseModel, Field

# =============================================================================
# TEAM SCHEMAS
# =============================================================================

class TeamBase(BaseModel):
    """
    @brief Base schema for team data.
    @details Used for creating and updating team configuration.
    """
    name: str = Field(..., min_length=1, max_length=100, examples=["Windpower"])
    enabled: bool = Field(True, description="Whether the team is active for processing")
    input_dir: str = Field(..., examples=["data\\input\\wp_data"])
    output_dir: str = Field(..., examples=["data\\output\\wp_output"])
    input_file: str = Field(..., examples=["wp_april_may_26.xlsx"])
    column_name: str = Field(..., examples=["Resolution notes"])
    incident_column: str = Field(..., examples=["Number"])
    resolved_by_column: str = Field(..., examples=["Resolved by"])
    check_reopen_info: bool = Field(False, description="Check for reopen information")

class TeamResponse(TeamBase):
    """
    @brief Response schema for team data — includes team_id.
    """
    team_id: str = Field(..., examples=["wp"])

    class Config:
        from_attributes = True

class TeamCreateRequest(BaseModel):
    """
    @brief Request schema for creating a new team.
    @details team_id is separate because it becomes the JSON key.
    """
    team_id: str = Field(
        ...,
        min_length=1,
        max_length=20,
        pattern=r"^[a-z0-9_]+$",
        description="Unique team identifier (lowercase, no spaces)",
        examples=["new_team"],
    )
    team_config: TeamBase

class TeamUpdateRequest(BaseModel):
    """
    @brief Request schema for updating an existing team.
    @details All fields optional — only provided fields get updated.
    """
    name: Optional[str] = Field(None, min_length=1, max_length=100)
    enabled: Optional[bool] = None
    input_dir: Optional[str] = None
    output_dir: Optional[str] = None
    input_file: Optional[str] = None
    column_name: Optional[str] = None
    incident_column: Optional[str] = None
    resolved_by_column: Optional[str] = None
    check_reopen_info: Optional[bool] = None

class TeamToggleResponse(BaseModel):
    """
    @brief Response schema after toggling a team's enabled status.
    """
    team_id: str
    team_name: str
    enabled: bool
    message: str

# =============================================================================
# SCORING WEIGHTS SCHEMAS
# =============================================================================

class ScoringWeightsRequest(BaseModel):
    """
    @brief Request schema for updating scoring weights.
    @details All weights must sum to 1.0.
    """
    completeness: float = Field(..., ge=0.0, le=1.0, examples=[0.20])
    length: float = Field(..., ge=0.0, le=1.0, examples=[0.25])
    sentiment: float = Field(..., ge=0.0, le=1.0, examples=[0.10])
    keywords: float = Field(..., ge=0.0, le=1.0, examples=[0.35])
    grammar: float = Field(..., ge=0.0, le=1.0, examples=[0.10])

class ScoringWeightsResponse(ScoringWeightsRequest):
    """
    @brief Response schema for scoring weights — includes total.
    """
    total: float = Field(..., examples=[1.0])

# =============================================================================
# CONFIG SCHEMAS
# =============================================================================

class ConfigResponse(BaseModel):
    """
    @brief Full configuration response.
    @details Returns app info, scoring weights, and all teams.
    """
    app_name: str
    app_version: str
    base_folder_path: str
    scoring_weights: ScoringWeightsResponse
    teams: list[TeamResponse]

# =============================================================================
# UPLOAD SCHEMAS
# =============================================================================

class UploadResponse(BaseModel):
    """
    @brief Response schema after file upload.
    """
    filename: str
    file_size: int = Field(..., description="File size in bytes")
    file_path: str
    team_id: str
    file_last_modified: Optional[datetime] = None
    message: str

# =============================================================================
# ASSESSMENT SCHEMAS
# =============================================================================

class AssessmentRunRequest(BaseModel):
    """
    @brief Request schema to trigger an assessment run.
    """
    team_id: str = Field(..., examples=["wp"])
    input_filename: Optional[str] = Field(
        None,
        description="Override input filename (uses config default if not provided)",
    )

class AssessmentSummary(BaseModel):
    """
    @brief Summary of an assessment run (used in lists and dashboard).
    """
    id: int
    team_id: str
    team_name: str
    input_filename: str
    total_input_count: int
    system_closed_count: int
    assessed_count: int
    mean_rating: Optional[float] = None
    median_rating: Optional[float] = None
    std_rating: Optional[float] = None
    needs_improvement_count: Optional[int] = None
    needs_improvement_percent: Optional[float] = None
    status: str
    error_message: Optional[str] = None
    created_at: datetime
    completed_at: Optional[datetime] = None

    class Config:
        from_attributes = True

# =============================================================================
# RESULT SCHEMAS
# =============================================================================

class ResultItem(BaseModel):
    """
    @brief Single ticket assessment result.
    """
    id: int
    incident_number: str
    resolved_by: Optional[str] = None
    resolution_notes: Optional[str] = None
    quality_rating: int
    overall_score: float
    completeness: float
    length: float
    sentiment: float
    keywords: float
    grammar: float
    issues: Optional[str] = None
    needs_improvement: bool
    reopen_info: Optional[str] = None

    class Config:
        from_attributes = True

class PaginatedResults(BaseModel):
    """
    @brief Paginated response for assessment results.
    @details Includes pagination metadata and result items.
    """
    assessment: AssessmentSummary
    results: list[ResultItem]
    total_count: int
    page: int
    page_size: int
    total_pages: int

# =============================================================================
# DASHBOARD SCHEMAS
# =============================================================================

class RatingDistribution(BaseModel):
    """
    @brief Quality rating distribution for charts.
    """
    rating: int = Field(..., ge=1, le=5)
    label: str
    count: int
    percentage: float

class CriteriaAverage(BaseModel):
    """
    @brief Average score per criteria — for radar chart.
    """
    criteria: str
    average_score: float

class DashboardResponse(BaseModel):
    """
    @brief Full dashboard data for a team or all teams.
    """
    team_id: Optional[str] = None
    team_name: Optional[str] = None
    total_tickets: int
    system_closed: int
    assessed_tickets: int
    mean_rating: Optional[float] = None
    needs_improvement_count: int
    needs_improvement_percent: float
    rating_distribution: list[RatingDistribution]
    criteria_averages: list[CriteriaAverage]
    latest_assessment: Optional[AssessmentSummary] = None

# =============================================================================
# HISTORY SCHEMAS
# =============================================================================

class HistoryTrendPoint(BaseModel):
    """
    @brief Single data point for historical trend chart.
    """
    assessment_id: int
    team_id: str
    team_name: str
    mean_rating: Optional[float] = None
    assessed_count: int
    needs_improvement_percent: Optional[float] = None
    created_at: datetime

class HistoryResponse(BaseModel):
    """
    @brief Historical assessments with trend data.
    """
    assessments: list[AssessmentSummary]
    trend_data: list[HistoryTrendPoint]
    total_count: int

# =============================================================================
# COMMON SCHEMAS
# =============================================================================

class MessageResponse(BaseModel):
    """
    @brief Generic message response for simple operations.
    """
    success: bool
    message: str

class ErrorResponse(BaseModel):
    """
    @brief Standard error response format.
    """
    success: bool = False
    error: str
    detail: Optional[str] = None

# =============================================================================
# COMPLIANCE SCHEMAS
# =============================================================================

# -----------------------------------------------------------------------------
# Request schemas
# -----------------------------------------------------------------------------

class ComplianceRunRequest(BaseModel):
    """
    @brief Request schema to trigger a compliance assessment run.
    @details Requires team_id to identify which team's data to assess.
             Optionally override input filename, thresholds, uploaded file
             modified timestamp, and compliance reference date.

             reference_date is date-only and is used only for compliance
             calculations. If not provided, backend uses file_last_modified.
             If file_last_modified is also missing, backend falls back to
             current server date.
    """
    team_id: str = Field(..., examples=["wp"])
    input_filename: Optional[str] = Field(
        None,
        description="Override input filename (uses config default if not provided)",
    )
    file_last_modified: Optional[datetime] = Field(
        None,
        description=(
            "Uploaded file's last modified timestamp from user's machine. "
            "Used as default compliance reference date when reference_date "
            "is not manually selected."
        ),
    )
    reference_date: Optional[date] = Field(
        None,
        description=(
            "Optional manual date-only reference date for compliance calculations. "
            "Format: YYYY-MM-DD. If provided, this takes priority over "
            "file_last_modified."
        ),
        examples=["2026-09-25"],
    )
    work_notes_freshness_days: Optional[int] = Field(
        None,
        ge=1,
        le=30,
        description="Override work notes freshness threshold in working days",
        examples=[2],
    )
    aged_ticket_days: Optional[int] = Field(
        None,
        ge=1,
        le=90,
        description="Override aged ticket threshold in working days",
        examples=[7],
    )

class ComplianceThresholdsUpdateRequest(BaseModel):
    """
    @brief Request schema for updating compliance thresholds in config.
    """
    work_notes_freshness_days: Optional[int] = Field(
        None,
        ge=1,
        le=30,
        description="Working days within which work notes should be updated",
        examples=[2],
    )
    aged_ticket_days: Optional[int] = Field(
        None,
        ge=1,
        le=90,
        description="Working days after which a ticket is considered aged",
        examples=[7],
    )

# -----------------------------------------------------------------------------
# Response schemas — Individual result
# -----------------------------------------------------------------------------

class ComplianceResultItem(BaseModel):
    """
    @brief Single ticket compliance result.
    @details Contains all per-check scores and work notes metadata.

             last_work_note_time is intentionally returned as YYYY-MM-DD string
             for frontend/API display. The database may still store full datetime
             internally for auditability.
    """
    id: int
    incident_number: str
    state: str
    priority: Optional[str] = None
    category: Optional[str] = None
    short_description: Optional[str] = None

    # Assignment
    assigned_to: Optional[str] = None
    assignment_group: Optional[str] = None

    # Dates
    opened_date: Optional[datetime] = None
    last_updated_date: Optional[datetime] = None

    # Check 1: Reopen
    reopen_count: int = 0
    reopen_score: int = 1
    last_reopened_at: Optional[datetime] = None
    last_reopened_by: Optional[str] = None

    # Check 2: Work Notes
    work_notes_score: int = 0
    last_work_note_time: Optional[str] = None
    last_work_note_by: Optional[str] = None
    work_notes_days_since: Optional[float] = None
    has_work_notes: bool = False
    human_work_notes_count: int = 0

    # Check 3: Aged Ticket
    aged_score: int = 1
    days_open: Optional[float] = None

    # Total
    total_score: int = 0
    compliance_status: str = "non_compliant"

    class Config:
        from_attributes = True

# -----------------------------------------------------------------------------
# Response schemas — Assessment summary
# -----------------------------------------------------------------------------

class ComplianceAssessmentSummary(BaseModel):
    """
    @brief Summary of a compliance assessment run.
    @details Used in dashboard cards, history lists, and after running assessment.
    """
    id: int
    team_id: str
    team_name: str
    input_filename: str
    file_last_modified: Optional[datetime] = None

    # Ticket counts
    total_input_count: int
    active_ticket_count: int
    excluded_ticket_count: int

    # Compliance summary
    compliant_count: int = 0
    partial_compliant_count: int = 0
    non_compliant_count: int = 0
    mean_compliance_score: Optional[float] = None

    # Per-check aggregates
    reopen_pass_count: int = 0
    reopen_fail_count: int = 0
    work_notes_pass_count: int = 0
    work_notes_fail_count: int = 0
    aged_pass_count: int = 0
    aged_fail_count: int = 0

    # Thresholds used
    threshold_work_notes_days: int = 2
    threshold_aged_days: int = 7

    # Status
    status: str
    error_message: Optional[str] = None
    created_at: datetime
    completed_at: Optional[datetime] = None

    class Config:
        from_attributes = True

# -----------------------------------------------------------------------------
# Response schemas — Paginated compliance results
# -----------------------------------------------------------------------------

class PaginatedComplianceResults(BaseModel):
    """
    @brief Paginated response for compliance results.
    @details Includes assessment summary, result items, and pagination metadata.
    """
    assessment: ComplianceAssessmentSummary
    results: list[ComplianceResultItem]
    total_count: int
    page: int
    page_size: int
    total_pages: int

# -----------------------------------------------------------------------------
# Response schemas — Dashboard specific
# -----------------------------------------------------------------------------

class AgedTicketItem(BaseModel):
    """
    @brief Aged ticket entry for the dashboard aged tickets section.
    @details Simplified view focused on age-related information.
    """
    incident_number: str
    state: str
    assigned_to: Optional[str] = None
    assignment_group: Optional[str] = None
    opened_date: Optional[datetime] = None
    days_open: Optional[float] = None
    priority: Optional[str] = None
    short_description: Optional[str] = None
    total_score: int = 0
    compliance_status: str = "non_compliant"

    class Config:
        from_attributes = True

class WorkNotesIssueItem(BaseModel):
    """
    @brief Work notes issue entry for the dashboard work notes section.
    @details Shows tickets where assignee has not updated work notes.

             last_work_note_time is returned as YYYY-MM-DD string for display.
    """
    incident_number: str
    state: str
    assigned_to: Optional[str] = None
    assignment_group: Optional[str] = None
    opened_date: Optional[datetime] = None
    last_work_note_time: Optional[str] = None
    last_work_note_by: Optional[str] = None
    work_notes_days_since: Optional[float] = None
    has_work_notes: bool = False
    human_work_notes_count: int = 0
    total_score: int = 0
    compliance_status: str = "non_compliant"

    class Config:
        from_attributes = True

class ComplianceDashboardResponse(BaseModel):
    """
    @brief Full compliance dashboard data.
    @details Combines summary cards, aged tickets list, and work notes issues list.
    """
    # Summary
    assessment: Optional[ComplianceAssessmentSummary] = None

    # Dashboard sections
    aged_tickets: list[AgedTicketItem] = []
    work_notes_issues: list[WorkNotesIssueItem] = []

    # Filter metadata
    total_aged_count: int = 0
    total_work_notes_issues_count: int = 0

class ComplianceConfigResponse(BaseModel):
    """
    @brief Response schema for compliance configuration.
    @details Returns current thresholds, scoring info, and column mappings.
    """
    enabled: bool = True
    thresholds: dict
    scoring: dict
    max_total_score: int = 3
    active_states: list[str]
    excluded_states: list[str]
    column_mapping: dict

class ComplianceHistoryResponse(BaseModel):
    """
    @brief Historical compliance assessments list.
    """
    assessments: list[ComplianceAssessmentSummary]
    total_count: int