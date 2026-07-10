@echo off
setlocal EnableExtensions
rem Windows launcher for paths with spaces (e.g. C:\Toy E com)
set "ROOT=%~dp0.."
cd /d "%ROOT%"
node "%~dp0dev.mjs" %*
exit /b %ERRORLEVEL%
