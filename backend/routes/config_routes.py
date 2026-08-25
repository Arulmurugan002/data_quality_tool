"""
config_routes.py
================
FastAPI routes for reading and updating application configuration.
Handles config retrieval, scoring weight updates, team management
(list, add, edit, toggle, delete).

Endpoints:
    GET    /api/config                      — Get full configuration
    PUT    /api/config/weights              — Update scoring weights
    GET    /api/teams                       — List all teams
    POST   /api/teams                       — Add a new team
    GET    /api/teams/{team_id}             — Get a specific team
    PUT    /api/teams/{team_id}             — Update a team
    PUT    /api/teams/{team_id}/toggle      — Toggle team enabled/disabled
    DELETE /api/teams/{team_id}             — Delete a team
"""

import os
import json
from typing import Any

from fastapi import APIRouter, HTTPException, Depends
from sqlalchemy.orm import Session

from backend.models.database import get_db
from backend.models.schemas import (
    ConfigResponse,
    ScoringWeightsRequest,
    ScoringWeightsResponse,
    TeamBase,
    TeamResponse,
    TeamCreateRequest,
    TeamUpdateRequest,
    TeamToggleResponse,
    MessageResponse,
    ErrorResponse,
)
from backend.services.assessment_service import AssessmentService

# ---------------------------------------------------------------------------
# Router setup
# ---------------------------------------------------------------------------
router = APIRouter(tags=["Configuration"])

# Service instance (shared across requests)
service = AssessmentService()

# ===========================================================================
# CONFIG ENDPOINTS
# ===========================================================================

@router.get(
    "/api/config",
    response_model=ConfigResponse,
    responses={
        500: {"model": ErrorResponse, "description": "Config load failed"},
    },
    summary="Get full application configuration",
    description=(
        "Retrieve the complete application configuration including "
        "app info, scoring weights, and all team configurations."
    ),
)
def get_config() -> ConfigResponse:
    """
    @brief Get the full application configuration.
    @return ConfigResponse with app info, weights, and teams.
    @raises HTTPException 500 if config cannot be loaded.
    """

    # -------------------------------------------------------------------------
    # Get config manager
    # -------------------------------------------------------------------------
    config_manager = service.get_config_manager()

    # -------------------------------------------------------------------------
    # Get full config
    # -------------------------------------------------------------------------
    full_config, error = config_manager.get_full_config()
    if full_config is None:
        raise HTTPException(
            status_code=500,
            detail=f"Failed to load configuration: {error}",
        )

    # -------------------------------------------------------------------------
    # Extract app info
    # -------------------------------------------------------------------------
    app_info: dict[str, Any] = full_config.get("app", {})
    common_info: dict[str, Any] = full_config.get("common_information", {})

    # -------------------------------------------------------------------------
    # Extract scoring weights
    # -------------------------------------------------------------------------
    weights: dict[str, float] = common_info.get("scoring_weights", {})
    weight_total: float = round(sum(weights.values()), 2)

    # -------------------------------------------------------------------------
    # Extract teams
    # -------------------------------------------------------------------------
    teams_dict: dict[str, Any] = full_config.get("teams", {})
    teams_list: list[TeamResponse] = []

    for team_id, team_cfg in teams_dict.items():
        teams_list.append(
            TeamResponse(
                team_id=team_id,
                name=team_cfg.get("name", ""),
                enabled=team_cfg.get("enabled", True),
                input_dir=team_cfg.get("input_dir", ""),
                output_dir=team_cfg.get("output_dir", ""),
                input_file=team_cfg.get("input_file", ""),
                column_name=team_cfg.get("column_name", ""),
                incident_column=team_cfg.get("incident_column", ""),
                resolved_by_column=team_cfg.get("resolved_by_column", ""),
                check_reopen_info=team_cfg.get("check_reopen_info", False),
            )
        )

    # -------------------------------------------------------------------------
    # Build response
    # -------------------------------------------------------------------------
    return ConfigResponse(
        app_name=app_info.get("name", ""),
        app_version=app_info.get("version", ""),
        base_folder_path=common_info.get("base_folder_path", ""),
        scoring_weights=ScoringWeightsResponse(
            completeness=weights.get("completeness", 0.0),
            length=weights.get("length", 0.0),
            sentiment=weights.get("sentiment", 0.0),
            keywords=weights.get("keywords", 0.0),
            grammar=weights.get("grammar", 0.0),
            total=weight_total,
        ),
        teams=teams_list,
    )

