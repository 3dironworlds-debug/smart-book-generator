@echo off
setlocal
cd /d "%~dp0"
where py >nul 2>&1
if not errorlevel 1 (
    echo Open http://127.0.0.1:5500/ in your browser.
    py -3 -m http.server 5500 --bind 127.0.0.1
    exit /b
)
where python >nul 2>&1
if not errorlevel 1 (
    echo Open http://127.0.0.1:5500/ in your browser.
    python -m http.server 5500 --bind 127.0.0.1
    exit /b
)
echo Python 3 is required. Install it from https://www.python.org/downloads/
pause
