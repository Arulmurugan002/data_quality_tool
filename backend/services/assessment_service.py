"""
assessment_service.py
=====================
Bridge layer between FastAPI routes and the existing DQT engine.
Coordinates file upload, assessment execution, result storage,
and report generation. All DQT engine interactions go through
this service — routes never call DQT modules directly.

Usage:
    from backend.services.assessment_service import AssessmentService

    service = AssessmentService()
    assessment = service.run_assessment(db, team_id, filename)
"""
import matplotlib
matplotlib.use('Agg')

import os
from datetime import datetime
from typing import Any, Optional, cast

import pandas as pd
from sqlalchemy.orm import Session

from src.log_manager import LogManager
from src.config_manager import ConfigManager
from src.file_manager import FileManager
from src.assessor import Assessor
from src.report_generator import ReportGenerator
from backend.models.database import Assessment, AssessmentResult

class AssessmentService:
    """
    @brief Service layer that bridges FastAPI routes to the DQT engine.
    @details Handles the full lifecycle:
             1. Save uploaded file to team input directory
             2. Initialize DQT engine modules
             3. Run assessment pipeline
             4. Store results in database
             5. Return assessment metadata
    """

    # Hardcoded paths (same as main.py)
    CONFIG_FILE_PATH = r"config\config.json"
    BASE_FOLDER_PATH = r"C:\data_quality_tool"

    def __init__(self) -> None:
        """
        @brief Initialize the service with DQT engine modules.
        @return None
        @details
        Initializes LogManager, ConfigManager, FileManager, Assessor,
        and ReportGenerator — same order as main.py.
        """
        # Initialize logging (safe to call multiple times — singleton pattern)
        LogManager(self.BASE_FOLDER_PATH)
        self.__logger = LogManager.get_logger(os.path.basename(__file__))

        # Initialize DQT engine modules
        self.__config_manager = ConfigManager(self.CONFIG_FILE_PATH)
        self.__file_manager = FileManager(self.__config_manager)
        self.__assessor = Assessor(self.__config_manager)
        self.__report_generator = ReportGenerator(
            self.__config_manager, self.__file_manager
        )

        self.__logger.info("AssessmentService initialized")

    # =========================================================================
    # PUBLIC WRAPPER METHODS (for routes to access config cleanly)
    # =========================================================================

    def get_team_config(self, team_id: str) -> tuple:
        """
        @brief Public wrapper to get team configuration from ConfigManager.
        @param team_id The team identifier (e.g., "wp" or "se").
        @return A tuple containing:
                - Team config dict (dict or None)
                - Error information
        """
        return self.__config_manager.get_team_config(team_id)

    def get_team_ids(self) -> tuple:
        """
        @brief Public wrapper to get all team IDs from ConfigManager.
        @return A tuple containing:
                - List of team ID strings (list or None)
                - Error information
        """
        return self.__config_manager.get_team_ids()

    def get_config_manager(self) -> ConfigManager:
        """
        @brief Returns the ConfigManager instance for config routes.
        @return ConfigManager instance.
        """
        return self.__config_manager

    # =========================================================================
    # PUBLIC METHODS
    # =========================================================================

    def save_uploaded_file(
        self, team_id: str, file_content: bytes, filename: str
    ) -> tuple:
        """
        @brief Save an uploaded file to the team's input directory.
        @param team_id The team identifier (e.g., "wp").
        @param file_content The raw file bytes from the upload.
        @param filename The original filename (e.g., "wp_data.xlsx").
        @return A tuple containing:
                - The saved file path (str or None)
                - Error message (str or None)
        """
        try:
            # Get team config for input directory
            team_cfg, error = self.__config_manager.get_team_config(team_id)
            if team_cfg is None:
                return None, f"Invalid team ID: {team_id}"

            # Resolve full input directory path (returns tuple)
            base_path, error = self.__config_manager.get_base_folder_path()
            if base_path is None:
                return None, f"Failed to get base path: {error}"

            input_dir = os.path.join(str(base_path), team_cfg["input_dir"])
            os.makedirs(input_dir, exist_ok=True)

            # Save file
            file_path = os.path.join(input_dir, filename)
            with open(file_path, "wb") as f:
                f.write(file_content)

            file_size = os.path.getsize(file_path)
            self.__logger.info(
                f"File saved: {file_path} | Size: {file_size} bytes"
            )
            return file_path, None

        except Exception as e:
            self.__logger.error(f"Failed to save uploaded file: {str(e)}")
            return None, str(e)

    def run_assessment(
        self,
        db: Session,
        team_id: str,
        input_filename: Optional[str] = None,
    ) -> tuple:
        """
        @brief Run the full assessment pipeline for a team.
        @param db SQLAlchemy database session.
        @param team_id The team identifier (e.g., "wp").
        @param input_filename Override input filename (uses config default if None).
        @return A tuple containing:
                - Assessment database object (Assessment or None)
                - Error message (str or None)
        """
        assessment: Optional[Assessment] = None

        try:
            # Get team config
            team_cfg, error = self.__config_manager.get_team_config(team_id)
            if team_cfg is None:
                return None, f"Invalid team ID: {team_id}"

            # Determine input filename
            actual_filename: str = input_filename or team_cfg["input_file"]

            # -----------------------------------------------------------------
            # Step 1: Create assessment record
            # -----------------------------------------------------------------
            assessment = Assessment(
                team_id=team_id,
                team_name=team_cfg["name"],
                input_filename=actual_filename,
                status="running",
                created_at=datetime.utcnow(),
            )
            db.add(assessment)
            db.commit()
            db.refresh(assessment)

            # Get the ID as a plain int after refresh
            assessment_id: int = int(assessment.id)  # type: ignore[arg-type]

            self.__logger.info(
                f"Assessment #{assessment_id} started for team: {team_id}"
            )

            # -----------------------------------------------------------------
            # Step 2: If custom filename provided, temporarily update config
            # -----------------------------------------------------------------
            original_filename: str = team_cfg["input_file"]
            if input_filename and input_filename != original_filename:
                self.__config_manager.set_team_input_file(
                    team_id, input_filename
                )

            # -----------------------------------------------------------------
            # Step 3: Read input file
            # -----------------------------------------------------------------
            df, error = self.__file_manager.read_input_file(team_id)
            if df is None:
                self.__update_assessment_failed(
                    db, assessment, f"Failed to read input: {error}"
                )
                if input_filename and input_filename != original_filename:
                    self.__config_manager.set_team_input_file(
                        team_id, original_filename
                    )
                return None, str(error)

            # -----------------------------------------------------------------
            # Step 4: Validate required columns
            # -----------------------------------------------------------------
            is_valid, error = self.__file_manager.validate_required_columns(
                team_id, df
            )
            if not is_valid:
                self.__update_assessment_failed(
                    db, assessment, f"Column validation failed: {error}"
                )
                if input_filename and input_filename != original_filename:
                    self.__config_manager.set_team_input_file(
                        team_id, original_filename
                    )
                return None, str(error)

            # -----------------------------------------------------------------
            # Step 5: Run quality assessment
            # -----------------------------------------------------------------
            # Business rule:
            # Quality assessment should run only for completed tickets because
            # resolution note quality is meaningful only for Resolved/Closed
            # tickets. Active tickets are handled separately by the compliance
            # assessment pipeline.
            quality_df, filter_error = self.__filter_quality_assessment_tickets(
                df
            )

            if filter_error:
                self.__update_assessment_failed(
                    db,
                    assessment,
                    f"Quality ticket filtering failed: {filter_error}",
                )
                if input_filename and input_filename != original_filename:
                    self.__config_manager.set_team_input_file(
                        team_id, original_filename
                    )
                return None, str(filter_error)

            if quality_df.empty:
                self.__logger.warning(
                    "No Resolved/Closed tickets found for quality assessment. "
                    "Assessment will complete with zero quality-assessed tickets."
                )
                results_df = pd.DataFrame()
            else:
                results_df, error = self.__assessor.assess_dataframe(
                    team_id, quality_df
                )
                if results_df is None:
                    self.__update_assessment_failed(
                        db, assessment, f"Assessment failed: {error}"
                    )
                    if input_filename and input_filename != original_filename:
                        self.__config_manager.set_team_input_file(
                            team_id, original_filename
                        )
                    return None, str(error)

            # -----------------------------------------------------------------
            # Step 6: Write output .xlsx file
            # -----------------------------------------------------------------
            output_path: Optional[str] = None
            if not results_df.empty:
                out_result, error = self.__file_manager.write_output_file(
                    team_id, results_df
                )
                if out_result is not None:
                    output_path = str(out_result)
                else:
                    self.__logger.warning(
                        f"Failed to write output file: {error}"
                    )

            # -----------------------------------------------------------------
            # Step 7: Generate histogram
            # -----------------------------------------------------------------
            histogram_path: Optional[str] = None
            if not results_df.empty:
                fig, error = self.__report_generator.create_histogram(
                    team_id, results_df
                )
                if fig is not None:
                    hist_result, error = self.__file_manager.save_histogram(
                        team_id, fig
                    )
                    if hist_result is not None:
                        histogram_path = str(hist_result)
                    import matplotlib.pyplot as plt
                    plt.close(fig)

            # -----------------------------------------------------------------
            # Step 8: Generate report for summary stats
            # -----------------------------------------------------------------
            report: Optional[dict[str, Any]] = None
            if not results_df.empty:
                report_result, error = self.__report_generator.generate_report(
                    results_df
                )
                if report_result is not None:
                    report = report_result

            # -----------------------------------------------------------------
            # Step 9: Store results in database
            # -----------------------------------------------------------------
            # Keep total_input_count as the full uploaded file count.
            # Assessed count should represent only quality-assessed tickets,
            # which are now limited to Resolved/Closed tickets.
            total_input: int = len(df)
            system_closed: int = int(self.__assessor.get_system_closed_count())
            assessed_count: int = len(results_df) if not results_df.empty else 0

            # Store individual ticket results
            if not results_df.empty:
                self.__store_results(db, assessment_id, results_df)

            # -----------------------------------------------------------------
            # Step 10: Update assessment record — completed
            # -----------------------------------------------------------------
            assessment.total_input_count = total_input  # type: ignore[assignment]
            assessment.system_closed_count = system_closed  # type: ignore[assignment]
            assessment.assessed_count = assessed_count  # type: ignore[assignment]
            assessment.output_filepath = output_path  # type: ignore[assignment]
            assessment.histogram_filepath = histogram_path  # type: ignore[assignment]
            assessment.status = "completed"  # type: ignore[assignment]
            assessment.completed_at = datetime.utcnow()  # type: ignore[assignment]

            if report and report.get("summary"):
                summary = report["summary"]
                assessment.mean_rating = summary.get("mean_rating")  # type: ignore[assignment]
                assessment.median_rating = summary.get("median_rating")  # type: ignore[assignment]
                assessment.std_rating = summary.get("std_rating")  # type: ignore[assignment]
                assessment.needs_improvement_count = summary.get(  # type: ignore[assignment]
                    "needs_improvement_count", 0
                )
                assessment.needs_improvement_percent = summary.get(  # type: ignore[assignment]
                    "needs_improvement_percent", 0.0
                )

            db.commit()
            db.refresh(assessment)

            # Restore original filename if overridden
            if input_filename and input_filename != original_filename:
                self.__config_manager.set_team_input_file(
                    team_id, original_filename
                )

            self.__logger.info(
                f"Assessment #{assessment_id} completed | "
                f"Team: {team_id} | Assessed: {assessed_count} | "
                f"Mean rating: {assessment.mean_rating}"
            )

            return assessment, None

        except Exception as e:
            self.__logger.error(
                f"Assessment failed with exception: {str(e)}"
            )
            if assessment:
                self.__update_assessment_failed(db, assessment, str(e))
            return None, str(e)

    def get_assessment(
        self, db: Session, assessment_id: int
    ) -> Optional[Assessment]:
        """
        @brief Retrieve a single assessment by ID.
        @param db SQLAlchemy database session.
        @param assessment_id The assessment ID.
        @return Assessment object or None.
        """
        return db.query(Assessment).filter(
            Assessment.id == assessment_id
        ).first()

    def get_assessment_results(
        self,
        db: Session,
        assessment_id: int,
        page: int = 1,
        page_size: int = 50,
        rating_filter: Optional[int] = None,
        search: Optional[str] = None,
    ) -> tuple:
        """
        @brief Retrieve paginated results for an assessment.
        @param db SQLAlchemy database session.
        @param assessment_id The assessment ID.
        @param page Page number (1-based).
        @param page_size Number of results per page.
        @param rating_filter Filter by quality rating (1-5).
        @param search Search text in incident_number or resolution_notes.
        @return A tuple containing:
                - List of AssessmentResult objects
                - Total count (int)
                - Total pages (int)
        """
        query = db.query(AssessmentResult).filter(
            AssessmentResult.assessment_id == assessment_id
        )

        # Apply rating filter
        if rating_filter is not None:
            query = query.filter(
                AssessmentResult.quality_rating == rating_filter
            )

        # Apply search filter
        if search:
            search_pattern = f"%{search}%"
            query = query.filter(
                (AssessmentResult.incident_number.ilike(search_pattern))
                | (AssessmentResult.resolution_notes.ilike(search_pattern))
                | (AssessmentResult.resolved_by.ilike(search_pattern))
            )

        # Get total count
        total_count: int = query.count()
        total_pages: int = max(1, (total_count + page_size - 1) // page_size)

        # Apply pagination
        offset: int = (page - 1) * page_size
        results = query.offset(offset).limit(page_size).all()

        return results, total_count, total_pages

    def get_assessments_by_team(
        self,
        db: Session,
        team_id: Optional[str] = None,
        limit: int = 50,
    ) -> list:
        """
        @brief Retrieve assessment history, optionally filtered by team.
        @param db SQLAlchemy database session.
        @param team_id Filter by team ID (None for all teams).
        @param limit Maximum number of records to return.
        @return List of Assessment objects ordered by created_at descending.
        """
        query = db.query(Assessment).filter(
            Assessment.status == "completed"
        )

        if team_id:
            query = query.filter(Assessment.team_id == team_id)

        return query.order_by(Assessment.created_at.desc()).limit(limit).all()

    def get_dashboard_data(
        self, db: Session, team_id: Optional[str] = None
    ) -> dict:
        """
        @brief Aggregate dashboard statistics from the latest assessment.
        @param db SQLAlchemy database session.
        @param team_id Filter by team ID (None for latest across all teams).
        @return Dictionary with dashboard data.
        """
        # Get latest completed assessment
        query = db.query(Assessment).filter(
            Assessment.status == "completed"
        )
        if team_id:
            query = query.filter(Assessment.team_id == team_id)

        latest: Optional[Assessment] = query.order_by(
            Assessment.created_at.desc()
        ).first()

        if latest is None:
            return {
                "team_id": team_id,
                "team_name": None,
                "total_tickets": 0,
                "system_closed": 0,
                "assessed_tickets": 0,
                "mean_rating": None,
                "needs_improvement_count": 0,
                "needs_improvement_percent": 0.0,
                "rating_distribution": [],
                "criteria_averages": [],
                "latest_assessment": None,
            }

        # Get the ID as plain int for private methods
        latest_id: int = int(latest.id)  # type: ignore[arg-type]

        # Get rating distribution from results
        rating_distribution = self.__get_rating_distribution(db, latest_id)

        # Get criteria averages from results
        criteria_averages = self.__get_criteria_averages(db, latest_id)

        return {
            "team_id": latest.team_id,
            "team_name": latest.team_name,
            "total_tickets": latest.total_input_count,
            "system_closed": latest.system_closed_count,
            "assessed_tickets": latest.assessed_count,
            "mean_rating": latest.mean_rating,
            "needs_improvement_count": latest.needs_improvement_count or 0,
            "needs_improvement_percent": latest.needs_improvement_percent or 0.0,
            "rating_distribution": rating_distribution,
            "criteria_averages": criteria_averages,
            "latest_assessment": latest,
        }

    def get_trend_data(
        self,
        db: Session,
        team_id: Optional[str] = None,
        limit: int = 20,
    ) -> list:
        """
        @brief Get historical trend data for line charts.
        @param db SQLAlchemy database session.
        @param team_id Filter by team ID (None for all teams).
        @param limit Maximum number of data points.
        @return List of trend data dictionaries.
        """
        query = db.query(Assessment).filter(
            Assessment.status == "completed"
        )
        if team_id:
            query = query.filter(Assessment.team_id == team_id)

        assessments = query.order_by(
            Assessment.created_at.asc()
        ).limit(limit).all()

        trend_data: list[dict[str, Any]] = []
        for a in assessments:
            trend_data.append({
                "assessment_id": int(a.id),  # type: ignore[arg-type]
                "team_id": a.team_id,
                "team_name": a.team_name,
                "mean_rating": a.mean_rating,
                "assessed_count": a.assessed_count,
                "needs_improvement_percent": a.needs_improvement_percent,
                "created_at": a.created_at,
            })

        return trend_data

    def get_output_filepath(
        self, db: Session, assessment_id: int
    ) -> Optional[str]:
        """
        @brief Get the output .xlsx file path for download.
        @param db SQLAlchemy database session.
        @param assessment_id The assessment ID.
        @return File path string or None.
        """
        assessment: Optional[Assessment] = self.get_assessment(
            db, assessment_id
        )
        if assessment is None:
            return None

        filepath = assessment.output_filepath
        if filepath and os.path.exists(str(filepath)):# type: ignore
            return str(filepath)
        return None

    def get_histogram_filepath(
        self, db: Session, assessment_id: int
    ) -> Optional[str]:
        """
        @brief Get the histogram .png file path for display.
        @param db SQLAlchemy database session.
        @param assessment_id The assessment ID.
        @return File path string or None.
        """
        assessment: Optional[Assessment] = self.get_assessment(
            db, assessment_id
        )
        if assessment is None:
            return None

        filepath = assessment.histogram_filepath
        if filepath and os.path.exists(str(filepath)):# type: ignore
            return str(filepath)
        return None

    def delete_assessment(self, db: Session, assessment_id: int) -> bool:
        """
        @brief Delete an assessment and all its results.
        @param db SQLAlchemy database session.
        @param assessment_id The assessment ID.
        @return True if deleted, False if not found.
        """
        assessment: Optional[Assessment] = self.get_assessment(
            db, assessment_id
        )
        if assessment is None:
            return False

        db.delete(assessment)  # Cascade deletes results
        db.commit()

        self.__logger.info(f"Assessment #{assessment_id} deleted")
        return True

    # =========================================================================
    # PRIVATE METHODS
    # =========================================================================

    def __filter_quality_assessment_tickets(
        self, df: pd.DataFrame) -> tuple[pd.DataFrame, Optional[str]]:
        """
        @brief Filter tickets applicable for quality assessment.
        @param df Uploaded ServiceNow incident dataframe.
        @return Tuple containing:
                - Filtered dataframe containing only Resolved/Closed tickets.
                - Error message if state column is missing, otherwise None.

        @details
        Quality assessment should evaluate only completed tickets because
        resolution note quality is meaningful only after a ticket is resolved
        or closed.

        Supported state columns:
            - State
            - Incident state

        Included states:
            - Resolved
            - Closed
        """
        if df is None or df.empty:
            return pd.DataFrame(), None

        # Prefer "State" because the current ServiceNow export uses it.
        # Keep "Incident state" as fallback for older/export-specific formats.
        state_column: Optional[str] = None

        for candidate in ["State", "Incident state"]:
            if candidate in df.columns:
                state_column = candidate
                break

        if state_column is None:
            return (
                pd.DataFrame(),
                "Missing required state column for quality filtering. "
                "Expected 'State' or 'Incident state'.",
            )

        allowed_quality_states = {"resolved", "closed"}

        # Normalize state values safely:
        # - handle null values
        # - trim spaces
        # - make comparison case-insensitive
        normalized_state = (
            df[state_column]
            .fillna("")
            .astype(str)
            .str.strip()
            .str.lower()
        )

        quality_df = df[normalized_state.isin(allowed_quality_states)].copy()

        self.__logger.info(
            "Quality assessment ticket filter applied | "
            f"State column: {state_column} | "
            f"Input rows: {len(df)} | "
            f"Quality eligible rows: {len(quality_df)} | "
            f"Excluded rows: {len(df) - len(quality_df)}"
        )

        return quality_df, None
    
    def __store_results(
        self, db: Session, assessment_id: int, results_df: pd.DataFrame
    ) -> None:
        """
        @brief Store assessment results DataFrame into the database.
        @param db SQLAlchemy database session.
        @param assessment_id The parent assessment ID.
        @param results_df The results DataFrame from the assessor.
        @return None
        """
        result_objects: list[AssessmentResult] = []

        for _, row in results_df.iterrows():
            result = AssessmentResult(
                assessment_id=assessment_id,
                incident_number=str(row.get("incident_number", "")),
                resolved_by=(
                    str(row.get("Resolved by", ""))
                    if pd.notna(row.get("Resolved by"))
                    else None
                ),
                resolution_notes=(
                    str(row.get("Resolution notes", ""))
                    if pd.notna(row.get("Resolution notes"))
                    else None
                ),
                quality_rating=int(row.get("quality_rating", 0)),
                overall_score=float(row.get("overall_score", 0.0)),
                completeness=float(row.get("completeness", 0.0)),
                length=float(row.get("length", 0.0)),
                sentiment=float(row.get("sentiment", 0.0)),
                keywords=float(row.get("keywords", 0.0)),
                grammar=float(row.get("grammar", 0.0)),
                issues=(
                    str(row.get("issues", ""))
                    if pd.notna(row.get("issues"))
                    else None
                ),
                needs_improvement=bool(row.get("needs_improvement", False)),
                reopen_info=(
                    str(row.get("Re-opening Info", ""))
                    if pd.notna(row.get("Re-opening Info"))
                    else None
                ),
            )
            result_objects.append(result)

        # Bulk insert for performance
        db.bulk_save_objects(result_objects)
        db.commit()

        self.__logger.info(
            f"Stored {len(result_objects)} results for "
            f"assessment #{assessment_id}"
        )

    def __update_assessment_failed(
        self, db: Session, assessment: Assessment, error_message: str
    ) -> None:
        """
        @brief Update assessment record to failed status.
        @param db SQLAlchemy database session.
        @param assessment The Assessment object to update.
        @param error_message The error message to store.
        @return None
        """
        assessment.status = "failed"  # type: ignore[assignment]
        assessment.error_message = error_message  # type: ignore[assignment]
        assessment.completed_at = datetime.utcnow()  # type: ignore[assignment]
        db.commit()

        assessment_id: int = int(assessment.id)  # type: ignore[arg-type]
        self.__logger.error(
            f"Assessment #{assessment_id} failed: {error_message}"
        )

    def __get_rating_distribution(
        self, db: Session, assessment_id: int
    ) -> list:
        """
        @brief Calculate rating distribution for an assessment.
        @param db SQLAlchemy database session.
        @param assessment_id The assessment ID.
        @return List of rating distribution dictionaries.
        """
        from sqlalchemy import func

        labels: dict[int, str] = {
            1: "Very Poor",
            2: "Poor",
            3: "Fair",
            4: "Good",
            5: "Excellent",
        }

        # Query rating counts
        counts = (
            db.query(
                AssessmentResult.quality_rating,
                func.count(AssessmentResult.id).label("count"),
            )
            .filter(AssessmentResult.assessment_id == assessment_id)
            .group_by(AssessmentResult.quality_rating)
            .all()
        )

        # Get total for percentage calculation
        total: int = sum(int(c.count) for c in counts) # type: ignore

        # Build distribution list (ensure all 5 ratings are present)
        count_map: dict[int, int] = {
            int(c.quality_rating): int(c.count) for c in counts # type: ignore
        }

        distribution: list[dict[str, Any]] = []
        for rating in range(1, 6):
            count: int = count_map.get(rating, 0)
            percentage: float = (count / total * 100) if total > 0 else 0.0
            distribution.append({
                "rating": rating,
                "label": labels[rating],
                "count": count,
                "percentage": round(percentage, 1),
            })

        return distribution

    def __get_criteria_averages(
        self, db: Session, assessment_id: int
    ) -> list:
        """
        @brief Calculate average score per criteria for an assessment.
        @param db SQLAlchemy database session.
        @param assessment_id The assessment ID.
        @return List of criteria average dictionaries.
        """
        from sqlalchemy import func

        result = (
            db.query(
                func.avg(AssessmentResult.completeness).label("completeness"),
                func.avg(AssessmentResult.length).label("length"),
                func.avg(AssessmentResult.sentiment).label("sentiment"),
                func.avg(AssessmentResult.keywords).label("keywords"),
                func.avg(AssessmentResult.grammar).label("grammar"),
            )
            .filter(AssessmentResult.assessment_id == assessment_id)
            .first()
        )

        if result is None:
            return []

        criteria_names: dict[str, str] = {
            "completeness": "Completeness",
            "length": "Length",
            "sentiment": "Sentiment",
            "keywords": "Keywords",
            "grammar": "Grammar",
        }

        averages: list[dict[str, Any]] = []
        for key, display_name in criteria_names.items():
            avg_value: float = float(getattr(result, key, 0.0) or 0.0)
            averages.append({
                "criteria": display_name,
                "average_score": round(avg_value, 3),
            })

        return averages