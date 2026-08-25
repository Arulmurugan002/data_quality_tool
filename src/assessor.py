"""
assessor.py
===========
Core quality assessment engine for the DQT application.
Scores resolution notes on 5 criteria: completeness, length,
sentiment (TextBlob), keywords, and grammar.
No file I/O — receives DataFrame, returns DataFrame.

Usage:
    from src.assessor import Assessor

    assessor = Assessor(config_manager)
    results_df, error = assessor.assess_dataframe("wp", df)
"""

import os
import re
from dataclasses import dataclass, field
from typing import List, Dict, Any

import pandas as pd
from textblob import TextBlob

from src.error_manager import ErrorManager
from src.log_manager import LogManager
from src.constants import (
    QUALITY_KEYWORDS,
    ALL_KEYWORDS,
    SYSTEM_NOTES,
    SYSTEM_ADMINISTRATOR,
    REOPEN_PHRASES,
    ISSUE_PATTERNS,
    RATING_THRESHOLDS,
    REOPEN_INFORMED,
    REOPEN_NOT_INFORMED,
    LENGTH_TOO_SHORT,
    LENGTH_BRIEF,
    LENGTH_OPTIMAL_MAX,
    LENGTH_VERBOSE,
    MIN_WORD_COUNT_FOR_COMPLETENESS,
    MIN_LENGTH_FOR_END_PUNCTUATION,
    MIN_LENGTH_FOR_CAPS_CHECK,
    MIN_WORDS_FOR_DIVERSITY,
    LOW_DIVERSITY_THRESHOLD,
)

@dataclass
class QualityMetrics:
    """
    @brief Data quality metrics for a single closing note.
    @details Stores individual scores, overall score, quality rating,
             and a list of detected issues.
    """
    completeness_score: float
    length_score: float
    sentiment_score: float
    keyword_score: float
    grammar_score: float
    overall_score: float
    quality_rating: int
    issues: List[str] = field(default_factory=list)

