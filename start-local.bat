@echo off
cd /d "%~dp0"
if not exist "server\node_modules\@supabase\supabase-js" (
  echo Installing server dependencies...
  call npm install --prefix server
)
echo Starting AP Bus Pass Renewal Portal on http://localhost:5000 ...
node server\server.js
pause
