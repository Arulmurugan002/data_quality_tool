@echo off
REM ================================================================
REM  start.bat — Start the Data Quality Tool application
REM ================================================================
REM  What it does:
REM    1. Checks setup has been completed (venv + frontend build)
REM    2. Activates the Python virtual environment
REM    3. Starts FastAPI server in the background
REM    4. Saves the process ID to dqt_server.pid
REM    5. Waits 3 seconds then opens browser
REM    6. Shows live server logs in the console
REM
REM  Usage: Double-click this file
REM  To stop: Double-click stop.bat or press Ctrl+C
REM ================================================================

title DQT - Data Quality Tool

echo.
echo  ============================================================
echo   Data Quality Tool - Starting...
echo  ============================================================
echo.

REM ----------------------------------------------------------------
REM  Step 1: Check if setup has been run
REM ----------------------------------------------------------------
if not exist ".\venv\Scripts\python.exe" (
    echo.
    echo  ERROR: Virtual environment not found!
    echo  Please run setup.bat first.
    echo.
    pause
    exit /b 1
)

if not exist ".\frontend\dist\index.html" (
    echo.
    echo  ERROR: Frontend build not found!
    echo  Please run setup.bat first.
    echo.
    pause
    exit /b 1
)

REM ----------------------------------------------------------------
REM  Step 2: Check if server is already running
REM ----------------------------------------------------------------
if exist ".\dqt_server.pid" (
    set /p OLD_PID=<.\dqt_server.pid
    tasklist /FI "PID eq %OLD_PID%" 2>nul | find "%OLD_PID%" >nul
    if %ERRORLEVEL% equ 0 (
        echo.
        echo  Server is already running! (PID: %OLD_PID%)
        echo  Opening browser...
        echo.
        start http://localhost:8000
        pause
        exit /b 0
    ) else (
        del ".\dqt_server.pid" >nul 2>&1
    )
)

REM ----------------------------------------------------------------
REM  Step 3: Activate virtual environment
REM ----------------------------------------------------------------
echo  [1/3] Activating virtual environment...
call .\venv\Scripts\activate.bat
echo  Virtual environment activated.
echo.

REM ----------------------------------------------------------------
REM  Step 4: Start FastAPI server in background + capture PID
REM ----------------------------------------------------------------
echo  [2/3] Starting FastAPI server...
echo.

REM Start server in a new minimized window and capture PID
start /min "DQT-Server" cmd /c ".\venv\Scripts\python.exe -m uvicorn backend.app:app --host 0.0.0.0 --port 8000 & echo STOPPED"

REM Wait a moment for the process to start
timeout /t 2 /nobreak >nul

REM Find the PID of the uvicorn process
for /f "tokens=2" %%a in ('tasklist /FI "WINDOWTITLE eq DQT-Server" /FO LIST 2^>nul ^| find "PID:"') do (
    set SERVER_PID=%%a
)

REM Alternative: find by python uvicorn process
if not defined SERVER_PID (
    for /f "tokens=2 delims=," %%a in ('tasklist /FI "IMAGENAME eq python.exe" /FO CSV /NH 2^>nul') do (
        set SERVER_PID=%%~a
    )
)

REM Save PID to file
if defined SERVER_PID (
    echo %SERVER_PID%> .\dqt_server.pid
    echo  Server started! [PID: %SERVER_PID%]
)
echo.

REM ----------------------------------------------------------------
REM  Step 5: Open browser after short delay
REM ----------------------------------------------------------------
echo  [3/3] Opening browser...
timeout /t 3 /nobreak >nul
start http://localhost:8000

REM ----------------------------------------------------------------
REM  Ready!
REM ----------------------------------------------------------------
echo.
echo  ============================================================
echo   Data Quality Tool is RUNNING!
echo  ============================================================
echo.
echo   URL:   http://localhost:8000
echo.
echo   To stop the server:
echo     Press any key in this window
echo.
echo  ============================================================
echo.
echo  Press any key to STOP the server...
pause >nul

REM ----------------------------------------------------------------
REM  User pressed a key — stop the server
REM ----------------------------------------------------------------
echo.
echo  Stopping server...
if exist ".\dqt_server.pid" (
    set /p KILL_PID=<.\dqt_server.pid
    taskkill /PID %KILL_PID% /T /F >nul 2>&1
    del ".\dqt_server.pid" >nul 2>&1
)

REM Kill any remaining uvicorn processes on port 8000
for /f "tokens=5" %%a in ('netstat -aon ^| find ":8000" ^| find "LISTENING"') do (
    taskkill /PID %%a /T /F >nul 2>&1
)

echo  Server stopped.
echo.
pause