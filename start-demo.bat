@echo off
REM Local run: API on :8000 (served under /api, same as Vercel), web app on :3000.
cd /d %~dp0
start "Mafado API" cmd /k "uv run --project backend uvicorn api.index:app --port 8000"
start "Mafado Web" cmd /k "npm run build && npm run start"
timeout /t 25 >nul
start http://localhost:3000
