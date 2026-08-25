"""
file_manager.py
===============
Handles all file I/O operations for the DQT application.
Reads input files (.csv or .xlsx), writes output .xlsx files with
auto-filter, styled headers, and conditional formatting.
Uses xlsxwriter for fast output writing.
Fully independent — receives ConfigManager instance via constructor injection.

Usage:
    from src.file_manager import FileManager

    fm = FileManager(config_manager)
    df, error = fm.read_input_file("wp")
    output_path, error = fm.write_output_file("wp", results_df)
"""

import os
import pandas as pd

from src.error_manager import ErrorManager
from src.log_manager import LogManager

class FileManager:
    """
    @brief Manages all file I/O operations for the DQT application.
    @details Handles reading input files (.csv/.xlsx), writing output .xlsx
             files with auto-filter, styled headers, frozen panes, and
             conditional formatting. Uses xlsxwriter engine for fast writing.
             Receives configuration via constructor injection (loosely coupled).
    """

    # Supported input file extensions
    _SUPPORTED_EXTENSIONS = {".csv", ".xlsx", ".xls"}

    def __init__(self, config_manager) -> None:
        """
        @brief Initialize the FileManager with a ConfigManager instance.
        @param config_manager An instance of ConfigManager for resolving file paths.
        @return None
        @details
        Stores reference to config_manager for path resolution.
        Initializes logger and error state.
        """
        self.__logger = LogManager.get_logger(os.path.basename(__file__))
        self.__error_info = ErrorManager.get_error_message(
            ErrorManager.ErrorCode.SUCCESS)
        self.__config_manager = config_manager
        self.__logger.info("FileManager initialized")

    def read_input_file(self, team_id: str) -> tuple:
        """
        @brief Reads the input file (.csv or .xlsx) for a given team.
        @param team_id The team identifier (e.g., "wp" or "se").
        @return A tuple containing:
                - pandas DataFrame with the file data (DataFrame or None)
                - Error information
        @details
        Resolves the full file path from ConfigManager, auto-detects
        file format based on extension, checks if the file exists,
        reads it with proper encoding, and returns the DataFrame.
        Supports .csv, .xlsx, and .xls formats.
        """
        try:
            # Resolve input file path from config
            file_path, error = self.__config_manager.get_input_file_path(team_id)
            if file_path is None:
                return None, error

            # Check if file exists
            if not os.path.exists(file_path):
                self.__error_info = ErrorManager.get_error_message(
                    ErrorManager.ErrorCode.FILE_NOT_FOUND,
                    f"Input file not found at: {file_path}")
                self.__logger.error(self.__error_info)
                return None, self.__error_info

            # Check if file is readable
            if not os.access(file_path, os.R_OK):
                self.__error_info = ErrorManager.get_error_message(
                    ErrorManager.ErrorCode.FILE_READ_ERROR,
                    f"File is not readable: {file_path}")
                self.__logger.error(self.__error_info)
                return None, self.__error_info

            # Detect file format
            file_extension = os.path.splitext(file_path)[1].lower()

            if file_extension not in self._SUPPORTED_EXTENSIONS:
                self.__error_info = ErrorManager.get_error_message(
                    ErrorManager.ErrorCode.UNSUPPORTED_FILE_FORMAT,
                    f"Unsupported file format: '{file_extension}'. "
                    f"Supported: {self._SUPPORTED_EXTENSIONS}")
                self.__logger.error(self.__error_info)
                return None, self.__error_info

            # Get output config for encoding
            output_cfg, error = self.__config_manager.get_output_config()
            encoding = output_cfg["encoding"] if output_cfg else "utf-8"

            # Read file based on extension
            df = self.__read_by_extension(file_path, file_extension, encoding)

            # Check if DataFrame is empty
            if df.empty:
                self.__error_info = ErrorManager.get_error_message(
                    ErrorManager.ErrorCode.EMPTY_DATAFRAME,
                    f"Input file is empty: {file_path}")
                self.__logger.warning(self.__error_info)
                return None, self.__error_info

            self.__logger.info(
                f"Successfully read file: {file_path} | "
                f"Format: {file_extension} | "
                f"Rows: {len(df)} | Columns: {len(df.columns)}")
            self.__error_info = ErrorManager.get_error_message(
                ErrorManager.ErrorCode.SUCCESS)
            return df, self.__error_info

        except pd.errors.EmptyDataError as e:
            self.__error_info = ErrorManager.get_error_message(
                ErrorManager.ErrorCode.EMPTY_DATAFRAME,
                f"File has no data: {str(e)}")
            self.__logger.error(self.__error_info)
            return None, self.__error_info

        except UnicodeDecodeError as e:
            self.__error_info = ErrorManager.get_error_message(
                ErrorManager.ErrorCode.ENCODING_ERROR,
                f"Encoding error reading file: {str(e)}")
            self.__logger.error(self.__error_info)
            return None, self.__error_info

        except Exception as e:
            self.__error_info = ErrorManager.get_error_message(
                ErrorManager.ErrorCode.FILE_READ_ERROR,
                f"Exception: {str(e)}")
            self.__logger.error(self.__error_info)
            return None, self.__error_info

    def __read_by_extension(self, file_path: str, extension: str,
                            encoding: str) -> pd.DataFrame:
        """
        @brief Read file based on its extension.
        @param file_path The full path to the input file.
        @param extension The file extension (e.g., ".csv", ".xlsx").
        @param encoding The encoding to use for CSV files.
        @return pandas DataFrame with the file data.
        @details
        Routes to pd.read_csv for .csv files and pd.read_excel for
        .xlsx/.xls files. CSV files use encoding_errors='ignore' to
        handle mojibake characters gracefully.
        """
        if extension == ".csv":
            return pd.read_csv(
                file_path,
                encoding=encoding,
                encoding_errors='ignore',
            )
        else:
            # .xlsx and .xls — openpyxl handles reading
            return pd.read_excel(file_path)

    def validate_required_columns(self, team_id: str, df: pd.DataFrame) -> tuple:
        """
        @brief Validates that all required columns exist in the DataFrame.
        @param team_id The team identifier (e.g., "wp" or "se").
        @param df The pandas DataFrame to validate.
        @return A tuple containing:
                - Boolean indicating validation success (True/False)
                - Error information
        @details
        Checks for the presence of the resolution notes column, incident
        column, and resolved by column as defined in config for the team.
        """
        try:
            # Get required column names from config
            column_name, error = self.__config_manager.get_column_name(team_id)
            if column_name is None:
                return False, error

            incident_col, error = self.__config_manager.get_incident_column(team_id)
            if incident_col is None:
                return False, error

            resolved_by_col, error = self.__config_manager.get_resolved_by_column(team_id)
            if resolved_by_col is None:
                return False, error

            # Check each required column
            required_columns = {
                "column_name": column_name,
                "incident_column": incident_col,
                "resolved_by_column": resolved_by_col,
            }

            missing_columns = []
            for key, col_name in required_columns.items():
                if col_name not in df.columns:
                    missing_columns.append(col_name)

            if missing_columns:
                self.__error_info = ErrorManager.get_error_message(
                    ErrorManager.ErrorCode.MISSING_COLUMN,
                    f"Missing columns: {missing_columns} | "
                    f"Available: {list(df.columns)}")
                self.__logger.error(self.__error_info)
                return False, self.__error_info

            self.__logger.info(f"All required columns present for team: {team_id}")
            self.__error_info = ErrorManager.get_error_message(
                ErrorManager.ErrorCode.SUCCESS)
            return True, self.__error_info

        except Exception as e:
            self.__error_info = ErrorManager.get_error_message(
                ErrorManager.ErrorCode.UNKNOWN_ERROR,
                f"Exception: {str(e)}")
            self.__logger.error(self.__error_info)
            return False, self.__error_info

    def create_output_directory(self, team_id: str) -> tuple:
        """
        @brief Creates the output directory for a team if it doesn't exist.
        @param team_id The team identifier (e.g., "wp" or "se").
        @return A tuple containing:
                - The output directory path string (str or None)
                - Error information
        @details
        Resolves output directory path from ConfigManager and creates
        it using os.makedirs with exist_ok=True.
        """
        try:
            output_dir, error = self.__config_manager.get_output_dir_path(team_id)
            if output_dir is None:
                return None, error

            os.makedirs(output_dir, exist_ok=True)

            self.__logger.info(f"Output directory ready: {output_dir}")
            self.__error_info = ErrorManager.get_error_message(
                ErrorManager.ErrorCode.SUCCESS)
            return output_dir, self.__error_info

        except OSError as e:
            self.__error_info = ErrorManager.get_error_message(
                ErrorManager.ErrorCode.DIRECTORY_CREATION_FAILED,
                f"Failed to create directory: {str(e)}")
            self.__logger.error(self.__error_info)
            return None, self.__error_info

        except Exception as e:
            self.__error_info = ErrorManager.get_error_message(
                ErrorManager.ErrorCode.UNKNOWN_ERROR,
                f"Exception: {str(e)}")
            self.__logger.error(self.__error_info)
            return None, self.__error_info

    def write_output_file(self, team_id: str, df: pd.DataFrame) -> tuple:
        """
        @brief Writes the results DataFrame to an output .xlsx file with formatting.
        @param team_id The team identifier (e.g., "wp" or "se").
        @param df The pandas DataFrame containing assessment results.
        @return A tuple containing:
                - The output file path string (str or None)
                - Error information
        @details
        Creates the output directory if needed, constructs the output
        filename using the team's input filename + configured suffix,
        writes the DataFrame to .xlsx format using xlsxwriter engine with:
        - Auto-filter on all columns
        - Bold styled header row with background color
        - Frozen top row (header stays visible while scrolling)
        - Conditional color formatting on quality_rating column
        - Auto-adjusted column widths
        """
        try:
            # Ensure output directory exists
            output_dir, error = self.create_output_directory(team_id)
            if output_dir is None:
                return None, error

            # Get team config for input filename
            team_cfg, error = self.__config_manager.get_team_config(team_id)
            if team_cfg is None:
                return None, error

            # Get output config for suffix
            output_cfg, error = self.__config_manager.get_output_config()
            if output_cfg is None:
                return None, error

            # Construct output filename: input_name + suffix + .xlsx
            input_filename = os.path.splitext(team_cfg["input_file"])[0]
            output_suffix = output_cfg["output_suffix"]
            output_filename = f"{input_filename}{output_suffix}.xlsx"
            output_path = os.path.join(output_dir, output_filename)

            # Write to .xlsx with full formatting
            self.__write_xlsx_formatted(df, output_path)

            self.__logger.info(
                f"Output file written: {output_path} | "
                f"Rows: {len(df)} | Columns: {len(df.columns)}")
            self.__error_info = ErrorManager.get_error_message(
                ErrorManager.ErrorCode.SUCCESS)
            return output_path, self.__error_info

        except PermissionError as e:
            self.__error_info = ErrorManager.get_error_message(
                ErrorManager.ErrorCode.FILE_WRITE_ERROR,
                f"Permission denied writing file: {str(e)}")
            self.__logger.error(self.__error_info)
            return None, self.__error_info

        except Exception as e:
            self.__error_info = ErrorManager.get_error_message(
                ErrorManager.ErrorCode.FILE_WRITE_ERROR,
                f"Exception: {str(e)}")
            self.__logger.error(self.__error_info)
            return None, self.__error_info

    def __write_xlsx_formatted(self, df: pd.DataFrame,
                               output_path: str) -> None:
        """
        @brief Write DataFrame to .xlsx with full formatting using xlsxwriter.
        @param df The pandas DataFrame to write.
        @param output_path The full path for the output .xlsx file.
        @return None
        @details
        Uses xlsxwriter engine for fast writing with rich formatting:
        1. Auto-filter on all columns
        2. Bold header row with dark blue background and white text
        3. Freeze top row (row 1 stays visible while scrolling)
        4. Conditional formatting on quality_rating column:
           - Rating 1 (Very Poor): Red background
           - Rating 2 (Poor): Orange background
           - Rating 3 (Fair): Yellow background
           - Rating 4 (Good): Light green background
           - Rating 5 (Excellent): Dark green background
        5. Auto-adjusted column widths (capped at 50 characters)
        6. Text wrap on 'Resolution notes' and 'issues' columns
        """
        with pd.ExcelWriter(output_path, engine='xlsxwriter') as writer:
            df.to_excel(writer, index=False, sheet_name='Assessment Results')

            # Access workbook and worksheet
            workbook = writer.book
            worksheet = writer.sheets['Assessment Results']

            num_rows = len(df)
            num_cols = len(df.columns)

            # -----------------------------------------------------------------
            # 1. Header format — bold, white text, dark blue background
            # -----------------------------------------------------------------
            header_format = workbook.add_format({
                'bold': True,
                'font_color': '#FFFFFF',
                'bg_color': '#1F4E79',
                'border': 1,
                'border_color': '#000000',
                'text_wrap': True,
                'valign': 'vcenter',
                'align': 'center',
                'font_size': 11,
            })

            # Write header row with formatting
            for col_idx, col_name in enumerate(df.columns):
                worksheet.write(0, col_idx, col_name, header_format)

            # -----------------------------------------------------------------
            # 2. Auto-filter on all columns
            # -----------------------------------------------------------------
            worksheet.autofilter(0, 0, num_rows, num_cols - 1)

            # -----------------------------------------------------------------
            # 3. Freeze top row
            # -----------------------------------------------------------------
            worksheet.freeze_panes(1, 0)

            # -----------------------------------------------------------------
            # 4. Conditional formatting on quality_rating column
            # -----------------------------------------------------------------
            if 'quality_rating' in df.columns:
                rating_col_idx = df.columns.get_loc('quality_rating')

                # Rating 1 — Very Poor (Red)
                rating_1_format = workbook.add_format({
                    'bg_color': '#FFCDD2',
                    'font_color': '#B71C1C',
                    'bold': True,
                })
                worksheet.conditional_format(
                    1, rating_col_idx, num_rows, rating_col_idx,
                    {
                        'type': 'cell',
                        'criteria': '==',
                        'value': 1,
                        'format': rating_1_format,
                    }
                )

                # Rating 2 — Poor (Orange)
                rating_2_format = workbook.add_format({
                    'bg_color': '#FFE0B2',
                    'font_color': '#E65100',
                    'bold': True,
                })
                worksheet.conditional_format(
                    1, rating_col_idx, num_rows, rating_col_idx,
                    {
                        'type': 'cell',
                        'criteria': '==',
                        'value': 2,
                        'format': rating_2_format,
                    }
                )

                # Rating 3 — Fair (Yellow)
                rating_3_format = workbook.add_format({
                    'bg_color': '#FFF9C4',
                    'font_color': '#F57F17',
                    'bold': True,
                })
                worksheet.conditional_format(
                    1, rating_col_idx, num_rows, rating_col_idx,
                    {
                        'type': 'cell',
                        'criteria': '==',
                        'value': 3,
                        'format': rating_3_format,
                    }
                )

                # Rating 4 — Good (Light Green)
                rating_4_format = workbook.add_format({
                    'bg_color': '#C8E6C9',
                    'font_color': '#2E7D32',
                    'bold': True,
                })
                worksheet.conditional_format(
                    1, rating_col_idx, num_rows, rating_col_idx,
                    {
                        'type': 'cell',
                        'criteria': '==',
                        'value': 4,
                        'format': rating_4_format,
                    }
                )

                # Rating 5 — Excellent (Dark Green)
                rating_5_format = workbook.add_format({
                    'bg_color': '#A5D6A7',
                    'font_color': '#1B5E20',
                    'bold': True,
                })
                worksheet.conditional_format(
                    1, rating_col_idx, num_rows, rating_col_idx,
                    {
                        'type': 'cell',
                        'criteria': '==',
                        'value': 5,
                        'format': rating_5_format,
                    }
                )

            # -----------------------------------------------------------------
            # 5. Conditional formatting on needs_improvement column
            # -----------------------------------------------------------------
            if 'needs_improvement' in df.columns:
                needs_col_idx = df.columns.get_loc('needs_improvement')

                needs_true_format = workbook.add_format({
                    'bg_color': '#FFCDD2',
                    'font_color': '#B71C1C',
                })
                worksheet.conditional_format(
                    1, needs_col_idx, num_rows, needs_col_idx,
                    {
                        'type': 'text',
                        'criteria': 'containing',
                        'value': 'True',
                        'format': needs_true_format,
                    }
                )

                needs_false_format = workbook.add_format({
                    'bg_color': '#C8E6C9',
                    'font_color': '#2E7D32',
                })
                worksheet.conditional_format(
                    1, needs_col_idx, num_rows, needs_col_idx,
                    {
                        'type': 'text',
                        'criteria': 'containing',
                        'value': 'False',
                        'format': needs_false_format,
                    }
                )

            # -----------------------------------------------------------------
            # 6. Text wrap format for long text columns
            # -----------------------------------------------------------------
            wrap_format = workbook.add_format({
                'text_wrap': True,
                'valign': 'top',
            })

            wrap_columns = {'Resolution notes', 'issues'}
            for col_name in wrap_columns:
                if col_name in df.columns:
                    col_idx = df.columns.get_loc(col_name)
                    worksheet.set_column(col_idx, col_idx, 50, wrap_format)

            # -----------------------------------------------------------------
            # 7. Auto-adjust column widths
            # -----------------------------------------------------------------
            for col_idx, col_name in enumerate(df.columns):
                # Skip columns already set with wrap format
                if col_name in wrap_columns:
                    continue

                # Calculate max width from header and data (sample first 100 rows)
                max_length = len(str(col_name))
                for value in df.iloc[:100, col_idx]:
                    if value is not None:
                        cell_length = len(str(value))
                        if cell_length > max_length:
                            max_length = cell_length

                # Cap width at 30 characters, add padding
                adjusted_width = min(max_length + 3, 30)
                worksheet.set_column(col_idx, col_idx, adjusted_width)

            # -----------------------------------------------------------------
            # 8. Set default row height for data rows
            # -----------------------------------------------------------------
            worksheet.set_default_row(18)

    def save_histogram(self, team_id: str, fig) -> tuple:
        """
        @brief Saves a matplotlib figure as a histogram image file.
        @param team_id The team identifier (e.g., "wp" or "se").
        @param fig The matplotlib figure object to save.
        @return A tuple containing:
                - The output image path string (str or None)
                - Error information
        @details
        Creates the output directory if needed, constructs the output
        filename using the team's input filename + histogram suffix,
        and saves the figure as a PNG image.
        """
        try:
            # Ensure output directory exists
            output_dir, error = self.create_output_directory(team_id)
            if output_dir is None:
                return None, error

            # Get team config for input filename
            team_cfg, error = self.__config_manager.get_team_config(team_id)
            if team_cfg is None:
                return None, error

            # Get output config for suffix
            output_cfg, error = self.__config_manager.get_output_config()
            if output_cfg is None:
                return None, error

            # Construct output filename: input_name + histogram_suffix + .png
            input_filename = os.path.splitext(team_cfg["input_file"])[0]
            histogram_suffix = output_cfg["histogram_suffix"]
            output_filename = f"{input_filename}{histogram_suffix}.png"
            output_path = os.path.join(output_dir, output_filename)

            # Save figure
            fig.savefig(output_path, dpi=300, bbox_inches="tight")

            self.__logger.info(f"Histogram saved: {output_path}")
            self.__error_info = ErrorManager.get_error_message(
                ErrorManager.ErrorCode.SUCCESS)
            return output_path, self.__error_info

        except PermissionError as e:
            self.__error_info = ErrorManager.get_error_message(
                ErrorManager.ErrorCode.HISTOGRAM_SAVE_FAILED,
                f"Permission denied saving histogram: {str(e)}")
            self.__logger.error(self.__error_info)
            return None, self.__error_info

        except Exception as e:
            self.__error_info = ErrorManager.get_error_message(
                ErrorManager.ErrorCode.HISTOGRAM_SAVE_FAILED,
                f"Exception: {str(e)}")
            self.__logger.error(self.__error_info)
            return None, self.__error_info