@echo off
rem Start all dev servers without going through pnpm (works even if shell-emulator is off)
cd /d "%~dp0"
call scripts\dev.cmd
