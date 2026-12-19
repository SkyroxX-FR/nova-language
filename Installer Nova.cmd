@echo off
setlocal
if not exist "%~dp0Installer Nova.exe" (
  echo Installer Nova.exe est introuvable. Reextrais le dossier complet de Nova.
  pause
  exit /b 1
)
start "" "%~dp0Installer Nova.exe"
exit /b 0