@router.put(
    "/api/config/weights",
    response_model=ScoringWeightsResponse,
    responses={
        400: {"model": ErrorResponse, "description": "Invalid weights"},
        500: {"model": ErrorResponse, "description": "Save failed"},
    },
    summary="Update scoring weights",
    description=(
        "Update the scoring weights used for quality assessment. "
        "All five weights must sum to exactly 1.0."
    ),
)
def update_weights(
    request: ScoringWeightsRequest,
) -> ScoringWeightsResponse:
    """
    @brief Update the scoring weights in config.json.
    @param request ScoringWeightsRequest with all five weight values.
    @return ScoringWeightsResponse with updated weights and total.
    @raises HTTPException 400 if weights don't sum to 1.0.
    @raises HTTPException 500 if config save fails.
    """

    # -------------------------------------------------------------------------
    # Validate: weights must sum to 1.0
    # -------------------------------------------------------------------------
    weight_total: float = round(
        request.completeness
        + request.length
        + request.sentiment
        + request.keywords
        + request.grammar,
        2,
    )

    if weight_total != 1.0:
        raise HTTPException(
            status_code=400,
            detail=(
                f"Scoring weights must sum to 1.0. "
                f"Current total: {weight_total}"
            ),
        )

    # -------------------------------------------------------------------------
    # Update config
    # -------------------------------------------------------------------------
    config_manager = service.get_config_manager()
    full_config, error = config_manager.get_full_config()

    if full_config is None:
        raise HTTPException(
            status_code=500,
            detail=f"Failed to load configuration: {error}",
        )

    # Update weights in config dict
    full_config["common_information"]["scoring_weights"] = {
        "completeness": request.completeness,
        "length": request.length,
        "sentiment": request.sentiment,
        "keywords": request.keywords,
        "grammar": request.grammar,
    }

    # Save to file
    success, error = config_manager.update_config_file(full_config)
    if success is None:
        raise HTTPException(
            status_code=500,
            detail=f"Failed to save configuration: {error}",
        )

    # -------------------------------------------------------------------------
    # Return updated weights
    # -------------------------------------------------------------------------
    return ScoringWeightsResponse(
        completeness=request.completeness,
        length=request.length,
        sentiment=request.sentiment,
        keywords=request.keywords,
        grammar=request.grammar,
        total=weight_total,
    )

# ===========================================================================
# TEAM ENDPOINTS
# ===========================================================================

@router.get(
    "/api/teams",
    response_model=list[TeamResponse],
    summary="List all teams",
    description="Retrieve all configured teams with their settings.",
)
def list_teams() -> list[TeamResponse]:
    """
    @brief Get all configured teams.
    @return List of TeamResponse objects.
    """

    # -------------------------------------------------------------------------
    # Get all team IDs
    # -------------------------------------------------------------------------
    team_ids, error = service.get_team_ids()
    if team_ids is None:
        raise HTTPException(
            status_code=500,
            detail=f"Failed to get team IDs: {error}",
        )

    # -------------------------------------------------------------------------
    # Build team list
    # -------------------------------------------------------------------------
    teams: list[TeamResponse] = []

    for team_id in team_ids:
        team_cfg, error = service.get_team_config(team_id)
        if team_cfg is None:
            continue

        teams.append(
            TeamResponse(
                team_id=team_id,
                name=team_cfg.get("name", ""),
                enabled=team_cfg.get("enabled", True),
                input_dir=team_cfg.get("input_dir", ""),
                output_dir=team_cfg.get("output_dir", ""),
                input_file=team_cfg.get("input_file", ""),
                column_name=team_cfg.get("column_name", ""),
                incident_column=team_cfg.get("incident_column", ""),
                resolved_by_column=team_cfg.get("resolved_by_column", ""),
                check_reopen_info=team_cfg.get("check_reopen_info", False),
            )
        )

    return teams

