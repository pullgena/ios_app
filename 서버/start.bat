@echo off
cd /d "%~dp0"
where python >nul 2>nul
if errorlevel 1 (
  set "PY=py -3"
) else (
  set "PY=python"
)
%PY% -c "import zeroconf" >nul 2>nul
if errorlevel 1 (
  echo Installing optional LAN auto-discovery...
  %PY% -m pip install -r requirements.txt
)
%PY% server.py --open-browser --discover
pause
