@echo off
title AI Crisis Intelligence ^& Master Strategy
cd /d "%~dp0"

echo ========================================================
echo   AI Crisis Intelligence ^& Master Strategy
echo   Starting Flask server on http://127.0.0.1:5000 ...
echo ========================================================
echo.

python app.py
pause
