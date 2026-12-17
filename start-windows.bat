@echo off
setlocal
cd /d "%~dp0"
if not exist "SmartStock.html" (
    echo Extract all files from SmartStock-Source.zip before running.
    pause
    exit /b 1
)
start "" "%~dp0SmartStock.html"
