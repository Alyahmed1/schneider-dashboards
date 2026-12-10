@echo off
cd /d "%~dp0"
echo Starting New Cairo City dashboard (local) ...
start "Street lighting data (port 8787)" cmd /k python -I scripts/dev_api.py
start "Dashboard (port 5180)" cmd /k npm run dev
timeout /t 4 >nul
start http://localhost:5180/
