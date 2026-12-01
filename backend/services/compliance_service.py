"""
compliance_service.py
=====================
Service layer for ticket compliance assessment.
Handles the full compliance lifecycle:
    1. Read uploaded ticket data
    2. Filter active tickets (Open, In Progress, On Hold, New)
    3. Parse work notes to extract latest human update timestamp
    4. Score each ticket on 3 checks (Reopen, Work Notes, Aged)
    5. Store results in database
    6. Generate downloadable Excel report

Usage:
    from backend.services.compliance_service import ComplianceService

    service = ComplianceService()
    assessment, error = service.run_compliance(db, team_id, filename)
"""

import os
import re
from datetime import date, datetime, time
from typing import Any, Optional

import pandas as pd
from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill, Alignment, Border, Side
from sqlalchemy.orm import Session

from src.log_manager import LogManager
from src.config_manager import ConfigManager
from src.file_manager import FileManager
from backend.models.database import ComplianceAssessment, ComplianceResult

class ComplianceService:
    """
    @brief Service layer for ticket compliance scoring and reporting.
    @details Bridges FastAPI routes to the compliance engine.
             Handles work notes parsing, binary scoring, DB storage,
             and Excel report generation.
    """

    # Default config path, same style as existing AssessmentService.
    CONFIG_FILE_PATH = r"config\config.json"
    BASE_FOLDER_PATH = r"C:\data_quality_tool"

    def __init__(self) -> None:
        """
        @brief Initialize the compliance service with DQT engine modules.
        @return None
        """
        LogManager(self.BASE_FOLDER_PATH)
        self.__logger = LogManager.get_logger(os.path.basename(__file__))

        self.__config_manager = ConfigManager(self.CONFIG_FILE_PATH)
        self.__file_manager = FileManager(self.__config_manager)

        self.__compliance_config = self.__load_compliance_config()

        self.__logger.info("ComplianceService initialized")

    # =========================================================================
    # CONFIG METHODS
    # =========================================================================

    def __load_compliance_config(self) -> dict:
        """
        @brief Load compliance configuration from config.json.
        @return Dictionary with compliance settings.
        @details Falls back to safe defaults if compliance section is missing.
        """
        try:
            full_config, error_info = self.__config_manager.get_full_config()
            if full_config and "compliance" in full_config:
                return full_config["compliance"]
        except Exception as e:
            self.__logger.warning(
                f"Failed to load compliance config, using defaults: {e}"
            )

    def get_compliance_config(self) -> dict:
        """
        @brief Public getter for compliance configuration.
        @return Dictionary with compliance settings.
        """
        return self.__compliance_config

    def update_compliance_thresholds(
        self,
        work_notes_freshness_days: Optional[int] = None,
        aged_ticket_days: Optional[int] = None,
    ) -> dict:
        """
        @brief Update compliance thresholds in config.json.
        @param work_notes_freshness_days New work notes threshold in working days.
        @param aged_ticket_days New aged ticket threshold in working days.
        @return Updated thresholds dictionary.
        """
        try:
            full_config = self.__config_manager.get_full_config()

            if "compliance" not in full_config:
                full_config["compliance"] = self.__compliance_config

            if work_notes_freshness_days is not None:
                full_config["compliance"]["thresholds"][
                    "work_notes_freshness_days"
                ] = work_notes_freshness_days

            if aged_ticket_days is not None:
                full_config["compliance"]["thresholds"][
                    "aged_ticket_days"
                ] = aged_ticket_days

            self.__config_manager.save_full_config(full_config)

            self.__compliance_config = full_config["compliance"]

            self.__logger.info(
                f"Compliance thresholds updated: "
                f"work_notes={work_notes_freshness_days}, "
                f"aged={aged_ticket_days}"
            )

            return full_config["compliance"]["thresholds"]

        except Exception as e:
            self.__logger.error(f"Failed to update thresholds: {e}")
            raise

    # =========================================================================
    # WORK NOTES PARSING
    # =========================================================================

    def parse_work_notes(self, work_notes_text: Optional[str]) -> dict:
        """
        @brief Parse Work notes column to extract human update timestamps.
        @param work_notes_text Raw work notes string.
        @return Dictionary with parsed work notes metadata:
                - has_notes: bool
                - total_entries: int
                - human_entries: int
                - latest_human_time: datetime or None
                - latest_human_by: str or None
                - all_human_entries: list of (datetime, str) tuples
        @details
        Work notes format usually appears as:
            2026-08-31 02:43:55 PM - System (Work notes)
            Reminder email sent to the caller

            2026-08-12 04:05:44 PM - Durga Botcha (Work notes)
            Reduced the priority

        Logic:
            1. Match all timestamp-author headers.
            2. Filter out entries where author is System.
            3. Parse timestamps.
            4. Sort by timestamp descending.
            5. Return latest human update.
        """
        result = {
            "has_notes": False,
            "total_entries": 0,
            "human_entries": 0,
            "latest_human_time": None,
            "latest_human_by": None,
            "all_human_entries": [],
        }

        if work_notes_text is None or pd.isna(work_notes_text):
            return result

        work_notes_str = str(work_notes_text).strip()
        if not work_notes_str:
            return result

        result["has_notes"] = True

        parsing_config = self.__compliance_config.get("work_notes_parsing", {})
        entry_pattern = parsing_config.get(
            "entry_pattern",
            (
                r"(\d{4}-\d{2}-\d{2}\s+\d{1,2}:\d{2}:\d{2}\s+[AP]M)"
                r"\s*-\s*(.+?)\s*\(Work notes\)"
            ),
        )
        system_user = parsing_config.get("system_user", "System")
        timestamp_format = parsing_config.get(
            "timestamp_format", "%Y-%m-%d %I:%M:%S %p"
        )

        try:
            matches = re.findall(entry_pattern, work_notes_str)
        except re.error as e:
            self.__logger.warning(f"Invalid work notes regex pattern: {e}")
            return result

        result["total_entries"] = len(matches)

        if not matches:
            return result

        human_entries = []

        for timestamp_str, author in matches:
            author_clean = str(author).strip()

            if not author_clean:
                continue

            # Exclude system-generated work notes.
            if author_clean.lower() == str(system_user).lower():
                continue

            try:
                parsed_time = datetime.strptime(
                    timestamp_str.strip(), timestamp_format
                )
                human_entries.append((parsed_time, author_clean))
            except ValueError as e:
                self.__logger.debug(
                    f"Failed to parse work note timestamp "
                    f"'{timestamp_str}': {e}"
                )
                continue

        # Important: do not assume exported order is always newest-first.
        human_entries.sort(key=lambda item: item[0], reverse=True)

        result["human_entries"] = len(human_entries)
        result["all_human_entries"] = human_entries

        if human_entries:
            result["latest_human_time"] = human_entries[0][0]
            result["latest_human_by"] = human_entries[0][1]

        return result

    # =========================================================================
    # SCORING LOGIC
    # =========================================================================

    def score_ticket(
        self,
        row: pd.Series,
        reference_date: datetime,
        work_notes_freshness_days: int,
        aged_ticket_days: int,
    ) -> dict:
        """
        @brief Score a single ticket on 3 compliance checks.
        @param row Pandas Series representing one ticket row.
        @param reference_date Date used to calculate age/freshness.
        @param work_notes_freshness_days Work notes freshness threshold.
        @param aged_ticket_days Aged ticket threshold.
        @return Dictionary with all scoring fields for ComplianceResult.
        @details
        Scoring:
            Check 1 — Reopen:     1 if NOT reopened, 0 if reopened
            Check 2 — Work Notes: 1 if latest human note <= threshold working days
            Check 3 — Aged:       1 if open <= threshold working days

        Date calculation:
            Uses date-only working days, excluding Saturday and Sunday.
            Time is intentionally ignored.
        """
        col_map = self.__compliance_config.get("column_mapping", {})

        incident_number = str(
            row.get(col_map.get("ticket_number", "Number"), "")
        ).strip()

        state = str(row.get(col_map.get("state", "State"), "")).strip()

        priority = self.__safe_str_or_none(
            row.get(col_map.get("priority", "Priority"))
        )
        category = self.__safe_str_or_none(
            row.get(col_map.get("category", "Category"))
        )
        short_desc = self.__safe_str_or_none(
            row.get(col_map.get("short_description", "Short description"))
        )
        assigned_to = self.__safe_str_or_none(
            row.get(col_map.get("assigned_to", "Assigned to "))
        )
        assignment_group = self.__safe_str_or_none(
            row.get(col_map.get("assignment_group", "Assignment group"))
        )

        opened_date = self.__parse_date(
            row.get(col_map.get("opened", "Opened"))
        )
        last_updated_date = self.__parse_date(
            row.get(col_map.get("updated", "Updated"))
        )

        # -----------------------------------------------------------------
        # Check 1: Reopen Check
        # -----------------------------------------------------------------
        reopen_count = self.__safe_int(
            row.get(col_map.get("reopen_count", "Reopen count")), default=0
        )
        reopen_score = 0 if reopen_count > 0 else 1

        last_reopened_at = self.__parse_date(
            row.get(col_map.get("last_reopened_at", "Last reopened at"))
        )
        last_reopened_by = self.__safe_str_or_none(
            row.get(col_map.get("last_reopened_by", "Last reopened by"))
        )

        # -----------------------------------------------------------------
        # Check 2: Work Notes Freshness
        # -----------------------------------------------------------------
        work_notes_raw = row.get(col_map.get("work_notes", "Work notes"))
        parsed_notes = self.parse_work_notes(work_notes_raw)

        work_notes_score = 0
        work_notes_days_since = None
        last_work_note_time = parsed_notes["latest_human_time"]
        last_work_note_by = parsed_notes["latest_human_by"]
        has_work_notes = parsed_notes["has_notes"]
        human_work_notes_count = parsed_notes["human_entries"]

        if last_work_note_time is not None:
            work_notes_days_since = self.__calculate_business_days_date_only(
                start_date=last_work_note_time,
                end_date=reference_date,
            )

            if work_notes_days_since is not None:
                work_notes_score = (
                    1
                    if work_notes_days_since <= work_notes_freshness_days
                    else 0
                )
            else:
                work_notes_score = 0
                work_notes_days_since = None

        # -----------------------------------------------------------------
        # Check 3: Aged Ticket
        # -----------------------------------------------------------------
        days_open = None
        aged_score = 1

        if opened_date is not None:
            days_open = self.__calculate_business_days_date_only(
                start_date=opened_date,
                end_date=reference_date,
            )

            if days_open is not None:
                aged_score = 1 if days_open <= aged_ticket_days else 0
            else:
                aged_score = 1

        # -----------------------------------------------------------------
        # Total Score & Compliance Status
        # -----------------------------------------------------------------
        total_score = reopen_score + work_notes_score + aged_score

        if total_score == 3:
            compliance_status = "compliant"
        elif total_score >= 1:
            compliance_status = "partial"
        else:
            compliance_status = "non_compliant"

        return {
            "incident_number": incident_number,
            "state": state,
            "priority": priority,
            "category": category,
            "short_description": short_desc,
            "assigned_to": assigned_to,
            "assignment_group": assignment_group,
            "opened_date": opened_date,
            "last_updated_date": last_updated_date,
            "reopen_count": reopen_count,
            "reopen_score": reopen_score,
            "last_reopened_at": last_reopened_at,
            "last_reopened_by": last_reopened_by,
            "work_notes_score": work_notes_score,
            "last_work_note_time": last_work_note_time,
            "last_work_note_by": last_work_note_by,
            "work_notes_days_since": work_notes_days_since,
            "has_work_notes": has_work_notes,
            "human_work_notes_count": human_work_notes_count,
            "aged_score": aged_score,
            "days_open": days_open,
            "total_score": total_score,
            "compliance_status": compliance_status,
        }

    # =========================================================================
    # MAIN ASSESSMENT PIPELINE
    # =========================================================================

    def run_compliance(
        self,
        db: Session,
        team_id: str,
        input_filename: Optional[str] = None,
        work_notes_freshness_days: Optional[int] = None,
        aged_ticket_days: Optional[int] = None,
        file_last_modified: Optional[datetime] = None,
        reference_date: Optional[date] = None,
    ) -> tuple:
        """
        @brief Run the full compliance assessment pipeline.
        @param db SQLAlchemy database session.
        @param team_id Team identifier, e.g. "wp".
        @param input_filename Override input filename.
        @param work_notes_freshness_days Override work notes threshold.
        @param aged_ticket_days Override aged ticket threshold.
        @param file_last_modified Uploaded file modified timestamp.
        @param reference_date Optional manual date-only reference date.
        @return Tuple of (ComplianceAssessment object, error message string).
        @details
        Reference date priority:
            1. User-selected reference_date
            2. Uploaded file modified date
            3. Current server datetime fallback
        """
        assessment: Optional[ComplianceAssessment] = None

        try:
            # -----------------------------------------------------------------
            # Resolve team config
            # -----------------------------------------------------------------
            team_cfg, error = self.__config_manager.get_team_config(team_id)
            if team_cfg is None:
                return None, f"Invalid team ID: {team_id}"

            thresholds = self.__compliance_config.get("thresholds", {})
            wn_days = (
                work_notes_freshness_days
                if work_notes_freshness_days is not None
                else thresholds.get("work_notes_freshness_days", 2)
            )
            aged_days = (
                aged_ticket_days
                if aged_ticket_days is not None
                else thresholds.get("aged_ticket_days", 7)
            )

            actual_filename = input_filename or team_cfg["input_file"]

            resolved_reference_date, reference_date_source = (
                self.__resolve_reference_date(
                    manual_reference_date=reference_date,
                    file_last_modified=file_last_modified,
                )
            )

            # -----------------------------------------------------------------
            # Step 1: Create assessment record
            # -----------------------------------------------------------------
            assessment = ComplianceAssessment(
                team_id=team_id,
                team_name=team_cfg["name"],
                input_filename=actual_filename,
                file_last_modified=file_last_modified,
                threshold_work_notes_days=wn_days,
                threshold_aged_days=aged_days,
                status="running",
                created_at=datetime.utcnow(),
            )
            db.add(assessment)
            db.commit()
            db.refresh(assessment)

            assessment_id = int(assessment.id)
            self.__logger.info(
                f"Compliance assessment #{assessment_id} started "
                f"for team: {team_id} | Thresholds: "
                f"work_notes={wn_days} working days, "
                f"aged={aged_days} working days | "
                f"Reference date={resolved_reference_date.date().isoformat()} "
                f"({reference_date_source})"
            )

            # -----------------------------------------------------------------
            # Step 2: Read input file
            # -----------------------------------------------------------------
            original_filename = team_cfg["input_file"]
            if input_filename and input_filename != original_filename:
                self.__config_manager.set_team_input_file(
                    team_id, input_filename
                )

            df, error = self.__file_manager.read_input_file(team_id)

            if input_filename and input_filename != original_filename:
                self.__config_manager.set_team_input_file(
                    team_id, original_filename
                )

            if df is None:
                self.__update_failed(
                    db, assessment, f"Failed to read input: {error}"
                )
                return None, str(error)

            total_input_count = len(df)

            # -----------------------------------------------------------------
            # Step 3: Filter active tickets
            # -----------------------------------------------------------------
            col_map = self.__compliance_config.get("column_mapping", {})
            state_col = col_map.get("state", "State")
            active_states = self.__compliance_config.get(
                "active_states",
                ["In Progress", "On Hold", "New", "Open"],
            )

            if state_col not in df.columns:
                self.__update_failed(
                    db,
                    assessment,
                    f"State column '{state_col}' not found in data. "
                    f"Available columns: {list(df.columns[:20])}",
                )
                return None, f"State column '{state_col}' not found"

            # Strip state values defensively before filtering.
            active_df = df[
                df[state_col].astype(str).str.strip().isin(active_states)
            ].copy()

            active_count = len(active_df)
            excluded_count = total_input_count - active_count

            self.__logger.info(
                f"Total: {total_input_count} | "
                f"Active: {active_count} | "
                f"Excluded: {excluded_count}"
            )

            if active_count == 0:
                assessment.total_input_count = total_input_count
                assessment.active_ticket_count = 0
                assessment.excluded_ticket_count = excluded_count
                assessment.status = "completed"
                assessment.completed_at = datetime.utcnow()
                db.commit()
                db.refresh(assessment)

                self.__logger.info(
                    f"Compliance assessment #{assessment_id} completed "
                    f"— no active tickets found"
                )
                return assessment, None

            # -----------------------------------------------------------------
            # Step 4: Score each active ticket
            # -----------------------------------------------------------------
            scored_results = []

            for idx, row in active_df.iterrows():
                try:
                    ticket_score = self.score_ticket(
                        row=row,
                        reference_date=resolved_reference_date,
                        work_notes_freshness_days=wn_days,
                        aged_ticket_days=aged_days,
                    )
                    scored_results.append(ticket_score)
                except Exception as e:
                    ticket_num = row.get(
                        col_map.get("ticket_number", "Number"), f"row_{idx}"
                    )
                    self.__logger.warning(
                        f"Failed to score ticket {ticket_num}: {e}"
                    )
                    continue

            self.__logger.info(
                f"Scored {len(scored_results)} / {active_count} active tickets"
            )

            # -----------------------------------------------------------------
            # Step 5: Store results in database
            # -----------------------------------------------------------------
            self.__store_compliance_results(db, assessment_id, scored_results)

            # -----------------------------------------------------------------
            # Step 6: Generate Excel report
            # -----------------------------------------------------------------
            output_filepath = self.__generate_excel_report(
                team_id=team_id,
                scored_results=scored_results,
                reference_date=resolved_reference_date,
                reference_date_source=reference_date_source,
                wn_days=wn_days,
                aged_days=aged_days,
            )

            # -----------------------------------------------------------------
            # Step 7: Calculate aggregates and update assessment
            # -----------------------------------------------------------------
            compliant = sum(
                1 for r in scored_results
                if r["compliance_status"] == "compliant"
            )
            partial = sum(
                1 for r in scored_results
                if r["compliance_status"] == "partial"
            )
            non_compliant = sum(
                1 for r in scored_results
                if r["compliance_status"] == "non_compliant"
            )

            reopen_pass = sum(
                1 for r in scored_results if r["reopen_score"] == 1
            )
            reopen_fail = sum(
                1 for r in scored_results if r["reopen_score"] == 0
            )
            wn_pass = sum(
                1 for r in scored_results if r["work_notes_score"] == 1
            )
            wn_fail = sum(
                1 for r in scored_results if r["work_notes_score"] == 0
            )
            aged_pass = sum(
                1 for r in scored_results if r["aged_score"] == 1
            )
            aged_fail = sum(
                1 for r in scored_results if r["aged_score"] == 0
            )

            total_scores = [r["total_score"] for r in scored_results]
            mean_score = (
                round(sum(total_scores) / len(total_scores), 2)
                if total_scores
                else None
            )

            assessment.total_input_count = total_input_count
            assessment.active_ticket_count = active_count
            assessment.excluded_ticket_count = excluded_count
            assessment.compliant_count = compliant
            assessment.partial_compliant_count = partial
            assessment.non_compliant_count = non_compliant
            assessment.mean_compliance_score = mean_score
            assessment.reopen_pass_count = reopen_pass
            assessment.reopen_fail_count = reopen_fail
            assessment.work_notes_pass_count = wn_pass
            assessment.work_notes_fail_count = wn_fail
            assessment.aged_pass_count = aged_pass
            assessment.aged_fail_count = aged_fail
            assessment.output_filepath = output_filepath
            assessment.status = "completed"
            assessment.completed_at = datetime.utcnow()

            db.commit()
            db.refresh(assessment)

            self.__logger.info(
                f"Compliance assessment #{assessment_id} completed | "
                f"Active: {active_count} | "
                f"Compliant: {compliant} | Partial: {partial} | "
                f"Non-compliant: {non_compliant} | "
                f"Mean score: {mean_score}"
            )

            return assessment, None

        except Exception as e:
            self.__logger.error(
                f"Compliance assessment failed with exception: {e}"
            )
            if assessment:
                self.__update_failed(db, assessment, str(e))
            return None, str(e)

    # =========================================================================
    # QUERY METHODS
    # =========================================================================

    def get_compliance_assessment(
        self, db: Session, assessment_id: int
    ) -> Optional[ComplianceAssessment]:
        """
        @brief Retrieve a single compliance assessment by ID.
        """
        return (
            db.query(ComplianceAssessment)
            .filter(ComplianceAssessment.id == assessment_id)
            .first()
        )

    def get_latest_compliance_assessment(
        self, db: Session, team_id: Optional[str] = None
    ) -> Optional[ComplianceAssessment]:
        """
        @brief Get most recent completed compliance assessment.
        """
        query = db.query(ComplianceAssessment).filter(
            ComplianceAssessment.status == "completed"
        )
        if team_id:
            query = query.filter(ComplianceAssessment.team_id == team_id)

        return query.order_by(
            ComplianceAssessment.created_at.desc()
        ).first()

    def get_compliance_results(
        self,
        db: Session,
        assessment_id: int,
        page: int = 1,
        page_size: int = 50,
        state_filter: Optional[str] = None,
        compliance_filter: Optional[str] = None,
        search: Optional[str] = None,
    ) -> tuple:
        """
        @brief Retrieve paginated compliance results for an assessment.
        """
        query = db.query(ComplianceResult).filter(
            ComplianceResult.compliance_assessment_id == assessment_id
        )

        if state_filter:
            query = query.filter(ComplianceResult.state == state_filter)

        if compliance_filter:
            query = query.filter(
                ComplianceResult.compliance_status == compliance_filter
            )

        if search:
            search_pattern = f"%{search}%"
            query = query.filter(
                (ComplianceResult.incident_number.ilike(search_pattern))
                | (ComplianceResult.assigned_to.ilike(search_pattern))
                | (ComplianceResult.assignment_group.ilike(search_pattern))
            )

        total_count = query.count()
        total_pages = max(1, (total_count + page_size - 1) // page_size)

        offset = (page - 1) * page_size
        results = query.offset(offset).limit(page_size).all()

        return results, total_count, total_pages

    def get_aged_tickets(
        self,
        db: Session,
        assessment_id: int,
        date_from: Optional[datetime] = None,
        date_to: Optional[datetime] = None,
    ) -> list:
        """
        @brief Get aged tickets from a compliance assessment.
        """
        query = db.query(ComplianceResult).filter(
            ComplianceResult.compliance_assessment_id == assessment_id,
            ComplianceResult.aged_score == 0,
        )

        if date_from:
            query = query.filter(ComplianceResult.opened_date >= date_from)

        if date_to:
            query = query.filter(ComplianceResult.opened_date <= date_to)

        return query.order_by(ComplianceResult.days_open.desc()).all()

    def get_work_notes_issues(
        self, db: Session, assessment_id: int
    ) -> list:
        """
        @brief Get tickets with work notes issues from a compliance assessment.
        """
        return (
            db.query(ComplianceResult)
            .filter(
                ComplianceResult.compliance_assessment_id == assessment_id,
                ComplianceResult.work_notes_score == 0,
            )
            .order_by(ComplianceResult.work_notes_days_since.desc().nullslast())
            .all()
        )

    def get_compliance_history(
        self,
        db: Session,
        team_id: Optional[str] = None,
        limit: int = 20,
    ) -> list:
        """
        @brief Get compliance assessment history.
        """
        query = db.query(ComplianceAssessment).filter(
            ComplianceAssessment.status == "completed"
        )
        if team_id:
            query = query.filter(ComplianceAssessment.team_id == team_id)

        return query.order_by(
            ComplianceAssessment.created_at.desc()
        ).limit(limit).all()

    def get_output_filepath(
        self, db: Session, assessment_id: int
    ) -> Optional[str]:
        """
        @brief Get generated Excel file path for download.
        """
        assessment = self.get_compliance_assessment(db, assessment_id)
        if assessment is None:
            return None

        filepath = assessment.output_filepath
        if filepath and os.path.exists(str(filepath)):
            return str(filepath)

        return None

    def generate_aged_tickets_report(
        self,
        db: Session,
        assessment_id: int,
        date_from: Optional[datetime] = None,
        date_to: Optional[datetime] = None,
    ) -> Optional[str]:
        """
        @brief Generate a separate Excel report for aged tickets.
        @param db SQLAlchemy database session.
        @param assessment_id Compliance assessment ID.
        @param date_from Optional opened-date filter start.
        @param date_to Optional opened-date filter end.
        @return File path to generated Excel file, or None if assessment not found.
        @details
        The report respects the same date filters used by the Aged Tickets tab.
        """
        assessment = self.get_compliance_assessment(db, assessment_id)
        if assessment is None:
            return None

        aged_results = self.get_aged_tickets(
            db=db,
            assessment_id=assessment_id,
            date_from=date_from,
            date_to=date_to,
        )

        rows: list[dict] = []

        for item in aged_results:
            rows.append({
                "Incident #": str(item.incident_number),
                "State": str(item.state),
                "Priority": item.priority or "",
                "Assigned To": item.assigned_to or "",
                "Assignment Group": item.assignment_group or "",
                "Opened Date": self.__format_excel_date(item.opened_date),
                "Days Open": (
                    int(round(float(item.days_open)))
                    if item.days_open is not None
                    else ""
                ),
                "Score": f"{int(item.total_score)}/3",
                "Status": self.__format_compliance_status(
                    item.compliance_status
                ),
            })

        metadata = [
            ("Report Type", "Aged Tickets"),
            ("Assessment ID", int(assessment.id)),
            ("Team", str(assessment.team_name)),
            ("Team ID", str(assessment.team_id)),
            ("Input File", str(assessment.input_filename)),
            ("Assessment Created At", self.__format_excel_datetime(
                assessment.created_at
            )),
            ("Assessment Completed At", self.__format_excel_datetime(
                assessment.completed_at
            )),
            ("Aged Ticket Threshold", f"{int(assessment.threshold_aged_days)} working days"),
            ("Date Filter From", self.__format_excel_date(date_from) if date_from else "Not applied"),
            ("Date Filter To", self.__format_excel_date(date_to) if date_to else "Not applied"),
            ("Total Aged Tickets Exported", len(rows)),
            ("Generated At", datetime.utcnow().strftime("%Y-%m-%d %H:%M:%S UTC")),
        ]

        return self.__generate_filtered_compliance_excel(
            assessment=assessment,
            report_key="aged_tickets",
            report_title="Aged Tickets Report",
            sheet_title="Aged Tickets",
            rows=rows,
            metadata=metadata,
        )

    def generate_work_notes_issues_report(
        self,
        db: Session,
        assessment_id: int,
    ) -> Optional[str]:
        """
        @brief Generate a separate Excel report for work notes issues.
        @param db SQLAlchemy database session.
        @param assessment_id Compliance assessment ID.
        @return File path to generated Excel file, or None if assessment not found.
        @details
        Exports tickets where work notes are stale or missing.
        """
        assessment = self.get_compliance_assessment(db, assessment_id)
        if assessment is None:
            return None

        work_notes_results = self.get_work_notes_issues(
            db=db,
            assessment_id=assessment_id,
        )

        rows: list[dict] = []

        for item in work_notes_results:
            rows.append({
                "Incident #": str(item.incident_number),
                "State": str(item.state),
                "Assigned To": item.assigned_to or "",
                "Assignment Group": item.assignment_group or "",
                "Opened Date": self.__format_excel_date(item.opened_date),
                "Last Work Note": (
                    self.__format_excel_date(item.last_work_note_time)
                    if item.last_work_note_time
                    else "No Human Notes"
                ),
                "Last Updated By": item.last_work_note_by or "",
                "Days Since": (
                    int(round(float(item.work_notes_days_since)))
                    if item.work_notes_days_since is not None
                    else ""
                ),
                "Human Notes": int(item.human_work_notes_count or 0),
                "Status": self.__format_compliance_status(
                    item.compliance_status
                ),
            })

        metadata = [
            ("Report Type", "Work Notes Issues"),
            ("Assessment ID", int(assessment.id)),
            ("Team", str(assessment.team_name)),
            ("Team ID", str(assessment.team_id)),
            ("Input File", str(assessment.input_filename)),
            ("Assessment Created At", self.__format_excel_datetime(
                assessment.created_at
            )),
            ("Assessment Completed At", self.__format_excel_datetime(
                assessment.completed_at
            )),
            ("Work Notes Threshold", f"{int(assessment.threshold_work_notes_days)} working days"),
            ("Total Work Notes Issues Exported", len(rows)),
            ("Generated At", datetime.utcnow().strftime("%Y-%m-%d %H:%M:%S UTC")),
        ]

        return self.__generate_filtered_compliance_excel(
            assessment=assessment,
            report_key="work_notes_issues",
            report_title="Work Notes Issues Report",
            sheet_title="Work Notes Issues",
            rows=rows,
            metadata=metadata,
        )

    def __generate_filtered_compliance_excel(
        self,
        assessment: ComplianceAssessment,
        report_key: str,
        report_title: str,
        sheet_title: str,
        rows: list[dict],
        metadata: list[tuple],
    ) -> Optional[str]:
        """
        @brief Generate a styled Excel file for filtered compliance reports.
        @param assessment ComplianceAssessment object.
        @param report_key Filename-safe report identifier.
        @param report_title Human readable report title.
        @param sheet_title Excel sheet name.
        @param rows Report rows.
        @param metadata Metadata rows for the Assessment Info sheet.
        @return Generated Excel filepath, or None on failure.
        """
        try:
            export_config = self.__compliance_config.get("export", {})
            output_dir_rel = export_config.get(
                "output_dir", "data\\output\\compliance_reports"
            )

            base_path, _ = self.__config_manager.get_base_folder_path()
            if base_path is None:
                base_path = self.BASE_FOLDER_PATH

            output_dir = os.path.join(str(base_path), output_dir_rel)
            os.makedirs(output_dir, exist_ok=True)

            team_id = self.__safe_filename_token(str(assessment.team_id))
            timestamp_str = datetime.utcnow().strftime("%Y%m%d_%H%M%S")
            filename = f"{report_key}_report_{team_id}_{timestamp_str}.xlsx"
            filepath = os.path.join(output_dir, filename)

            export_df = pd.DataFrame(rows)

            wb = Workbook()
            ws = wb.active
            ws.title = sheet_title[:31]

            # -----------------------------------------------------------------
            # Styles
            # -----------------------------------------------------------------
            header_font = Font(
                name="Calibri",
                size=11,
                bold=True,
                color="FFFFFF",
            )
            title_font = Font(
                name="Calibri",
                size=14,
                bold=True,
                color="006B6B",
            )
            subtitle_font = Font(
                name="Calibri",
                size=10,
                italic=True,
                color="64748B",
            )
            header_fill = PatternFill(
                start_color="008C8C",
                end_color="008C8C",
                fill_type="solid",
            )
            thin_border = Border(
                left=Side(style="thin", color="E2E8F0"),
                right=Side(style="thin", color="E2E8F0"),
                top=Side(style="thin", color="E2E8F0"),
                bottom=Side(style="thin", color="E2E8F0"),
            )

            status_compliant_fill = PatternFill(
                start_color="E8F5E9",
                end_color="E8F5E9",
                fill_type="solid",
            )
            status_partial_fill = PatternFill(
                start_color="FFF3E0",
                end_color="FFF3E0",
                fill_type="solid",
            )
            status_non_compliant_fill = PatternFill(
                start_color="FDECEC",
                end_color="FDECEC",
                fill_type="solid",
            )

            # -----------------------------------------------------------------
            # Title rows
            # -----------------------------------------------------------------
            total_columns = max(len(export_df.columns), 1)

            ws.cell(row=1, column=1, value=report_title)
            ws.cell(row=1, column=1).font = title_font

            ws.cell(
                row=2,
                column=1,
                value=(
                    f"Team: {assessment.team_name} | "
                    f"Assessment #{assessment.id} | "
                    f"Generated: {datetime.utcnow().strftime('%Y-%m-%d %H:%M:%S UTC')}"
                ),
            )
            ws.cell(row=2, column=1).font = subtitle_font

            if total_columns > 1:
                ws.merge_cells(
                    start_row=1,
                    start_column=1,
                    end_row=1,
                    end_column=total_columns,
                )
                ws.merge_cells(
                    start_row=2,
                    start_column=1,
                    end_row=2,
                    end_column=total_columns,
                )

            # -----------------------------------------------------------------
            # Header row and data rows
            # -----------------------------------------------------------------
            header_row = 4

            if export_df.empty:
                # Keep expected empty report readable.
                ws.cell(row=header_row, column=1, value="Message")
                ws.cell(row=header_row, column=1).font = header_font
                ws.cell(row=header_row, column=1).fill = header_fill
                ws.cell(row=header_row, column=1).border = thin_border
                ws.cell(
                    row=header_row + 1,
                    column=1,
                    value="No records found for this report.",
                )
                ws.cell(row=header_row + 1, column=1).border = thin_border
            else:
                for col_idx, col_name in enumerate(export_df.columns, 1):
                    cell = ws.cell(
                        row=header_row,
                        column=col_idx,
                        value=col_name,
                    )
                    cell.font = header_font
                    cell.fill = header_fill
                    cell.alignment = Alignment(
                        horizontal="center",
                        vertical="center",
                        wrap_text=True,
                    )
                    cell.border = thin_border

                for row_idx, row_data in enumerate(
                    export_df.itertuples(index=False),
                    header_row + 1,
                ):
                    for col_idx, value in enumerate(row_data, 1):
                        cell = ws.cell(
                            row=row_idx,
                            column=col_idx,
                            value=value,
                        )
                        cell.border = thin_border
                        cell.alignment = Alignment(
                            vertical="center",
                            wrap_text=True,
                        )

                        col_name = str(export_df.columns[col_idx - 1])

                        if col_name in {"Days Open", "Days Since", "Human Notes"}:
                            cell.alignment = Alignment(
                                horizontal="center",
                                vertical="center",
                            )

                        if col_name == "Score":
                            cell.alignment = Alignment(
                                horizontal="center",
                                vertical="center",
                            )

                        if col_name == "Status":
                            status_value = str(value).lower()
                            cell.alignment = Alignment(
                                horizontal="center",
                                vertical="center",
                            )

                            if status_value == "compliant":
                                cell.fill = status_compliant_fill
                            elif "partial" in status_value:
                                cell.fill = status_partial_fill
                            elif "non" in status_value:
                                cell.fill = status_non_compliant_fill

            ws.freeze_panes = f"A{header_row + 1}"
            ws.auto_filter.ref = ws.dimensions
            self.__autosize_worksheet_columns(ws)

            # -----------------------------------------------------------------
            # Metadata sheet
            # -----------------------------------------------------------------
            ws_meta = wb.create_sheet("Assessment Info")

            meta_header_font = Font(
                name="Calibri",
                size=11,
                bold=True,
                color="006B6B",
            )

            for row_idx, (key, value) in enumerate(metadata, 1):
                key_cell = ws_meta.cell(row=row_idx, column=1, value=key)
                val_cell = ws_meta.cell(row=row_idx, column=2, value=value)

                key_cell.font = meta_header_font
                key_cell.border = thin_border
                val_cell.border = thin_border

            ws_meta.column_dimensions["A"].width = 34
            ws_meta.column_dimensions["B"].width = 45

            wb.save(filepath)

            self.__logger.info(
                f"{report_title} generated successfully: {filepath}"
            )

            return filepath

        except Exception as e:
            self.__logger.error(
                f"Failed to generate {report_title}: {e}"
            )
            return None

    def __format_excel_date(self, value: Any) -> str:
        """
        @brief Format date/datetime value for Excel report cells.
        @param value datetime/date/string/None.
        @return YYYY-MM-DD string or empty string.
        """
        if value is None:
            return ""

        try:
            parsed = self.__parse_date(value)
            if parsed is None:
                return ""
            return parsed.strftime("%Y-%m-%d")
        except Exception:
            value_str = str(value).strip()
            return value_str[:10] if value_str else ""

    def __format_excel_datetime(self, value: Any) -> str:
        """
        @brief Format datetime value for Excel metadata.
        @param value datetime/date/string/None.
        @return YYYY-MM-DD HH:MM:SS string or empty string.
        """
        if value is None:
            return ""

        try:
            parsed = self.__parse_date(value)
            if parsed is None:
                return ""
            return parsed.strftime("%Y-%m-%d %H:%M:%S")
        except Exception:
            return str(value).strip()

    def __format_compliance_status(self, value: Any) -> str:
        """
        @brief Convert compliance status enum/string to user-friendly display.
        @param value Raw compliance status.
        @return Human readable status.
        """
        if value is None:
            return ""

        value_str = str(value).strip()

        if not value_str:
            return ""

        return value_str.replace("_", " ").title()

    def __safe_filename_token(self, value: str) -> str:
        """
        @brief Make a string safe for filenames.
        @param value Raw string.
        @return Filename-safe token.
        """
        value = value.strip().lower()
        value = re.sub(r"[^a-z0-9_-]+", "_", value)
        value = re.sub(r"_+", "_", value)
        return value.strip("_") or "team"

    def __autosize_worksheet_columns(self, worksheet) -> None:
        """
        @brief Auto-size worksheet columns based on visible content.
        @param worksheet openpyxl worksheet.
        @return None.
        @details
        This implementation is safe for worksheets with merged title cells.
        Merged cells can appear in the first rows and may not expose the same
        attributes as normal cells, so column letters are calculated using the
        column index instead of reading from the first cell.
        """
        try:
            from openpyxl.utils import get_column_letter

            for col_idx in range(1, worksheet.max_column + 1):
                max_length = 0
                column_letter = get_column_letter(col_idx)

                for row_idx in range(1, worksheet.max_row + 1):
                    cell = worksheet.cell(row=row_idx, column=col_idx)

                    try:
                        if cell.value is not None:
                            max_length = max(max_length, len(str(cell.value)))
                    except Exception:
                        continue

                adjusted_width = min(max(max_length + 3, 12), 45)
                worksheet.column_dimensions[column_letter].width = adjusted_width

        except Exception as e:
            # Auto-sizing should never break report generation.
            self.__logger.warning(
                f"Worksheet auto-size skipped due to error: {e}"
            )

    def delete_compliance_assessment(
        self, db: Session, assessment_id: int
    ) -> bool:
        """
        @brief Delete compliance assessment and associated output file.
        """
        assessment = self.get_compliance_assessment(db, assessment_id)
        if assessment is None:
            return False

        if assessment.output_filepath and os.path.exists(
            str(assessment.output_filepath)
        ):
            try:
                os.remove(str(assessment.output_filepath))
            except OSError as e:
                self.__logger.warning(
                    f"Failed to delete output file: {e}"
                )

        db.delete(assessment)
        db.commit()

        self.__logger.info(
            f"Compliance assessment #{assessment_id} deleted"
        )
        return True

    # =========================================================================
    # PRIVATE HELPERS
    # =========================================================================

    def __resolve_reference_date(
        self,
        manual_reference_date: Optional[date],
        file_last_modified: Optional[datetime],
    ) -> tuple[datetime, str]:
        """
        @brief Resolve the reference date used for compliance calculations.
        @param manual_reference_date Optional user-selected date-only value.
        @param file_last_modified Optional uploaded file modified datetime.
        @return Tuple of resolved datetime and human-readable source.
        @details
        Priority:
            1. Manual selected reference date
            2. Uploaded file modified date
            3. Current server datetime fallback

        Time is normalized to 00:00:00 because compliance calculations are
        date-only.
        """
        if manual_reference_date is not None:
            if isinstance(manual_reference_date, datetime):
                resolved = datetime.combine(
                    manual_reference_date.date(), time.min
                )
            else:
                resolved = datetime.combine(manual_reference_date, time.min)

            return resolved, "User selected reference date"

        if file_last_modified is not None:
            parsed_file_date = self.__parse_date(file_last_modified)
            if parsed_file_date is not None:
                resolved = datetime.combine(parsed_file_date.date(), time.min)
                return resolved, "Uploaded file modified date"

        fallback = datetime.combine(datetime.utcnow().date(), time.min)
        return fallback, "Current server date fallback"

    def __calculate_business_days_date_only(
        self,
        start_date: datetime,
        end_date: datetime,
    ) -> Optional[int]:
        """
        @brief Calculate whole working days between two dates.
        @param start_date Start date/datetime.
        @param end_date End date/datetime.
        @return Integer business days, or None if inputs invalid.
        @details
        - Ignores time completely.
        - Excludes Saturday and Sunday.
        - Uses start date inclusive and end date exclusive.
        - Same date returns 0.

        Examples:
            2026-09-25 to 2026-09-25 = 0
            2026-09-24 to 2026-09-25 = 1
            2026-09-23 to 2026-09-25 = 2
            2026-09-22 to 2026-09-25 = 3
        """
        if start_date is None or end_date is None:
            return None

        try:
            start_parsed = self.__parse_date(start_date)
            end_parsed = self.__parse_date(end_date)

            if start_parsed is None or end_parsed is None:
                return None

            start_day = start_parsed.date()
            end_day = end_parsed.date()

            # If dates are inverted due to data quality issues, do not return
            # negative values. Treat as 0 days old.
            if start_day >= end_day:
                return 0

            business_days = 0
            current_day = start_day

            while current_day < end_day:
                # Monday=0, Tuesday=1, ..., Saturday=5, Sunday=6
                if current_day.weekday() < 5:
                    business_days += 1

                current_day = current_day.fromordinal(
                    current_day.toordinal() + 1
                )

            return business_days

        except Exception as e:
            self.__logger.warning(
                f"Date-only business day calculation failed: {e}"
            )
            return None

    def __parse_date(self, value: Any) -> Optional[datetime]:
        """
        @brief Safely parse a date value from DataFrame/API input.
        @param value Raw value, could be datetime, date, string, NaT, or None.
        @return datetime object or None.
        """
        if value is None:
            return None

        try:
            if pd.isna(value):
                return None
        except (TypeError, ValueError):
            # Some object types cannot be checked by pd.isna safely.
            pass

        if isinstance(value, datetime):
            return value

        if isinstance(value, date):
            return datetime.combine(value, time.min)

        if isinstance(value, pd.Timestamp):
            return value.to_pydatetime()

        try:
            parsed = pd.to_datetime(value, errors="coerce")
            if pd.isna(parsed):
                return None
            return parsed.to_pydatetime()
        except (ValueError, TypeError, AttributeError):
            return None

    def __safe_str_or_none(self, value: Any) -> Optional[str]:
        """
        @brief Convert value to stripped string or None.
        """
        if value is None:
            return None

        try:
            if pd.isna(value):
                return None
        except (TypeError, ValueError):
            pass

        value_str = str(value).strip()
        return value_str if value_str else None

    def __safe_int(self, value: Any, default: int = 0) -> int:
        """
        @brief Convert a value to int safely.
        @param value Raw value.
        @param default Default integer if conversion fails.
        @return Integer value.
        """
        if value is None:
            return default

        try:
            if pd.isna(value):
                return default
        except (TypeError, ValueError):
            pass

        try:
            return int(float(str(value).strip()))
        except (ValueError, TypeError):
            return default

    def __store_compliance_results(
        self,
        db: Session,
        assessment_id: int,
        scored_results: list[dict],
    ) -> None:
        """
        @brief Bulk insert compliance results into database.
        """
        result_objects = []

        for result in scored_results:
            obj = ComplianceResult(
                compliance_assessment_id=assessment_id,
                incident_number=result["incident_number"],
                state=result["state"],
                priority=result.get("priority"),
                category=result.get("category"),
                short_description=result.get("short_description"),
                assigned_to=result.get("assigned_to"),
                assignment_group=result.get("assignment_group"),
                opened_date=result.get("opened_date"),
                last_updated_date=result.get("last_updated_date"),
                reopen_count=result["reopen_count"],
                reopen_score=result["reopen_score"],
                last_reopened_at=result.get("last_reopened_at"),
                last_reopened_by=result.get("last_reopened_by"),
                work_notes_score=result["work_notes_score"],
                last_work_note_time=result.get("last_work_note_time"),
                last_work_note_by=result.get("last_work_note_by"),
                work_notes_days_since=result.get("work_notes_days_since"),
                has_work_notes=result["has_work_notes"],
                human_work_notes_count=result["human_work_notes_count"],
                aged_score=result["aged_score"],
                days_open=result.get("days_open"),
                total_score=result["total_score"],
                compliance_status=result["compliance_status"],
            )
            result_objects.append(obj)

        db.bulk_save_objects(result_objects)
        db.commit()

        self.__logger.info(
            f"Stored {len(result_objects)} compliance results "
            f"for assessment #{assessment_id}"
        )

    def __generate_excel_report(
        self,
        team_id: str,
        scored_results: list[dict],
        reference_date: datetime,
        reference_date_source: str,
        wn_days: int,
        aged_days: int,
    ) -> Optional[str]:
        """
        @brief Generate downloadable Excel report with compliance results.
        @param team_id Team identifier.
        @param scored_results List of scored ticket dictionaries.
        @param reference_date Reference date used for scoring.
        @param reference_date_source Source of reference date.
        @param wn_days Work notes threshold used.
        @param aged_days Aged ticket threshold used.
        @return File path to generated Excel file, or None on failure.
        """
        try:
            export_config = self.__compliance_config.get("export", {})
            output_dir_rel = export_config.get(
                "output_dir", "data\\output\\compliance_reports"
            )
            filename_prefix = export_config.get(
                "filename_prefix", "compliance_report"
            )

            base_path, _ = self.__config_manager.get_base_folder_path()
            if base_path is None:
                base_path = self.BASE_FOLDER_PATH

            output_dir = os.path.join(str(base_path), output_dir_rel)
            os.makedirs(output_dir, exist_ok=True)

            timestamp_str = datetime.utcnow().strftime("%Y%m%d_%H%M%S")
            filename = f"{filename_prefix}_{team_id}_{timestamp_str}.xlsx"
            filepath = os.path.join(output_dir, filename)

            export_data = []
            for r in scored_results:
                export_data.append({
                    "Incident No": r["incident_number"],
                    "Created/Opened Date": (
                        r["opened_date"].strftime("%Y-%m-%d")
                        if r.get("opened_date")
                        else ""
                    ),
                    "State": r["state"],
                    "Assigned To": r.get("assigned_to") or "",
                    "Assignment Group": r.get("assignment_group") or "",
                    "Priority": r.get("priority") or "",
                    "Days Open": (
                        int(r["days_open"])
                        if r.get("days_open") is not None
                        else ""
                    ),
                    "Last Updated Work Note Time": (
                        r["last_work_note_time"].strftime("%Y-%m-%d")
                        if r.get("last_work_note_time")
                        else "No Human Notes"
                    ),
                    "Last Work Note By": r.get("last_work_note_by") or "",
                    "Days Since Work Note": (
                        int(r["work_notes_days_since"])
                        if r.get("work_notes_days_since") is not None
                        else ""
                    ),
                    "Reopen Count": r["reopen_count"],
                    "Reopen Score": r["reopen_score"],
                    "Work Notes Score": r["work_notes_score"],
                    "Aged Score": r["aged_score"],
                    "Total Score": f"{r['total_score']}/3",
                    "Compliance Status": r["compliance_status"].replace(
                        "_", " "
                    ).title(),
                })

            export_df = pd.DataFrame(export_data)

            wb = Workbook()
            ws = wb.active
            ws.title = "Compliance Results"

            header_font = Font(
                name="Calibri", size=11, bold=True, color="FFFFFF"
            )
            header_fill = PatternFill(
                start_color="009999", end_color="009999", fill_type="solid"
            )
            header_alignment = Alignment(
                horizontal="center", vertical="center", wrap_text=True
            )
            thin_border = Border(
                left=Side(style="thin"),
                right=Side(style="thin"),
                top=Side(style="thin"),
                bottom=Side(style="thin"),
            )

            compliant_fill = PatternFill(
                start_color="C6EFCE", end_color="C6EFCE", fill_type="solid"
            )
            partial_fill = PatternFill(
                start_color="FFEB9C", end_color="FFEB9C", fill_type="solid"
            )
            non_compliant_fill = PatternFill(
                start_color="FFC7CE", end_color="FFC7CE", fill_type="solid"
            )

            score_pass_fill = PatternFill(
                start_color="C6EFCE", end_color="C6EFCE", fill_type="solid"
            )
            score_fail_fill = PatternFill(
                start_color="FFC7CE", end_color="FFC7CE", fill_type="solid"
            )

            for col_idx, col_name in enumerate(export_df.columns, 1):
                cell = ws.cell(row=1, column=col_idx, value=col_name)
                cell.font = header_font
                cell.fill = header_fill
                cell.alignment = header_alignment
                cell.border = thin_border

            for row_idx, row_data in enumerate(
                export_df.itertuples(index=False), 2
            ):
                for col_idx, value in enumerate(row_data, 1):
                    cell = ws.cell(row=row_idx, column=col_idx, value=value)
                    cell.border = thin_border
                    cell.alignment = Alignment(vertical="center")

                    col_name = export_df.columns[col_idx - 1]

                    if col_name in (
                        "Reopen Score",
                        "Work Notes Score",
                        "Aged Score",
                    ):
                        cell.alignment = Alignment(
                            horizontal="center", vertical="center"
                        )
                        if value == 1:
                            cell.fill = score_pass_fill
                        elif value == 0:
                            cell.fill = score_fail_fill

                    if col_name == "Compliance Status":
                        cell.alignment = Alignment(
                            horizontal="center", vertical="center"
                        )
                        status_lower = str(value).lower()
                        if status_lower == "compliant":
                            cell.fill = compliant_fill
                        elif "partial" in status_lower:
                            cell.fill = partial_fill
                        elif "non" in status_lower:
                            cell.fill = non_compliant_fill

            for col_idx, col_name in enumerate(export_df.columns, 1):
                max_length = len(str(col_name))
                for row_idx in range(2, min(len(export_df) + 2, 102)):
                    cell_value = ws.cell(row=row_idx, column=col_idx).value
                    if cell_value:
                        max_length = max(max_length, len(str(cell_value)))

                adjusted_width = min(max_length + 4, 40)
                ws.column_dimensions[
                    ws.cell(row=1, column=col_idx).column_letter
                ].width = adjusted_width

            ws.auto_filter.ref = ws.dimensions
            ws.freeze_panes = "A2"

            # -----------------------------------------------------------------
            # Metadata sheet
            # -----------------------------------------------------------------
            ws_meta = wb.create_sheet("Assessment Info")
            meta_data = [
                ("Assessment Generated At", datetime.utcnow().strftime("%Y-%m-%d %H:%M:%S")),
                ("Reference Date Used", reference_date.strftime("%Y-%m-%d")),
                ("Reference Date Source", reference_date_source),
                ("Team", team_id),
                ("Total Active Tickets Scored", len(scored_results)),
                ("Work Notes Threshold", f"{wn_days} working days"),
                ("Aged Ticket Threshold", f"{aged_days} working days"),
                ("Compliant (3/3)", sum(
                    1 for r in scored_results
                    if r["compliance_status"] == "compliant"
                )),
                ("Partial (1-2/3)", sum(
                    1 for r in scored_results
                    if r["compliance_status"] == "partial"
                )),
                ("Non-Compliant (0/3)", sum(
                    1 for r in scored_results
                    if r["compliance_status"] == "non_compliant"
                )),
            ]

            meta_header_font = Font(name="Calibri", size=11, bold=True)
            for row_idx, (key, val) in enumerate(meta_data, 1):
                ws_meta.cell(row=row_idx, column=1, value=key).font = (
                    meta_header_font
                )
                ws_meta.cell(row=row_idx, column=2, value=val)

            ws_meta.column_dimensions["A"].width = 32
            ws_meta.column_dimensions["B"].width = 35

            wb.save(filepath)

            self.__logger.info(f"Compliance Excel report saved: {filepath}")
            return filepath

        except Exception as e:
            self.__logger.error(
                f"Failed to generate compliance Excel report: {e}"
            )
            return None

    def __update_failed(
        self,
        db: Session,
        assessment: ComplianceAssessment,
        error_message: str,
    ) -> None:
        """
        @brief Update compliance assessment record to failed status.
        """
        assessment.status = "failed"
        assessment.error_message = error_message
        assessment.completed_at = datetime.utcnow()
        db.commit()

        self.__logger.error(
            f"Compliance assessment #{assessment.id} failed: {error_message}"
        )