@router.post(
    "/api/teams",
    response_model=TeamResponse,
    status_code=201,
    responses={
        400: {"model": ErrorResponse, "description": "Invalid input"},
        409: {"model": ErrorResponse, "description": "Team already exists"},
        500: {"model": ErrorResponse, "description": "Save failed"},
    },
    summary="Add a new team",
    description=(
        "Add a new team to the configuration. The team_id must be unique, "
        "lowercase, and contain only letters, numbers, and underscores."
    ),
)
def add_team(
    request: TeamCreateRequest,
) -> TeamResponse:
    """
    @brief Add a new team to config.json.
    @param request TeamCreateRequest with team_id and team configuration.
    @return TeamResponse with the newly created team.
    @raises HTTPException 409 if team_id already exists.
    @raises HTTPException 500 if config save fails.
    """

    # -------------------------------------------------------------------------
    # Check if team already exists
    # -------------------------------------------------------------------------
    existing_cfg, _ = service.get_team_config(request.team_id)
    if existing_cfg is not None:
        raise HTTPException(
            status_code=409,
            detail=f"Team '{request.team_id}' already exists.",
        )

    # -------------------------------------------------------------------------
    # Build team config dict
    # -------------------------------------------------------------------------
    team_config: dict[str, Any] = {
        "name": request.team_config.name,
        "enabled": request.team_config.enabled,
        "input_dir": request.team_config.input_dir,
        "output_dir": request.team_config.output_dir,
        "input_file": request.team_config.input_file,
        "column_name": request.team_config.column_name,
        "incident_column": request.team_config.incident_column,
        "resolved_by_column": request.team_config.resolved_by_column,
        "check_reopen_info": request.team_config.check_reopen_info,
    }

    # -------------------------------------------------------------------------
    # Add team via config manager
    # -------------------------------------------------------------------------
    config_manager = service.get_config_manager()
    success, error = config_manager.add_team(request.team_id, team_config)

    if success is None:
        raise HTTPException(
            status_code=500,
            detail=f"Failed to add team: {error}",
        )

    # -------------------------------------------------------------------------
    # Create input/output directories
    # -------------------------------------------------------------------------
    base_path, _ = config_manager.get_base_folder_path()
    if base_path:
        input_path = os.path.join(str(base_path), request.team_config.input_dir)
        output_path = os.path.join(str(base_path), request.team_config.output_dir)
        os.makedirs(input_path, exist_ok=True)
        os.makedirs(output_path, exist_ok=True)

    # -------------------------------------------------------------------------
    # Return created team
    # -------------------------------------------------------------------------
    return TeamResponse(
        team_id=request.team_id,
        name=request.team_config.name,
        enabled=request.team_config.enabled,
        input_dir=request.team_config.input_dir,
        output_dir=request.team_config.output_dir,
        input_file=request.team_config.input_file,
        column_name=request.team_config.column_name,
        incident_column=request.team_config.incident_column,
        resolved_by_column=request.team_config.resolved_by_column,
        check_reopen_info=request.team_config.check_reopen_info,
    )

