@echo off
echo Killing any existing process on port 8742...
for /f "tokens=5" %%a in ('netstat -ano ^| findstr :8742 2^>nul') do (
    taskkill /PID %%a /F >nul 2>&1
)
timeout /t 1 >nul

set "BACKEND_PY=python"
if exist "%~dp0aria-backend\.venv\Scripts\python.exe" (
    "%~dp0aria-backend\.venv\Scripts\python.exe" --version >nul 2>&1
    if not errorlevel 1 (
        set "BACKEND_PY=%~dp0aria-backend\.venv\Scripts\python.exe"
    )
)

echo Starting ARIA Backend...
start "ARIA Backend" cmd /k "cd /d %~dp0aria-backend && \"%BACKEND_PY%\" main.py"

echo Waiting for backend to bind...
timeout /t 5 >nul

echo Starting ARIA Desktop...
start "ARIA Desktop" cmd /k "cd /d %~dp0aria-desktop && npm run dev:electron"
