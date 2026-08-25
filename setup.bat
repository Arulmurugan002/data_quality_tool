@echo off
REM ================================================================
REM  setup.bat - First-time setup for Data Quality Tool
REM ================================================================

title DQT Setup

echo.
echo  ============================================================
echo   Data Quality Tool - First-Time Setup
echo  ============================================================
echo.

REM ----------------------------------------------------------------
REM  Store project directory
REM ----------------------------------------------------------------
set "PROJECT_DIR=%~dp0"
set "VENV_PYTHON=%PROJECT_DIR%venv\Scripts\python.exe"
set "VENV_PIP=%PROJECT_DIR%venv\Scripts\pip.exe"
set "VENV_UV=%PROJECT_DIR%venv\Scripts\uv.exe"

cd /d "%PROJECT_DIR%"

REM ----------------------------------------------------------------
REM  Step 1: Check Python
REM ----------------------------------------------------------------
echo  [1/6] Checking Python installation...
python --version >nul 2>&1
if %ERRORLEVEL% neq 0 (
    echo  ERROR: Python is not installed or not in PATH.
    goto :FAILED
)
for /f "tokens=*" %%i in ('python --version 2^>^&1') do echo  Found: %%i
echo.

REM ----------------------------------------------------------------
REM  Step 2: Check Node.js
REM ----------------------------------------------------------------
echo  [2/6] Checking Node.js installation...
node --version >nul 2>&1
if %ERRORLEVEL% neq 0 (
    echo  ERROR: Node.js is not installed or not in PATH.
    goto :FAILED
)
for /f "tokens=*" %%i in ('node --version 2^>^&1') do echo  Found Node.js: %%i
for /f "tokens=*" %%i in ('npm --version 2^>^&1') do echo  Found npm: %%i
echo.

REM ----------------------------------------------------------------
REM  Step 3: Create venv
REM ----------------------------------------------------------------
echo  [3/6] Creating Python virtual environment...
if exist "%VENV_PYTHON%" (
    echo  Virtual environment already exists. Skipping.
) else (
    python -m venv "%PROJECT_DIR%venv"
    if not exist "%VENV_PYTHON%" (
        echo  ERROR: Failed to create virtual environment.
        goto :FAILED
    )
    echo  Created venv.
)
echo.

REM ----------------------------------------------------------------
REM  Step 4: Install uv
REM ----------------------------------------------------------------
echo  [4/6] Installing uv package manager...
echo  Running pip install uv...
"%VENV_PIP%" install uv --quiet --disable-pip-version-check
echo  pip install uv completed.

if exist "%VENV_UV%" (
    echo  uv installed successfully.
) else (
    echo  uv not found. Will use pip for dependencies.
)
echo.

REM ----------------------------------------------------------------
REM  Step 5: Install Python dependencies
REM ----------------------------------------------------------------
echo  [5/6] Installing Python dependencies...
echo  This may take a few minutes...
echo.

if exist "%VENV_UV%" (
    echo  Using uv...
    "%VENV_UV%" pip install -r "%PROJECT_DIR%requirements.txt" --python "%VENV_PYTHON%"
    if %ERRORLEVEL% neq 0 (
        echo  uv failed. Retrying with pip...
        "%VENV_PIP%" install -r "%PROJECT_DIR%requirements.txt"
        if %ERRORLEVEL% neq 0 (
            echo  ERROR: Failed to install Python dependencies.
            goto :FAILED
        )
    )
) else (
    echo  Using pip...
    "%VENV_PIP%" install -r "%PROJECT_DIR%requirements.txt"
    if %ERRORLEVEL% neq 0 (
        echo  ERROR: Failed to install Python dependencies.
        goto :FAILED
    )
)
echo.
echo  Python dependencies installed!
echo.

REM ----------------------------------------------------------------
REM  Step 6: Frontend
REM ----------------------------------------------------------------
echo  [6/6] Installing Node.js dependencies and building frontend...
echo.

if not exist "%PROJECT_DIR%frontend\package.json" (
    echo  ERROR: frontend\package.json not found!
    goto :FAILED
)

cd /d "%PROJECT_DIR%frontend"

if not exist "node_modules\" (
    echo  Running npm install...
    cmd /c "npm install"
    echo  npm install completed.
) else (
    echo  Node modules exist. Skipping npm install.
)

echo.
echo  Building React frontend...
cmd /c "npm run build"
echo  npm run build completed.

cd /d "%PROJECT_DIR%"

if not exist "%PROJECT_DIR%frontend\dist\index.html" (
    echo  ERROR: frontend\dist\index.html not found after build!
    goto :FAILED
)

echo  Frontend built successfully!
echo.

REM ----------------------------------------------------------------
REM  SUCCESS
REM ----------------------------------------------------------------
echo.
echo  ============================================================
echo   Setup Complete!
echo  ============================================================
echo.
echo   Double-click start.bat to run the application.
echo   App will be at: http://localhost:8000
echo.
echo  ============================================================
echo.
echo  Press any key to close this window...
pause >nul
goto :EOF

REM ----------------------------------------------------------------
REM  FAILURE HANDLER
REM ----------------------------------------------------------------
:FAILED
echo.
echo  ============================================================
echo   SETUP FAILED - See error above
echo  ============================================================
echo.
echo  Press any key to close this window...
pause >nul
goto :EOF