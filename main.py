"""
main.py
=======
Entry point for the Data Quality Assessment Tool (DQT).
Initializes all modules and runs the assessment pipeline
for each enabled team defined in config.json.

Usage:
    python main.py
"""

import os

from src.log_manager import LogManager
from src.config_manager import ConfigManager
from src.file_manager import FileManager
from src.assessor import Assessor
from src.report_generator import ReportGenerator

def main() -> None:
    """
    @brief Main entry point for the DQT application.
    @return None
    @details
    Orchestrates the full application lifecycle:
    1. Initializes all modules in correct order
    2. Processes each enabled team
    3. Prints final summary
    """
    # Hardcoded paths
    config_file_path = r"config\config.json"
    base_folder_path = r"C:\data_quality_tool"

    # =========================================================================
    # Initialize all modules
    # =========================================================================
    LogManager(base_folder_path)
    logger = LogManager.get_logger(os.path.basename(__file__))
    logger.info("Data Quality Assessment Tool — Starting")

    config_manager = ConfigManager(config_file_path)
    file_manager = FileManager(config_manager)
    assessor = Assessor(config_manager)
    report_generator = ReportGenerator(config_manager, file_manager)

    # =========================================================================
    # Get all team IDs
    # =========================================================================
    team_ids, error = config_manager.get_team_ids()
    if team_ids is None:
        logger.error(f"Failed to get team IDs: {error}")
        return

    # =========================================================================
    # Process each enabled team
    # =========================================================================
    results_summary = {}

    for team_id in team_ids:

        # Check if team is enabled
        is_enabled, error = config_manager.is_team_enabled(team_id)
        if not is_enabled:
            logger.info(f"[{team_id}] Skipped — disabled in config")
            results_summary[team_id] = "SKIPPED"
            continue

        try:
            team_cfg, _ = config_manager.get_team_config(team_id)
            team_name = team_cfg["name"] if team_cfg else team_id.upper()
            logger.info(f"Processing team: {team_name} ({team_id})")

            # Step 1: Read input file
            df, error = file_manager.read_input_file(team_id)
            if df is None:
                logger.error(f"[{team_id}] Failed to read input: {error}")
                results_summary[team_id] = "FAILED"
                continue

            # Step 2: Validate required columns
            is_valid, error = file_manager.validate_required_columns(team_id, df)
            if not is_valid:
                logger.error(f"[{team_id}] Column validation failed: {error}")
                results_summary[team_id] = "FAILED"
                continue

            # Step 3: Run assessment
            results_df, error = assessor.assess_dataframe(team_id, df)
            if results_df is None:
                logger.error(f"[{team_id}] Assessment failed: {error}")
                results_summary[team_id] = "FAILED"
                continue

            if results_df.empty:
                logger.warning(f"[{team_id}] No assessable tickets found")
                results_summary[team_id] = "SUCCESS"
                continue

            # Step 4: Write output file
            output_path, error = file_manager.write_output_file(team_id, results_df)
            if output_path is None:
                logger.error(f"[{team_id}] Failed to write output: {error}")
                results_summary[team_id] = "FAILED"
                continue
            logger.info(f"[{team_id}] Results saved to: {output_path}")

            # Step 5: Generate report
            report, error = report_generator.generate_report(results_df)
            if report is None:
                logger.error(f"[{team_id}] Report generation failed: {error}")
                results_summary[team_id] = "FAILED"
                continue

            # Step 6: Create histogram
            fig, error = report_generator.create_histogram(team_id, results_df)
            if fig is None:
                logger.warning(f"[{team_id}] Histogram failed: {error}")
                # Non-fatal — continue

            # Step 7: Print console report
            report_generator.print_console_report(
                team_id, report,
                assessor.get_system_closed_count(),
                assessor.get_total_input_count())

            results_summary[team_id] = "SUCCESS"
            logger.info(f"[{team_id}] Pipeline completed successfully")

        except Exception as e:
            logger.error(f"[{team_id}] Unexpected error: {str(e)}")
            results_summary[team_id] = "ERROR"

    # =========================================================================
    # Final summary
    # =========================================================================
    print(f"\n{'=' * 60}")
    print("FINAL SUMMARY")
    print(f"{'=' * 60}")
    for team_id, status in results_summary.items():
        team_cfg, _ = config_manager.get_team_config(team_id)
        team_name = team_cfg["name"] if team_cfg else team_id.upper()
        print(f"{team_name} ({team_id}): {status}")
    print(f"{'=' * 60}")

    logger.info("Data Quality Assessment Tool — Completed")

if __name__ == "__main__":
    main()