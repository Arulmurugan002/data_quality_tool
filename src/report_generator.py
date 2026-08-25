"""
report_generator.py
===================
Generates quality assessment reports, histograms, and recommendations.
Receives results DataFrame from Assessor — no direct scoring logic.
Fully independent — uses ConfigManager for paths, FileManager for saving.

Usage:
    from src.report_generator import ReportGenerator

    rg = ReportGenerator(config_manager, file_manager)
    report, error = rg.generate_report(results_df)
    fig, error = rg.create_histogram("wp", results_df)
    rg.print_console_report("wp", report, system_closed_count, total_input_count)
"""
import matplotlib
matplotlib.use('Agg')

import os
from collections import Counter
from typing import Dict, List, Any

import pandas as pd
import matplotlib.pyplot as plt

from src.error_manager import ErrorManager
from src.log_manager import LogManager
from src.constants import (
    RATING_LABELS,
    RATING_COLORS,
    NEEDS_IMPROVEMENT_THRESHOLD,
)

class ReportGenerator:
    """
    @brief Generates quality reports, histograms, and actionable recommendations.
    @details Receives assessed results DataFrame and produces:
             - Comprehensive quality report dictionary
             - Quality score distribution histogram (matplotlib)
             - Console-formatted report output
             - Actionable recommendations based on metrics
             No scoring logic — only reporting and visualization.
    """

    def __init__(self, config_manager, file_manager) -> None:
        """
        @brief Initialize the ReportGenerator with ConfigManager and FileManager.
        @param config_manager An instance of ConfigManager for output config.
        @param file_manager An instance of FileManager for saving files.
        @return None
        @details
        Stores references to config_manager and file_manager.
        Initializes logger and error state.
        """
        self.__logger = LogManager.get_logger(os.path.basename(__file__))
        self.__error_info = ErrorManager.get_error_message(
            ErrorManager.ErrorCode.SUCCESS)
        self.__config_manager = config_manager
        self.__file_manager = file_manager
        self.__logger.info("ReportGenerator initialized")

    def generate_report(self, results_df: pd.DataFrame) -> tuple:
        """
        @brief Generate a comprehensive quality report from assessed results.
        @param results_df The DataFrame containing assessment results.
        @return A tuple containing:
                - Report dictionary with summary, distribution, metrics, issues,
                  and recommendations (dict or None)
                - Error information
        @details
        Builds a structured report containing:
        - summary: total records, mean/median/std rating, needs improvement stats
        - score_distribution: count per rating (1-5)
        - quality_metrics_avg: average of each scoring criteria
        - top_issues: most common issues across all tickets
        - recommendations: actionable suggestions based on data
        """
        try:
            if results_df is None or results_df.empty:
                self.__error_info = ErrorManager.get_error_message(
                    ErrorManager.ErrorCode.EMPTY_DATAFRAME,
                    "Cannot generate report: results DataFrame is empty.")
                self.__logger.error(self.__error_info)
                return None, self.__error_info

            total_records = len(results_df)
            scores = results_df['quality_rating']

            # Score distribution
            score_dist = {}
            for score in range(1, 6):
                score_dist[f'score_{score}'] = int((scores == score).sum())

            # Needs improvement count
            needs_improvement_count = int((scores < NEEDS_IMPROVEMENT_THRESHOLD).sum())
            needs_improvement_percent = (needs_improvement_count / total_records) * 100

            # Build report
            report = {
                'summary': {
                    'total_records': total_records,
                    'mean_rating': round(scores.mean(), 2),
                    'median_rating': round(scores.median(), 1),
                    'std_rating': round(scores.std(), 2),
                    'needs_improvement_count': needs_improvement_count,
                    'needs_improvement_percent': round(needs_improvement_percent, 1),
                },
                'score_distribution': score_dist,
                'quality_metrics_avg': {
                    'completeness': round(results_df['completeness'].mean(), 3),
                    'length': round(results_df['length'].mean(), 3),
                    'sentiment': round(results_df['sentiment'].mean(), 3),
                    'keywords': round(results_df['keywords'].mean(), 3),
                    'grammar': round(results_df['grammar'].mean(), 3),
                },
                'top_issues': self.__get_top_issues(results_df),
                'recommendations': self.__generate_recommendations(results_df),
            }

            self.__logger.info("Quality report generated successfully")
            self.__error_info = ErrorManager.get_error_message(
                ErrorManager.ErrorCode.SUCCESS)
            return report, self.__error_info

        except Exception as e:
            self.__error_info = ErrorManager.get_error_message(
                ErrorManager.ErrorCode.REPORT_GENERATION_FAILED,
                f"Exception: {str(e)}")
            self.__logger.error(self.__error_info)
            return None, self.__error_info

    def create_histogram(self, team_id: str, results_df: pd.DataFrame) -> tuple:
        """
        @brief Create and save a quality score distribution histogram.
        @param team_id The team identifier (e.g., "wp" or "se").
        @param results_df The DataFrame containing assessment results.
        @return A tuple containing:
                - The matplotlib figure object (Figure or None)
                - Error information
        @details
        Creates a bar chart showing the distribution of quality ratings (1-5).
        Each bar is color-coded using RATING_COLORS from constants.py.
        Includes value labels with counts and percentages.
        Includes a statistics box with mean, median, and improvement stats.
        Saves the figure via FileManager.save_histogram().
        """
        try:
            if results_df is None or results_df.empty:
                self.__error_info = ErrorManager.get_error_message(
                    ErrorManager.ErrorCode.EMPTY_DATAFRAME,
                    "Cannot create histogram: results DataFrame is empty.")
                self.__logger.error(self.__error_info)
                return None, self.__error_info

            total_records = len(results_df)
            scores = results_df['quality_rating']
            score_counts = scores.value_counts().sort_index()

            # Create figure
            fig, ax = plt.subplots(figsize=(12, 7))

            # Create bars with rating colors
            bar_colors = [RATING_COLORS.get(score, '#9e9e9e') for score in score_counts.index]
            bars = ax.bar(
                score_counts.index,
                score_counts.values, #type:ignore
                color=bar_colors,
                alpha=0.8,
                edgecolor='black',
                linewidth=1.5,
            )

            # Add value labels on bars
            for bar, score in zip(bars, score_counts.index):
                height = bar.get_height()
                percentage = (height / total_records) * 100
                ax.text(
                    bar.get_x() + bar.get_width() / 2.0,
                    height + total_records * 0.01,
                    f'{int(height)}\n({percentage:.1f}%)',
                    ha='center',
                    va='bottom',
                    fontweight='bold',
                    fontsize=11,
                )

            # Customize plot
            ax.set_title(
                'Ticket Resolution Notes - Quality Score Distribution',
                fontsize=18,
                fontweight='bold',
                pad=25,
            )
            ax.set_xlabel('Quality Rating', fontsize=14, fontweight='bold')
            ax.set_ylabel('Number of Tickets', fontsize=14, fontweight='bold')

            # Set x-axis labels
            ax.set_xticks(range(1, 6))
            ax.set_xticklabels(
                [f'{i}\n({RATING_LABELS[i]})' for i in range(1, 6)]
            )
            ax.set_ylim(0, max(score_counts.values) * 1.2)

            # Add grid
            ax.grid(axis='y', alpha=0.3, linestyle='--')

            # Add statistics box
            mean_score = scores.mean()
            median_score = scores.median()
            needs_improvement = (scores < NEEDS_IMPROVEMENT_THRESHOLD).sum()

            stats_text = (
                f'Statistics:\n'
                f'Total Tickets: {total_records:,}\n'
                f'Mean Score: {mean_score:.2f}\n'
                f'Median Score: {median_score:.1f}\n'
                f'Need Improvement: {needs_improvement} '
                f'({needs_improvement / total_records * 100:.1f}%)'
            )

            ax.text(
                0.02, 0.98, stats_text,
                transform=ax.transAxes,
                fontsize=11,
                verticalalignment='top',
                bbox=dict(boxstyle='round', facecolor='lightblue', alpha=0.8),
            )

            fig.tight_layout()

            # Save histogram via FileManager
            save_path, error = self.__file_manager.save_histogram(team_id, fig)
            if save_path is None:
                self.__logger.warning(f"Histogram could not be saved: {error}")
            else:
                self.__logger.info(f"Histogram saved: {save_path}")

            self.__error_info = ErrorManager.get_error_message(
                ErrorManager.ErrorCode.SUCCESS)
            return fig, self.__error_info

        except Exception as e:
            self.__error_info = ErrorManager.get_error_message(
                ErrorManager.ErrorCode.HISTOGRAM_SAVE_FAILED,
                f"Exception: {str(e)}")
            self.__logger.error(self.__error_info)
            return None, self.__error_info

    def print_console_report(self, team_id: str, report: dict,
                             system_closed_count: int,
                             total_input_count: int) -> tuple:
        """
        @brief Print a formatted quality report to the console.
        @param team_id The team identifier (e.g., "wp" or "se").
        @param report The report dictionary from generate_report().
        @param system_closed_count Number of system-closed tickets skipped.
        @param total_input_count Total number of input tickets before filtering.
        @return A tuple containing:
                - Boolean indicating success (True/False)
                - Error information
        @details
        Prints a formatted console report including:
        - System-closed ticket summary
        - Quality assessment summary (total, mean, needs improvement)
        - Score breakdown by rating (1-5)
        - Top recommendations
        """
        try:
            if report is None:
                self.__error_info = ErrorManager.get_error_message(
                    ErrorManager.ErrorCode.REPORT_GENERATION_FAILED,
                    "Cannot print report: report is None.")
                self.__logger.error(self.__error_info)
                return False, self.__error_info

            summary = report['summary']
            score_dist = report['score_distribution']
            recommendations = report['recommendations']

            # System-closed summary
            print(f"\n** {system_closed_count} ticket(s) were auto-closed by system/caller "
                  f"out of {total_input_count} total — not considered for quality scoring. **")

            # Main report header
            print(f"\n{'=' * 60}")
            print(f"QUALITY ASSESSMENT REPORT — {team_id.upper()}")
            print(f"{'=' * 60}")
            print(f"Total Records: {summary['total_records']:,}")
            print(f"Average Rating: {summary['mean_rating']:.2f}/5")
            print(f"Need Improvement: {summary['needs_improvement_count']} "
                  f"({summary['needs_improvement_percent']:.1f}%)")

            # Score breakdown
            print(f"\n{'=' * 50}")
            print("QUALITY SCORE BREAKDOWN")
            print(f"{'=' * 50}")

            total_records = summary['total_records']
            for score in range(1, 6):
                count = score_dist.get(f'score_{score}', 0)
                percentage = (count / total_records) * 100 if total_records > 0 else 0
                label = RATING_LABELS[score]
                print(f"Score {score} ({label:>9}): {count:>4} tickets ({percentage:>5.1f}%)")

            print(f"{'-' * 50}")
            print(f"{'Total':>21}: {total_records:>4} tickets (100.0%)")
            print(f"{'=' * 50}")

            # Recommendations
            if recommendations:
                print("\nRecommendations:")
                for i, rec in enumerate(recommendations[:3], 1):
                    print(f"{i}. {rec}")

            self.__logger.info(f"Console report printed for team: {team_id}")
            self.__error_info = ErrorManager.get_error_message(
                ErrorManager.ErrorCode.SUCCESS)
            return True, self.__error_info

        except Exception as e:
            self.__error_info = ErrorManager.get_error_message(
                ErrorManager.ErrorCode.UNKNOWN_ERROR,
                f"Exception: {str(e)}")
            self.__logger.error(self.__error_info)
            return False, self.__error_info

    def __get_top_issues(self, results_df: pd.DataFrame) -> Dict[str, int]:
        """
        @brief Get the most common issues across all assessed tickets.
        @param results_df The DataFrame containing assessment results.
        @return Dictionary of issue description to count, top 10.
        @details
        Parses the semicolon-separated 'issues' column, counts occurrences,
        and returns the top 10 most common issues.
        """
        all_issues = []
        for issues_str in results_df['issues']:
            if issues_str != 'None':
                all_issues.extend(
                    [issue.strip() for issue in issues_str.split(';')]
                )
        return dict(Counter(all_issues).most_common(10))

    def __generate_recommendations(self, results_df: pd.DataFrame) -> List[str]:
        """
        @brief Generate actionable recommendations based on assessment results.
        @param results_df The DataFrame containing assessment results.
        @return List of recommendation strings.
        @details
        Analyzes the results to identify critical issues and generates
        prioritized recommendations:
        - Missing notes (> 5% threshold)
        - Very poor ratings (> 10% threshold)
        - Low completeness (> 20% threshold)
        - Low keyword coverage (> 30% threshold)
        - Overall quality assessment
        """
        recommendations = []
        total = len(results_df)

        if total == 0:
            recommendations.append("No assessable tickets found.")
            return recommendations

        # Check critical issues — missing notes
        missing_notes = (
            results_df['Resolution notes'].isna() |
            (results_df['Resolution notes'] == '')
        ).sum()
        if missing_notes > total * 0.05:
            recommendations.append(
                f"Critical: {missing_notes} tickets ({missing_notes / total * 100:.1f}%) "
                f"have missing notes")

        # Check low ratings — very poor
        very_poor = (results_df['quality_rating'] == 1).sum()
        if very_poor > total * 0.1:
            recommendations.append(
                f"Urgent: {very_poor} tickets have very poor quality ratings")

        # Check specific metrics — low completeness
        low_completeness = (results_df['completeness'] < 0.5).sum()
        if low_completeness > total * 0.2:
            recommendations.append(
                f"Training needed: {low_completeness} tickets lack proper completion details")

        # Check specific metrics — low keywords
        low_keywords = (results_df['keywords'] < 0.5).sum()
        if low_keywords > total * 0.3:
            recommendations.append(
                f"Templates needed: {low_keywords} tickets lack quality keywords")

        # Overall quality assessment
        avg_rating = results_df['quality_rating'].mean()
        if avg_rating < 3.0:
            recommendations.append(
                "Overall quality is below acceptable standards — "
                "implement quality review process")
        elif avg_rating > 4.0:
            recommendations.append(
                "Good quality overall — maintain current standards")

        return recommendations