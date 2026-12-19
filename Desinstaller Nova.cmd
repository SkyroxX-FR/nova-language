@echo off
setlocal
if not exist "%~dp0NovaSetup.exe" exit /b 1
start "" "%~dp0NovaSetup.exe" --uninstall
exit /b 0
