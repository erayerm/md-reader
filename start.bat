@echo off
rem Markdown Viewer ^& Editor - one-click launcher
cd /d "%~dp0"

if not exist node_modules (
  echo Installing dependencies...
  call npm install
)

if not exist dist (
  echo Building the app...
  call npm run build
)

echo Starting Markdown Viewer ^& Editor... the browser will open.
echo You can close this window to stop the app.
call npm run preview -- --open
