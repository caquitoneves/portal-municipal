@echo off
setlocal
cd /d "%~dp0"
if exist "%ProgramFiles%\nodejs\node.exe" (
  "%ProgramFiles%\nodejs\node.exe" src\painel.ts --abrir
) else (
  node src\painel.ts --abrir
)
if errorlevel 1 pause