@router.get(
    "/api/teams/{team_id}",
    response_model=TeamResponse,
    responses={
        404: {"model": ErrorResponse, "description": "Team not found"},
    },
    summary="Get a specific team",
    description="Retrieve configuration for a specific team by its ID.",
)
def get_team(team_id: str) -> TeamResponse:
    """
    @brief Get a specific team's configuration.
    @param team_id The team identifier (path parameter).
    @return TeamResponse with team configuration.
    @raises HTTPException 404 if team not found.
    """

    # -------------------------------------------------------------------------
    # Get team config
    # -------------------------------------------------------------------------
    team_cfg, error = service.get_team_config(team_id)
    if team_cfg is None:
        raise HTTPException(
            status_code=404,
            detail=f"Team '{team_id}' not found in configuration.",
        )

    return TeamResponse(
        team_id=team_id,
        name=team_cfg.get("name", ""),
        enabled=team_cfg.get("enabled", True),
        input_dir=team_cfg.get("input_dir", ""),
        output_dir=team_cfg.get("output_dir", ""),
        input_file=team_cfg.get("input_file", ""),
        column_name=team_cfg.get("column_name", ""),
        incident_column=team_cfg.get("incident_column", ""),
        resolved_by_column=team_cfg.get("resolved_by_column", ""),
        check_reopen_info=team_cfg.get("check_reopen_info", False),
    )

@router.put(
    "/api/teams/{team_id}",
    response_model=TeamResponse,
    responses={
        404: {"model": ErrorResponse, "description": "Team not found"},
        500: {"model": ErrorResponse, "description": "Save failed"},
    },
    summary="Update a team",
    description=(
        "Update configuration for an existing team. "
        "Only provided fields will be updated — omitted fields remain unchanged."
    ),
)
def update_team(
    team_id: str,
    request: TeamUpdateRequest,
) -> TeamResponse:
    """
    @brief Update an existing team's configuration.
    @param team_id The team identifier (path parameter).
    @param request TeamUpdateRequest with fields to update.
    @return TeamResponse with updated team configuration.
    @raises HTTPException 404 if team not found.
    @raises HTTPException 500 if config save fails.
    """

    # -------------------------------------------------------------------------
    # Validate: team exists
    # -------------------------------------------------------------------------
    config_manager = service.get_config_manager()
    team_cfg, error = service.get_team_config(team_id)

    if team_cfg is None:
        raise HTTPException(
            status_code=404,
            detail=f"Team '{team_id}' not found in configuration.",
        )

    # -------------------------------------------------------------------------
    # Apply partial updates (only provided fields)
    # -------------------------------------------------------------------------
    update_data: dict[str, Any] = request.model_dump(exclude_none=True)

    for key, value in update_data.items():
        team_cfg[key] = value

    # -------------------------------------------------------------------------
    # Save to config.json
    # -------------------------------------------------------------------------
    full_config, error = config_manager.get_full_config()
    if full_config is None:
        raise HTTPException(
            status_code=500,
            detail=f"Failed to load configuration: {error}",
        )

    full_config["teams"][team_id] = team_cfg

    success, error = config_manager.update_config_file(full_config)
    if success is None:
        raise HTTPException(
            status_code=500,
            detail=f"Failed to save configuration: {error}",
        )

    # -------------------------------------------------------------------------
    # Return updated team
    # -------------------------------------------------------------------------
    return TeamResponse(
        team_id=team_id,
        name=team_cfg.get("name", ""),
        enabled=team_cfg.get("enabled", True),
        input_dir=team_cfg.get("input_dir", ""),
        output_dir=team_cfg.get("output_dir", ""),
        input_file=team_cfg.get("input_file", ""),
        column_name=team_cfg.get("column_name", ""),
        incident_column=team_cfg.get("incident_column", ""),
        resolved_by_column=team_cfg.get("resolved_by_column", ""),
        check_reopen_info=team_cfg.get("check_reopen_info", False),
    )

