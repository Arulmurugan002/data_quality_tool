"""
schemas.py
==========
Pydantic models for request validation and response serialization.
Defines the data contracts between the React frontend and FastAPI backend.
Each schema maps to an API endpoint's input or output format.

Usage:
    from backend.models.schemas import AssessmentResponse, ResultResponse

    @router.get("/results/{id}", response_model=AssessmentResponse)
    def get_results(id: int):
        ...
"""

from datetime import datetime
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