class Assessor:
    """
    @brief Core quality assessment engine for ticket resolution notes.
    @details Scores each note on 5 criteria using configurable weights.
             Skips system-closed tickets. Optionally checks reopen info.
             Uses TextBlob for sentiment analysis.
             No file I/O — receives and returns DataFrames only.
    """

    def __init__(self, config_manager) -> None:
        """
        @brief Initialize the Assessor with a ConfigManager instance.
        @param config_manager An instance of ConfigManager for scoring weights and team config.
        @return None
        @details
        Stores reference to config_manager for weight and column resolution.
        Initializes logger and error state.
        """
        self.__logger = LogManager.get_logger(os.path.basename(__file__))
        self.__error_info = ErrorManager.get_error_message(
            ErrorManager.ErrorCode.SUCCESS)
        self.__config_manager = config_manager
        self.__system_closed_count = 0
        self.__total_input_count = 0
        self.__logger.info("Assessor initialized")

    def get_system_closed_count(self) -> int:
        """
        @brief Returns the count of system-closed tickets from the last assessment.
        @return Integer count of system-closed tickets.
        """
        return self.__system_closed_count

    def get_total_input_count(self) -> int:
        """
        @brief Returns the total input ticket count from the last assessment.
        @return Integer count of total input tickets.
        """
        return self.__total_input_count

    def assess_completeness(self, text: str) -> Dict[str, Any]:
        """
        @brief Check completeness of closing note.
        @param text The resolution note text.
        @return Dictionary with 'score' (float) and 'issues' (list of strings).
        @details
        Checks for presence of content, action words, minimum word count,
        and punctuation structure. Scoring breakdown:
        - Action words present: +0.50
        - Word count >= 5: +0.35
        - Has punctuation: +0.15
        """
        if not text or pd.isna(text):
            return {"score": 0.0, "issues": ["Missing closing note"]}

        text = str(text).strip()
        if not text:
            return {"score": 0.1, "issues": ["Empty closing note"]}

        score = 0.0
        issues = []
        text_lower = text.lower()

        # Check for action words (50%)
        action_words = [word for word in ALL_KEYWORDS if word in text_lower]
        if action_words:
            score += 0.5
        else:
            issues.append("No action words found")

        # Check word count (35%)
        word_count = len(text.split())
        if word_count >= MIN_WORD_COUNT_FOR_COMPLETENESS:
            score += 0.35
        else:
            issues.append(f"Too brief ({word_count} words)")

        # Check structure (15%)
        if any(char in text for char in '.!?:'):
            score += 0.15
        else:
            issues.append("Poor punctuation")

        return {"score": min(score, 1.0), "issues": issues}

    def assess_length(self, text: str) -> Dict[str, Any]:
        """
        @brief Assess length appropriateness of closing note.
        @param text The resolution note text.
        @return Dictionary with 'score' (float) and 'issues' (list of strings).
        @details
        Scoring based on word count thresholds from constants.py:
        - < 10 words: 0.2 (too short)
        - 10-15 words: 0.6 (could be more detailed)
        - 15-30 words: 1.0 (optimal)
        - 30-50 words: 0.8 (quite lengthy)
        - > 50 words: 0.6 (too verbose)
        """
        if not text or pd.isna(text):
            return {"score": 0.0, "issues": ["No text"]}

        word_count = len(str(text).split())

        if word_count < LENGTH_TOO_SHORT:
            return {"score": 0.2, "issues": [f"Too short ({word_count} words)"]}
        elif word_count <= LENGTH_BRIEF:
            return {"score": 0.6, "issues": ["Could be more detailed"]}
        elif word_count <= LENGTH_OPTIMAL_MAX:
            return {"score": 1.0, "issues": []}
        elif word_count <= LENGTH_VERBOSE:
            return {"score": 0.8, "issues": ["Quite lengthy"]}
        else:
            return {"score": 0.6, "issues": ["Too verbose"]}

    def assess_sentiment(self, text: str) -> Dict[str, Any]:
        """
        @brief Assess professional tone using TextBlob sentiment analysis.
        @param text The resolution note text.
        @return Dictionary with 'score' (float) and 'issues' (list of strings).
        @details
        Uses TextBlob polarity (-1.0 to +1.0) to determine tone.
        Resolution notes should be neutral/factual (polarity near 0).
        Scoring logic:
        - Polarity -0.1 to +0.3 (neutral/professional): 1.0
        - Polarity +0.3 to +0.6 (slightly positive): 0.8
        - Polarity > +0.6 (overly positive): 0.6
        - Polarity -0.1 to -0.4 (slightly negative): 0.6
        - Polarity < -0.4 (very negative/unprofessional): 0.3
        """
        if not text or pd.isna(text):
            return {"score": 0.0, "issues": ["No text"]}

        text_str = str(text).strip()
        if not text_str:
            return {"score": 0.0, "issues": ["Empty text"]}

        try:
            blob = TextBlob(text_str)
            polarity = blob.sentiment.polarity #type:ignore

            # Neutral/professional zone — best for resolution notes
            if -0.1 <= polarity <= 0.3:
                return {"score": 1.0, "issues": []}

            # Slightly positive — acceptable
            elif 0.3 < polarity <= 0.6:
                return {"score": 0.8, "issues": ["Slightly positive tone"]}

            # Overly positive — unusual for technical notes
            elif polarity > 0.6:
                return {"score": 0.6, "issues": ["Overly positive tone"]}

            # Slightly negative — could indicate frustration
            elif -0.4 <= polarity < -0.1:
                return {"score": 0.6, "issues": ["Negative tone"]}

            # Very negative — unprofessional
            else:
                return {"score": 0.3, "issues": ["Unprofessional tone"]}

        except Exception:
            # Fallback to neutral score if TextBlob fails
            return {"score": 0.7, "issues": ["Sentiment analysis unavailable"]}

    def assess_keywords(self, text: str) -> Dict[str, Any]:
        """
        @brief Check keyword category coverage in the closing note.
        @param text The resolution note text.
        @return Dictionary with 'score' (float) and 'issues' (list of strings).
        @details
        Checks how many keyword categories (from constants.py) are covered.
        Scoring based on coverage ratio:
        - >= 50% categories covered: 1.0
        - >= 30% categories covered: 0.7
        - < 30% categories covered: 0.4
        """
        if not text or pd.isna(text):
            return {"score": 0.0, "issues": ["No text"]}

        text_lower = str(text).lower()
        covered_categories = 0
        total_categories = len(QUALITY_KEYWORDS)

        for category, keywords in QUALITY_KEYWORDS.items():
            if any(keyword in text_lower for keyword in keywords):
                covered_categories += 1

        coverage_ratio = covered_categories / total_categories

        if coverage_ratio >= 0.5:
            return {"score": 1.0, "issues": []}
        elif coverage_ratio >= 0.3:
            return {"score": 0.7, "issues": ["Limited keyword coverage"]}
        else:
            return {"score": 0.4, "issues": ["Poor keyword coverage"]}

    def assess_grammar(self, text: str) -> Dict[str, Any]:
        """
        @brief Check grammar and formatting quality.
        @param text The resolution note text.
        @return Dictionary with 'score' (float) and 'issues' (list of strings).
        @details
        Basic checks with penalty deductions from a starting score of 1.0:
        - Not starting with capital: -0.2
        - Missing end punctuation (for texts > 10 chars): -0.2
        - All caps (for texts > 5 chars): -0.3
        - Repeated consecutive words: -0.2
        - Low word diversity (< 0.7 ratio): -0.1
        """
        if not text or pd.isna(text):
            return {"score": 0.0, "issues": ["No text"]}

        text = str(text).strip()
        score = 1.0
        issues = []

        # Check capitalization
        if not text[0].isupper():
            score -= 0.2
            issues.append("Should start with capital")

        # Check ending punctuation
        if not text.endswith(('.', '!', '?')) and len(text) > MIN_LENGTH_FOR_END_PUNCTUATION:
            score -= 0.2
            issues.append("Missing end punctuation")

        # Check for all caps
        if text.isupper() and len(text) > MIN_LENGTH_FOR_CAPS_CHECK:
            score -= 0.3
            issues.append("All caps text")

        # Check for repeated words
        if re.search(r'\b(\w+)\s+\1\b', text, re.IGNORECASE):
            score -= 0.2
            issues.append("Repeated words")

        # Check word diversity
        words = text.lower().split()
        if len(words) > MIN_WORDS_FOR_DIVERSITY:
            diversity = len(set(words)) / len(words)
            if diversity < LOW_DIVERSITY_THRESHOLD:
                score -= 0.1
                issues.append("Low word diversity")

        return {"score": max(score, 0.0), "issues": issues}

    def detect_issues(self, text: str) -> Dict[str, Any]:
        """
        @brief Detect common quality issues using regex patterns.
        @param text The resolution note text.
        @return Dictionary with 'score' (float) and 'issues' (list of strings).
        @details
        Checks against ISSUE_PATTERNS from constants.py.
        Each detected issue reduces score by 0.3 from a starting score of 1.0.
        """
        if not text or pd.isna(text):
            return {"score": 0.0, "issues": ["Missing text"]}

        text = str(text).strip()
        issues = []

        # Check issue patterns
        for issue_type, pattern in ISSUE_PATTERNS.items():
            if re.search(pattern, text, re.IGNORECASE):
                issues.append(f"Detected {issue_type.replace('_', ' ')}")

        # Calculate score based on issues
        score = max(1.0 - (len(issues) * 0.3), 0.0)
        return {"score": score, "issues": issues}

    def check_reopen_info(self, text: str) -> str:
        """
        @brief Check if resolution note contains 'do not reopen' type phrases.
        @param text The resolution note text.
        @return REOPEN_INFORMED or REOPEN_NOT_INFORMED string constant.
        @details
        Uses flexible regex matching to handle variations in spacing.
        Matches against REOPEN_PHRASES from constants.py.
        """
        if not text or pd.isna(text):
            return REOPEN_NOT_INFORMED

        text_lower = str(text).lower()

        for phrase in REOPEN_PHRASES:
            pattern = r'\s+'.join(re.escape(word) for word in phrase.split())
            if re.search(pattern, text_lower, re.IGNORECASE):
                return REOPEN_INFORMED

        return REOPEN_NOT_INFORMED

    def is_system_closed(self, text: str, resolved_by: str = "") -> bool:
        """
        @brief Check if the note is a system-generated closure.
        @param text The resolution note text.
        @param resolved_by The 'Resolved by' column value.
        @return True if system-closed, False otherwise.
        @details
        Checks two conditions:
        1. If resolved_by matches SYSTEM_ADMINISTRATOR
        2. If note text matches any SYSTEM_NOTES pattern
        """
        if not text or pd.isna(text):
            return False

        text_lower = str(text).strip().lower()

        # Check if resolved by System Administrator
        if resolved_by and not pd.isna(resolved_by):
            if str(resolved_by).strip().lower() == SYSTEM_ADMINISTRATOR:
                return True

        return any(note in text_lower for note in SYSTEM_NOTES)

    def calculate_overall_score(self, metrics: Dict[str, Dict]) -> tuple:
        """
        @brief Calculate weighted overall score using weights from config.
        @param metrics Dictionary of metric name to score/issues dict.
        @return A tuple containing:
                - Weighted overall score (float or None)
                - Error information
        @details
        Retrieves scoring weights from ConfigManager and calculates
        the weighted sum of all individual metric scores.
        """
        try:
            weights, error = self.__config_manager.get_scoring_weights()
            if weights is None:
                return None, error

            total_score = 0.0
            for metric, weight in weights.items():
                total_score += metrics[metric]['score'] * weight

            self.__error_info = ErrorManager.get_error_message(
                ErrorManager.ErrorCode.SUCCESS)
            return min(total_score, 1.0), self.__error_info

        except Exception as e:
            self.__error_info = ErrorManager.get_error_message(
                ErrorManager.ErrorCode.UNKNOWN_ERROR,
                f"Exception: {str(e)}")
            self.__logger.error(self.__error_info)
            return None, self.__error_info

    def score_to_rating(self, score: float) -> int:
        """
        @brief Convert 0-1 score to 1-5 quality rating.
        @param score The overall score (0.0 to 1.0).
        @return Integer rating from 1 (Very Poor) to 5 (Excellent).
        @details Uses RATING_THRESHOLDS from constants.py.
        """
        for threshold, rating in RATING_THRESHOLDS:
            if score >= threshold:
                return rating
        return 1

    def assess_single_note(self, text: str) -> tuple:
        """
        @brief Assess a single closing note across all 5 criteria.
        @param text The resolution note text.
        @return A tuple containing:
                - QualityMetrics dataclass instance (QualityMetrics or None)
                - Error information
        @details
        Runs all 5 assessments, calculates weighted overall score,
        converts to rating, collects all issues, and returns a
        QualityMetrics dataclass.
        """
        try:
            # Run all assessments
            completeness = self.assess_completeness(text)
            length = self.assess_length(text)
            sentiment = self.assess_sentiment(text)
            keywords = self.assess_keywords(text)
            grammar = self.assess_grammar(text)
            issue_detection = self.detect_issues(text)

            # Combine metrics for weighted scoring
            all_metrics = {
                'completeness': completeness,
                'length': length,
                'sentiment': sentiment,
                'keywords': keywords,
                'grammar': grammar,
            }

            # Calculate overall score
            overall_score, error = self.calculate_overall_score(all_metrics)
            if overall_score is None:
                return None, error

            quality_rating = self.score_to_rating(overall_score)

            # Collect all issues
            all_issues = []
            for metric in all_metrics.values():
                all_issues.extend(metric.get('issues', []))
            all_issues.extend(issue_detection.get('issues', []))

            metrics = QualityMetrics(
                completeness_score=completeness['score'],
                length_score=length['score'],
                sentiment_score=sentiment['score'],
                keyword_score=keywords['score'],
                grammar_score=grammar['score'],
                overall_score=overall_score,
                quality_rating=quality_rating,
                issues=all_issues,
            )

            self.__error_info = ErrorManager.get_error_message(
                ErrorManager.ErrorCode.SUCCESS)
            return metrics, self.__error_info

        except Exception as e:
            self.__error_info = ErrorManager.get_error_message(
                ErrorManager.ErrorCode.ASSESSMENT_FAILED,
                f"Exception: {str(e)}")
            self.__logger.error(self.__error_info)
            return None, self.__error_info

    def assess_dataframe(self, team_id: str, df: pd.DataFrame) -> tuple:
        """
        @brief Assess all resolution notes in a DataFrame, skipping system-closed tickets.
        @param team_id The team identifier (e.g., "wp" or "se").
        @param df The input pandas DataFrame with ticket data.
        @return A tuple containing:
                - Results DataFrame with scores and ratings (DataFrame or None)
                - Error information
        @details
        Iterates through each row, skips system-closed tickets,
        assesses each note, and builds a results DataFrame.
        Optionally checks reopen info based on team config.
        """
        try:
            # Get column names from config
            column_name, error = self.__config_manager.get_column_name(team_id)
            if column_name is None:
                return None, error

            incident_col, error = self.__config_manager.get_incident_column(team_id)
            if incident_col is None:
                return None, error

            resolved_by_col, error = self.__config_manager.get_resolved_by_column(team_id)
            if resolved_by_col is None:
                return None, error

            # Check if reopen info is enabled for this team
            check_reopen, error = self.__config_manager.is_reopen_check_enabled(team_id)
            if check_reopen is None:
                check_reopen = False

            # Reset counters
            self.__system_closed_count = 0
            self.__total_input_count = len(df)

            results = []

            for _, row in df.iterrows():
                note = row[column_name]
                incident = row[incident_col]
                resolved_by = row[resolved_by_col]

                # Skip system-closed tickets
                if self.is_system_closed(note, resolved_by):
                    self.__system_closed_count += 1
                    continue

                # Assess the note
                metrics, error = self.assess_single_note(note)
                if metrics is None:
                    self.__logger.warning(
                        f"Assessment failed for ticket {incident}: {error}")
                    continue

                result = {
                    'incident_number': incident,
                    'Resolved by': resolved_by,
                    'Resolution notes': note,
                    'quality_rating': metrics.quality_rating,
                    'overall_score': round(metrics.overall_score, 3),
                    'completeness': round(metrics.completeness_score, 3),
                    'length': round(metrics.length_score, 3),
                    'sentiment': round(metrics.sentiment_score, 3),
                    'keywords': round(metrics.keyword_score, 3),
                    'grammar': round(metrics.grammar_score, 3),
                    'issues': '; '.join(metrics.issues) if metrics.issues else 'None',
                    'needs_improvement': metrics.quality_rating < 3,
                }

                # Add reopen info if enabled
                if check_reopen:
                    result['Re-opening Info'] = self.check_reopen_info(note)

                results.append(result)

            results_df = pd.DataFrame(results)

            self.__logger.info(
                f"Assessment completed for team: {team_id} | "
                f"Total: {self.__total_input_count} | "
                f"System-closed: {self.__system_closed_count} | "
                f"Assessed: {len(results_df)}")

            self.__error_info = ErrorManager.get_error_message(
                ErrorManager.ErrorCode.SUCCESS)
            return results_df, self.__error_info

        except KeyError as e:
            self.__error_info = ErrorManager.get_error_message(
                ErrorManager.ErrorCode.MISSING_COLUMN,
                f"Column not found in DataFrame: {str(e)}")
            self.__logger.error(self.__error_info)
            return None, self.__error_info

        except Exception as e:
            self.__error_info = ErrorManager.get_error_message(
                ErrorManager.ErrorCode.ASSESSMENT_FAILED,
                f"Exception: {str(e)}")
            self.__logger.error(self.__error_info)
            return None, self.__error_info