@router.put(
    "/api/teams/{team_id}/toggle",
    response_model=TeamToggleResponse,
    responses={
        404: {"model": ErrorResponse, "description": "Team not found"},
        500: {"model": ErrorResponse, "description": "Save failed"},
    },
    summary="Toggle team enabled/disabled",
    description=(
        "Toggle a team's enabled status. If currently enabled, "
        "it will be disabled and vice versa."
    ),
)
def toggle_team(
    team_id: str,
) -> TeamToggleResponse:
    """
    @brief Toggle a team's enabled/disabled status.
    @param team_id The team identifier (path parameter).
    @return TeamToggleResponse with new enabled status.
    @raises HTTPException 404 if team not found.
    @raises HTTPException 500 if config save fails.
    """

    # -------------------------------------------------------------------------
    # Validate: team exists
    # -------------------------------------------------------------------------
    config_manager = service.get_config_manager()
    team_cfg, error = service.get_team_config(team_id)

    if team_cfg is None:
        raise HTTPException(
            status_code=404,
            detail=f"Team '{team_id}' not found in configuration.",
        )

    # -------------------------------------------------------------------------
    # Toggle enabled flag
    # -------------------------------------------------------------------------
    current_enabled: bool = team_cfg.get("enabled", True)
    new_enabled: bool = not current_enabled
    team_cfg["enabled"] = new_enabled

    # -------------------------------------------------------------------------
    # Save to config.json
    # -------------------------------------------------------------------------
    full_config, error = config_manager.get_full_config()
    if full_config is None:
        raise HTTPException(
            status_code=500,
            detail=f"Failed to load configuration: {error}",
        )

    full_config["teams"][team_id] = team_cfg

    success, error = config_manager.update_config_file(full_config)
    if success is None:
        raise HTTPException(
            status_code=500,
            detail=f"Failed to save configuration: {error}",
        )

    # -------------------------------------------------------------------------
    # Return toggle result
    # -------------------------------------------------------------------------
    team_name: str = team_cfg.get("name", team_id)
    status_text: str = "enabled" if new_enabled else "disabled"

    return TeamToggleResponse(
        team_id=team_id,
        team_name=team_name,
        enabled=new_enabled,
        message=f"Team '{team_name}' has been {status_text}.",
    )

@router.delete(
    "/api/teams/{team_id}",
    response_model=MessageResponse,
    responses={
        404: {"model": ErrorResponse, "description": "Team not found"},
        500: {"model": ErrorResponse, "description": "Save failed"},
    },
    summary="Delete a team",
    description=(
        "Remove a team from the configuration. "
        "This does NOT delete assessment history or files."
    ),
)
def delete_team(
    team_id: str,
) -> MessageResponse:
    """
    @brief Delete a team from config.json.
    @param team_id The team identifier (path parameter).
    @return MessageResponse confirming deletion.
    @raises HTTPException 404 if team not found.
    @raises HTTPException 500 if config save fails.
    """

    # -------------------------------------------------------------------------
    # Validate: team exists
    # -------------------------------------------------------------------------
    config_manager = service.get_config_manager()
    team_cfg, error = service.get_team_config(team_id)

    if team_cfg is None:
        raise HTTPException(
            status_code=404,
            detail=f"Team '{team_id}' not found in configuration.",
        )

    team_name: str = team_cfg.get("name", team_id)

    # -------------------------------------------------------------------------
    # Remove team from config
    # -------------------------------------------------------------------------
    full_config, error = config_manager.get_full_config()
    if full_config is None:
        raise HTTPException(
            status_code=500,
            detail=f"Failed to load configuration: {error}",
        )

    del full_config["teams"][team_id]

    success, error = config_manager.update_config_file(full_config)
    if success is None:
        raise HTTPException(
            status_code=500,
            detail=f"Failed to save configuration: {error}",
        )

    # -------------------------------------------------------------------------
    # Return confirmation
    # -------------------------------------------------------------------------
    return MessageResponse(
        success=True,
        message=(
            f"Team '{team_name}' ({team_id}) removed from configuration. "
            f"Assessment history and files are preserved."
        ),
    )