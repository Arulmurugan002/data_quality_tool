"""
error_manager.py
================
Centralized error management for the DQT application.
Provides a single ErrorManager class with an ErrorCode enum for
consistent error reporting, logging context, and status checking
across all modules.

Usage:
    from src.error_manager import ErrorManager

    # Create error with context
    error = ErrorManager.get_error_message(ErrorManager.ErrorCode.FILE_NOT_FOUND, "Input CSV missing")
    print(error)              # Formatted string with caller context
    print(error.to_dict())    # Dict for API/JSON responses
    print(error.is_success()) # False
"""

import inspect
from enum import Enum

class ErrorManager:
    """
    @brief Class for managing and standardizing error handling throughout the DQT application.
    @details Provides consistent error reporting with error codes, messages, and contextual details.
             Automatically captures caller function and file information for debugging.
    """

    class ErrorCode(Enum):
        """
        @brief Enumeration of all possible error codes in the DQT system.
        @details Each error code contains a numeric value and a standard message.
                 Positive codes indicate success, negative codes indicate errors.
        """

        # -- Success --------------------------------------------------------
        SUCCESS = (1, "Operation completed successfully")

        # -- General Errors --------------------------------------------------
        UNKNOWN_ERROR = (-1, "Unknown error occurred")
        INVALID_INPUT = (-2, "Invalid input provided")

        # -- Configuration Errors --------------------------------------------
        CONFIG_NOT_FOUND = (-3, "Configuration file not found")
        CONFIG_PARSE_ERROR = (-4, "Failed to parse configuration file")
        CONFIG_MISSING_KEY = (-5, "Missing required key in configuration")
        INVALID_TEAM_ID = (-6, "Team identifier not found in configuration")

        # -- File I/O Errors -------------------------------------------------
        FILE_NOT_FOUND = (-7, "File not found")
        FILE_READ_ERROR = (-8, "Error reading file")
        FILE_WRITE_ERROR = (-9, "Error writing file")
        MISSING_COLUMN = (-10, "Required column missing in data")
        DIRECTORY_NOT_FOUND = (-11, "Directory path does not exist")
        DIRECTORY_CREATION_FAILED = (-12, "Failed to create directory")
        ENCODING_ERROR = (-13, "File encoding error")
        UNSUPPORTED_FILE_FORMAT = (-14, "Unsupported file format")

        # -- Assessment Errors -----------------------------------------------
        ASSESSMENT_FAILED = (-15, "Quality assessment process failed")
        INVALID_SCORING_WEIGHTS = (-16, "Scoring weights configuration is invalid")
        EMPTY_DATAFRAME = (-17, "No data available to process")
        INVALID_DATA_TYPE = (-18, "Unexpected data type encountered")
        SCORING_CALCULATION_ERROR = (-19, "Error calculating quality score")
        SENTIMENT_ANALYSIS_FAILED = (-20, "Sentiment analysis failed")

        # -- Report Errors ---------------------------------------------------
        REPORT_GENERATION_FAILED = (-21, "Report generation failed")
        HISTOGRAM_SAVE_FAILED = (-22, "Failed to save histogram image")
        HISTOGRAM_GENERATION_FAILED = (-23, "Failed to generate histogram")
        CONSOLE_REPORT_FAILED = (-24, "Failed to print console report")

        # -- Logging Errors --------------------------------------------------
        LOG_SETUP_FAILED = (-25, "Logging initialization failed")

        # -- Data Validation Errors ------------------------------------------
        DATA_VALIDATION_FAILED = (-26, "Data validation check failed")

        # -- System Errors ---------------------------------------------------
        SYSTEM_ERROR = (-27, "A system-level error occurred")

        def __init__(self, code: int, message: str) -> None:
            self.code = code
            self.message = message

    def __init__(self, code: int, message: str, details: str = "") -> None:
        """
        @brief Initializes an ErrorManager instance with specific error information.
        @param code The numeric error code.
        @param message The error message describing what went wrong.
        @param details Additional contextual information about the error (optional).
        """
        self.code = code
        self.message = message
        self.details = details

    def to_dict(self) -> dict:
        """
        @brief Converts the error information to a dictionary format.
        @return Dictionary containing code, message, and details.
        """
        return {
            "code": self.code,
            "message": self.message,
            "details": self.details,
        }

    def __str__(self) -> str:
        """
        @brief Formats the error information as a string for display or logging.
        @return Formatted string with error code, message, and details.
        """
        return f"Code: {self.code}\nMessage: {self.message}\nDetails: {self.details}".strip()

    def is_success(self) -> bool:
        """
        @brief Checks whether this error instance represents a successful operation.
        @return True if the error code matches SUCCESS, False otherwise.
        """
        return self.code == ErrorManager.ErrorCode.SUCCESS.code

    @staticmethod
    def get_error_message(
        error_code: "ErrorManager.ErrorCode",
        custom_message: str = "",
    ) -> "ErrorManager":
        """
        @brief Factory method that generates an ErrorManager instance with caller context.
        @param error_code The ErrorCode enum value representing the error type.
        @param custom_message Additional custom message to include with the error (optional).
        @return An ErrorManager instance with error information and caller context.
        @details Automatically captures the calling function name and source file
                 for debugging traceability.
        """
        # Guard against invalid error code type
        if not isinstance(error_code, ErrorManager.ErrorCode):
            return ErrorManager(0, "Invalid error code provided", "")

        # Extract standard code and message from the enum
        code = error_code.code
        standard_message = error_code.message

        # Capture caller context (function name + file name)
        frame = inspect.stack()[1]
        caller_function = frame.function
        caller_file = frame.filename.replace("\\", "/").split("/")[-1]

        # Build details string with caller context
        if custom_message:
            details = f"[{custom_message} | {caller_file}::{caller_function}]"
        else:
            details = f"[{caller_file}::{caller_function}]"

        return ErrorManager(code, standard_message, details)