"""
log_manager.py
==============
Centralized logging setup for the DQT application.
Fully independent — no dependency on any other DQT module.
Configures file-based and console logging with proper formatting.
All modules share one file handler via the static get_logger method.

Usage:
    from src.log_manager import LogManager

    # Initialize once in main.py
    LogManager("C:\\data_quality_tool")

    # Get logger in any module
    logger = LogManager.get_logger(os.path.basename(__file__))
    logger.info("Processing started")

    # Silent mode (file only, no console)
    logger = LogManager.get_logger(os.path.basename(__file__), silent=True)
"""

import os
import logging
from logging.handlers import RotatingFileHandler

class LogManager:
    """
    @brief Class for initializing and configuring the application logging system.
    @details Sets up both file-based and console logging with proper formatting.
             Supports rotating log files and silent mode for suppressing console output.
             Fully independent — does not depend on ConfigManager or ErrorManager.
    """

    # Class-level variable to store the shared file handler
    _shared_file_handler = None

    def __init__(self, input_base_path: str) -> None:
        """
        @brief Initializes the logging system with file and console handlers.
        @param input_base_path Base directory path where logs folder will be created.
        @return None
        @details
        Creates the logs directory if it doesn't exist.
        Sets up a RotatingFileHandler (5MB max, 3 backups) and a StreamHandler.
        Uses force=True to overwrite any existing logging configurations.
        Safe to call multiple times — subsequent calls reinitialize handlers.
        """
        log_directory = os.path.join(input_base_path, "logs")
        os.makedirs(log_directory, exist_ok=True)
        log_file = os.path.join(log_directory, "dqt_app.log")

        # Create the rotating file handler
        file_handler = RotatingFileHandler(
            filename=log_file,
            maxBytes=5242880,
            backupCount=3,
            encoding="utf-8",
        )

        # Store it so get_logger can access it
        LogManager._shared_file_handler = file_handler

        # Force reconfiguration to overwrite any existing logging setup
        logging.basicConfig(
            level=logging.INFO,
            format="%(asctime)s | %(levelname)-8s | %(name)s | %(funcName)s:%(lineno)d | %(message)s",
            datefmt="%Y-%m-%d %H:%M:%S",
            handlers=[
                file_handler,
                logging.StreamHandler(),
            ],
            force=True,
        )

        # Double check: Ensure root logger has the handlers
        root_logger = logging.getLogger()
        if not root_logger.handlers:
            root_logger.addHandler(file_handler)
            root_logger.addHandler(logging.StreamHandler())

    @staticmethod
    def get_logger(name: str, silent: bool = False) -> logging.Logger:
        """
        @brief Returns a logger instance with the given name.
        @param name The name to be assigned to the logger (typically os.path.basename(__file__)).
        @param silent If True, disables console output but KEEPS file output.
        @return A configured logger instance.
        @details
        When silent=True, propagation to root logger (console) is stopped,
        but the shared file handler is manually attached so logs still
        get written to disk. Safe to call multiple times — avoids duplicate handlers.
        """
        logger = logging.getLogger(name)

        if silent:
            # Stop messages from going up to the root (console)
            logger.propagate = False

            # Manually add the file handler so we still write to disk
            if LogManager._shared_file_handler:
                # Avoid adding it multiple times
                has_file_handler = any(
                    isinstance(h, (logging.FileHandler, RotatingFileHandler))
                    for h in logger.handlers
                )
                if not has_file_handler:
                    logger.addHandler(LogManager._shared_file_handler)
            else:
                pass

        return logger