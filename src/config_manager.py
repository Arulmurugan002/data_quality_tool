"""
config_manager.py
=================
Loads and provides access to all configuration from config.json.
Fully independent — depends only on ErrorManager and LogManager.
No validation at runtime — validation is handled by test cases.

Usage:
    from src.config_manager import ConfigManager

    cm = ConfigManager("config/config.json")
    team_config, error = cm.get_team_config("wp")
    weights, error = cm.get_scoring_weights()
    input_path, error = cm.get_input_file_path("wp")
"""

import os
import json
from src.error_manager import ErrorManager
from src.log_manager import LogManager

class ConfigManager:
    """
    @brief Manages loading and access to application configuration.
    @details Reads config.json, resolves file paths against base_folder_path,
             and provides getter methods for all configuration sections.
             Loosely coupled — receives logger via LogManager.get_logger(),
             does not own or initialize LogManager.
    """

    def __init__(self, config_file_path: str) -> None:
        """
        @brief Initialize the ConfigManager instance by loading config.json.
        @param config_file_path The path to config.json file.
        @return None
        @details
        This constructor initializes the logger via LogManager.get_logger(),
        then loads config data from the given file path.
        LogManager must be initialized before creating ConfigManager.
        If an exception occurs during initialization, it logs the error.
        """
        self.__logger = LogManager.get_logger(os.path.basename(__file__), silent=True)
        self.__error_info = ErrorManager.get_error_message(
            ErrorManager.ErrorCode.SUCCESS)
        self.__config_file_path = config_file_path
        self.__config_data = None
        self.__base_folder_path = ""

        # Load config from file
        self.__config_data, self.__error_info = self.__load_existing_data()

        # Extract base_folder_path
        try:
            self.__base_folder_path = self.__config_data["common_information"]["base_folder_path"]
            self.__logger.info(f"Configuration loaded from: {self.__config_file_path}")
            self.__logger.info(f"Base folder path: {self.__base_folder_path}")
        except Exception as e:
            self.__error_info = ErrorManager.get_error_message(
                ErrorManager.ErrorCode.CONFIG_MISSING_KEY,
                f"Exception: {str(e)}")
            self.__logger.error(self.__error_info)

    def __load_existing_data(self) -> tuple:
        """
        @brief Load existing JSON data from the config file, if it exists.
        @return A tuple containing:
                - The loaded configuration data (dict or None if an error occurs)
                - Error information
        @details
        This function attempts to load JSON data from the configuration file.
        It checks if the file exists and is accessible for reading.
        If the file doesn't exist or can't be read, appropriate error messages are logged.
        """
        configuration_data = None

        if os.path.exists(self.__config_file_path):
            # Check if the file is readable
            if not os.access(self.__config_file_path, os.R_OK):
                self.__error_info = ErrorManager.get_error_message(
                    ErrorManager.ErrorCode.FILE_READ_ERROR,
                    "Error in __load_existing_data: File is not readable.")
                self.__logger.error(self.__error_info)
            else:
                try:
                    with open(self.__config_file_path, "r", encoding="utf-8") as json_file:
                        configuration_data = json.load(json_file)
                except Exception as e:
                    self.__error_info = ErrorManager.get_error_message(
                        ErrorManager.ErrorCode.CONFIG_PARSE_ERROR,
                        f"Exception: {str(e)} | filepath: {self.__config_file_path}")
                    self.__logger.error(self.__error_info)
                    configuration_data = None
        else:
            self.__error_info = ErrorManager.get_error_message(
                ErrorManager.ErrorCode.CONFIG_NOT_FOUND,
                f"Error in __load_existing_data: File does not exist at {self.__config_file_path}")
            self.__logger.error(self.__error_info)

        return configuration_data, self.__error_info

    def get_full_config(self) -> tuple:
        """
        @brief Returns the complete configuration dictionary.
        @return A tuple containing:
                - Full config dict as loaded from config.json (dict or None)
                - Error information
        """
        if self.__config_data is None:
            self.__error_info = ErrorManager.get_error_message(
                ErrorManager.ErrorCode.CONFIG_NOT_FOUND,
                "Config data is not loaded.")
            self.__logger.error(self.__error_info)
            return None, self.__error_info

        self.__error_info = ErrorManager.get_error_message(
            ErrorManager.ErrorCode.SUCCESS)
        return self.__config_data, self.__error_info

    def get_base_folder_path(self) -> tuple:
        """
        @brief Returns the base folder path with environment variable override support.
        @return A tuple containing:
                - Resolved base folder path string (str or None)
                - Error information
        @details Checks for DQT_BASE_PATH environment variable first.
                 Falls back to config.json value if env var is not set.
        """
        try:
            env_path = os.environ.get("DQT_BASE_PATH")
            if env_path:
                self.__logger.info(f"Using base path from environment variable: {env_path}")
                self.__error_info = ErrorManager.get_error_message(
                    ErrorManager.ErrorCode.SUCCESS)
                return env_path, self.__error_info

            if not self.__base_folder_path:
                self.__error_info = ErrorManager.get_error_message(
                    ErrorManager.ErrorCode.CONFIG_MISSING_KEY,
                    "base_folder_path is empty or not set.")
                self.__logger.error(self.__error_info)
                return None, self.__error_info

            self.__error_info = ErrorManager.get_error_message(
                ErrorManager.ErrorCode.SUCCESS)
            return self.__base_folder_path, self.__error_info

        except Exception as e:
            self.__error_info = ErrorManager.get_error_message(
                ErrorManager.ErrorCode.UNKNOWN_ERROR,
                f"Exception: {str(e)}")
            self.__logger.error(self.__error_info)
            return None, self.__error_info

    def get_team_ids(self) -> tuple:
        """
        @brief Returns a list of all configured team identifiers.
        @return A tuple containing:
                - List of team ID strings (e.g., ["wp", "se"]) or None
                - Error information
        """
        try:
            team_ids = list(self.__config_data["teams"].keys()) #type:ignore
            self.__error_info = ErrorManager.get_error_message(
                ErrorManager.ErrorCode.SUCCESS)
            return team_ids, self.__error_info
        except Exception as e:
            self.__error_info = ErrorManager.get_error_message(
                ErrorManager.ErrorCode.UNKNOWN_ERROR,
                f"Exception: {str(e)}")
            self.__logger.error(self.__error_info)
            return None, self.__error_info

    def get_team_config(self, team_id: str) -> tuple:
        """
        @brief Returns the configuration dictionary for a specific team.
        @param team_id The team identifier (e.g., "wp" or "se").
        @return A tuple containing:
                - Dictionary containing the team's configuration (dict or None)
                - Error information
        """
        try:
            teams = self.__config_data["teams"] #type:ignore
            if team_id not in teams:
                self.__error_info = ErrorManager.get_error_message(
                    ErrorManager.ErrorCode.INVALID_TEAM_ID,
                    f"Team '{team_id}' not found. Available: {list(teams.keys())}")
                self.__logger.error(self.__error_info)
                return None, self.__error_info

            self.__error_info = ErrorManager.get_error_message(
                ErrorManager.ErrorCode.SUCCESS)
            return teams[team_id], self.__error_info

        except Exception as e:
            self.__error_info = ErrorManager.get_error_message(
                ErrorManager.ErrorCode.UNKNOWN_ERROR,
                f"Exception: {str(e)}")
            self.__logger.error(self.__error_info)
            return None, self.__error_info

    def get_scoring_weights(self) -> tuple:
        """
        @brief Returns the shared scoring weights dictionary.
        @return A tuple containing:
                - Dictionary with weight keys and their float values (dict or None)
                - Error information
        """
        try:
            weights = self.__config_data["common_information"]["scoring_weights"] #type:ignore
            self.__error_info = ErrorManager.get_error_message(
                ErrorManager.ErrorCode.SUCCESS)
            return weights, self.__error_info
        except Exception as e:
            self.__error_info = ErrorManager.get_error_message(
                ErrorManager.ErrorCode.UNKNOWN_ERROR,
                f"Exception: {str(e)}")
            self.__logger.error(self.__error_info)
            return None, self.__error_info

    def get_input_file_path(self, team_id: str) -> tuple:
        """
        @brief Resolves the full absolute path to a team's input CSV file.
        @param team_id The team identifier (e.g., "wp" or "se").
        @return A tuple containing:
                - Absolute file path string (str or None)
                - Error information
        @details Combines: base_folder_path + team.input_dir + team.input_file
        """
        try:
            team_cfg, error = self.get_team_config(team_id)
            if team_cfg is None:
                return None, error

            base, error = self.get_base_folder_path()
            if base is None:
                return None, error

            full_path = os.path.join(base, team_cfg["input_dir"], team_cfg["input_file"])
            self.__error_info = ErrorManager.get_error_message(
                ErrorManager.ErrorCode.SUCCESS)
            return full_path, self.__error_info

        except Exception as e:
            self.__error_info = ErrorManager.get_error_message(
                ErrorManager.ErrorCode.UNKNOWN_ERROR,
                f"Exception: {str(e)}")
            self.__logger.error(self.__error_info)
            return None, self.__error_info

    def get_output_dir_path(self, team_id: str) -> tuple:
        """
        @brief Resolves the full absolute path to a team's output directory.
        @param team_id The team identifier (e.g., "wp" or "se").
        @return A tuple containing:
                - Absolute directory path string (str or None)
                - Error information
        @details Combines: base_folder_path + team.output_dir
        """
        try:
            team_cfg, error = self.get_team_config(team_id)
            if team_cfg is None:
                return None, error

            base, error = self.get_base_folder_path()
            if base is None:
                return None, error

            full_path = os.path.join(base, team_cfg["output_dir"])
            self.__error_info = ErrorManager.get_error_message(
                ErrorManager.ErrorCode.SUCCESS)
            return full_path, self.__error_info

        except Exception as e:
            self.__error_info = ErrorManager.get_error_message(
                ErrorManager.ErrorCode.UNKNOWN_ERROR,
                f"Exception: {str(e)}")
            self.__logger.error(self.__error_info)
            return None, self.__error_info

    def get_output_config(self) -> tuple:
        """
        @brief Returns the output configuration (suffixes, encoding).
        @return A tuple containing:
                - Dictionary with csv_suffix, histogram_suffix, encoding (dict or None)
                - Error information
        """
        try:
            output_cfg = self.__config_data["output"] #type:ignore
            self.__error_info = ErrorManager.get_error_message(
                ErrorManager.ErrorCode.SUCCESS)
            return output_cfg, self.__error_info
        except Exception as e:
            self.__error_info = ErrorManager.get_error_message(
                ErrorManager.ErrorCode.UNKNOWN_ERROR,
                f"Exception: {str(e)}")
            self.__logger.error(self.__error_info)
            return None, self.__error_info

    def get_column_name(self, team_id: str) -> tuple:
        """
        @brief Returns the resolution notes column name for a team.
        @param team_id The team identifier.
        @return A tuple containing:
                - Column name string (str or None)
                - Error information
        """
        try:
            team_cfg, error = self.get_team_config(team_id)
            if team_cfg is None:
                return None, error

            self.__error_info = ErrorManager.get_error_message(
                ErrorManager.ErrorCode.SUCCESS)
            return team_cfg["column_name"], self.__error_info

        except Exception as e:
            self.__error_info = ErrorManager.get_error_message(
                ErrorManager.ErrorCode.UNKNOWN_ERROR,
                f"Exception: {str(e)}")
            self.__logger.error(self.__error_info)
            return None, self.__error_info

    def get_incident_column(self, team_id: str) -> tuple:
        """
        @brief Returns the incident number column name for a team.
        @param team_id The team identifier.
        @return A tuple containing:
                - Column name string (str or None)
                - Error information
        """
        try:
            team_cfg, error = self.get_team_config(team_id)
            if team_cfg is None:
                return None, error

            self.__error_info = ErrorManager.get_error_message(
                ErrorManager.ErrorCode.SUCCESS)
            return team_cfg["incident_column"], self.__error_info

        except Exception as e:
            self.__error_info = ErrorManager.get_error_message(
                ErrorManager.ErrorCode.UNKNOWN_ERROR,
                f"Exception: {str(e)}")
            self.__logger.error(self.__error_info)
            return None, self.__error_info

    def get_resolved_by_column(self, team_id: str) -> tuple:
        """
        @brief Returns the 'Resolved by' column name for a team.
        @param team_id The team identifier.
        @return A tuple containing:
                - Column name string (str or None)
                - Error information
        """
        try:
            team_cfg, error = self.get_team_config(team_id)
            if team_cfg is None:
                return None, error

            self.__error_info = ErrorManager.get_error_message(
                ErrorManager.ErrorCode.SUCCESS)
            return team_cfg["resolved_by_column"], self.__error_info

        except Exception as e:
            self.__error_info = ErrorManager.get_error_message(
                ErrorManager.ErrorCode.UNKNOWN_ERROR,
                f"Exception: {str(e)}")
            self.__logger.error(self.__error_info)
            return None, self.__error_info

    def is_reopen_check_enabled(self, team_id: str) -> tuple:
        """
        @brief Checks if reopen info checking is enabled for a team.
        @param team_id The team identifier.
        @return A tuple containing:
                - Boolean value (True/False or None on error)
                - Error information
        """
        try:
            team_cfg, error = self.get_team_config(team_id)
            if team_cfg is None:
                return None, error

            self.__error_info = ErrorManager.get_error_message(
                ErrorManager.ErrorCode.SUCCESS)
            return team_cfg["check_reopen_info"], self.__error_info

        except Exception as e:
            self.__error_info = ErrorManager.get_error_message(
                ErrorManager.ErrorCode.UNKNOWN_ERROR,
                f"Exception: {str(e)}")
            self.__logger.error(self.__error_info)
            return None, self.__error_info

    def get_logging_config(self) -> tuple:
        """
        @brief Returns the logging configuration section.
        @return A tuple containing:
                - Dictionary with logging settings (dict or None)
                - Error information
        """
        try:
            log_cfg = self.__config_data["logging"] #type:ignore
            self.__error_info = ErrorManager.get_error_message(
                ErrorManager.ErrorCode.SUCCESS)
            return log_cfg, self.__error_info
        except Exception as e:
            self.__error_info = ErrorManager.get_error_message(
                ErrorManager.ErrorCode.UNKNOWN_ERROR,
                f"Exception: {str(e)}")
            self.__logger.error(self.__error_info)
            return None, self.__error_info
        
    def is_team_enabled(self, team_id: str) -> tuple:
        """
        @brief Check if a team is enabled for processing.
        @param team_id The team identifier (e.g., "wp" or "se").
        @return A tuple containing:
                - Boolean indicating if team is enabled (bool or None)
                - Error information
        @details
        Reads the 'enabled' flag from team config.
        Defaults to True if the flag is missing (backward compatibility).
        """
        try:
            team_cfg, error = self.get_team_config(team_id)
            if team_cfg is None:
                return None, error

            # Default to True if 'enabled' key is missing
            is_enabled = team_cfg.get("enabled", True)

            self.__error_info = ErrorManager.get_error_message(
                ErrorManager.ErrorCode.SUCCESS)
            return is_enabled, self.__error_info

        except Exception as e:
            self.__error_info = ErrorManager.get_error_message(
                ErrorManager.ErrorCode.UNKNOWN_ERROR,
                f"Exception: {str(e)}")
            self.__logger.error(self.__error_info)
            return None, self.__error_info

    def set_team_input_file(self, team_id: str, filename: str) -> tuple:
        """
        @brief Temporarily overrides the input filename for a team in memory.
        @param team_id The team identifier (e.g., "wp" or "se").
        @param filename The new input filename to use.
        @return A tuple containing:
                - Boolean indicating success (bool or None)
                - Error information
        @details
        Updates only the in-memory config — does NOT write to config.json.
        Used by the backend service when a user uploads a custom file.
        """
        try:
            team_cfg, error = self.get_team_config(team_id)
            if team_cfg is None:
                return None, error

            team_cfg["input_file"] = filename

            self.__logger.info(
                f"Input file overridden for team '{team_id}': {filename}")
            self.__error_info = ErrorManager.get_error_message(
                ErrorManager.ErrorCode.SUCCESS)
            return True, self.__error_info

        except Exception as e:
            self.__error_info = ErrorManager.get_error_message(
                ErrorManager.ErrorCode.UNKNOWN_ERROR,
                f"Exception: {str(e)}")
            self.__logger.error(self.__error_info)
            return None, self.__error_info

    def update_config_file(self, updated_config: dict) -> tuple:
        """
        @brief Writes updated configuration data to config.json.
        @param updated_config The full config dictionary to write.
        @return A tuple containing:
                - Boolean indicating success (bool or None)
                - Error information
        @details
        Overwrites the entire config.json file with the provided dict.
        Also updates the in-memory config data.
        Used by the frontend config editor to persist changes.
        """
        try:
            with open(self.__config_file_path, "w", encoding="utf-8") as f:
                json.dump(updated_config, f, indent=4, ensure_ascii=False)

            # Update in-memory config
            self.__config_data = updated_config

            self.__logger.info("Configuration file updated successfully")
            self.__error_info = ErrorManager.get_error_message(
                ErrorManager.ErrorCode.SUCCESS)
            return True, self.__error_info

        except Exception as e:
            self.__error_info = ErrorManager.get_error_message(
                ErrorManager.ErrorCode.FILE_WRITE_ERROR,
                f"Exception: {str(e)}")
            self.__logger.error(self.__error_info)
            return None, self.__error_info

    def add_team(self, team_id: str, team_config: dict) -> tuple:
        """
        @brief Adds a new team to config.json and in-memory config.
        @param team_id The new team identifier (e.g., "new_team").
        @param team_config Dictionary with team configuration fields.
        @return A tuple containing:
                - Boolean indicating success (bool or None)
                - Error information
        @details
        Validates that team_id doesn't already exist, adds the team
        to both in-memory config and config.json file.
        """
        try:
            # Check if team already exists
            teams = self.__config_data["teams"]  # type:ignore
            if team_id in teams:
                self.__error_info = ErrorManager.get_error_message(
                    ErrorManager.ErrorCode.INVALID_INPUT,
                    f"Team '{team_id}' already exists.")
                self.__logger.error(self.__error_info)
                return None, self.__error_info

            # Add team to in-memory config
            teams[team_id] = team_config

            # Persist to file
            success, error = self.update_config_file(self.__config_data) #type:ignore
            if success is None:
                # Rollback in-memory change
                del teams[team_id]
                return None, error

            self.__logger.info(f"New team added: {team_id}")
            self.__error_info = ErrorManager.get_error_message(
                ErrorManager.ErrorCode.SUCCESS)
            return True, self.__error_info

        except Exception as e:
            self.__error_info = ErrorManager.get_error_message(
                ErrorManager.ErrorCode.UNKNOWN_ERROR,
                f"Exception: {str(e)}")
            self.__logger.error(self.__error_info)
            return None, self.__error_info