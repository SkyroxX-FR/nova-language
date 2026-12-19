@echo off
setlocal
node "%~dp0nova.mjs" %*
exit /b %errorlevel%