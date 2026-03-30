@echo off
title NUST Admission Chatbot - Starting...
color 0B
echo.
echo  =========================================
echo   NUST Admission Helper Chatbot
echo   NUST Local Competition 2026
echo  =========================================
echo.

:: Try to find node.exe in multiple locations
set NODE_EXE=node
where node >nul 2>nul
if %errorlevel% neq 0 (
    :: Node not in PATH, search common install locations
    if exist "C:\Program Files\nodejs\node.exe" (
        set NODE_EXE=C:\Program Files\nodejs\node.exe
        set NPM_EXE=C:\Program Files\nodejs\npm.cmd
    ) else if exist "%LOCALAPPDATA%\Programs\nodejs\node.exe" (
        set NODE_EXE=%LOCALAPPDATA%\Programs\nodejs\node.exe
        set NPM_EXE=%LOCALAPPDATA%\Programs\nodejs\npm.cmd
    ) else (
        echo  [ERROR] Node.js is NOT installed!
        echo.
        echo  Please download and install Node.js from:
        echo  https://nodejs.org  (choose LTS version)
        echo.
        echo  After installing, restart this script.
        pause
        exit /b 1
    )
) else (
    set NPM_EXE=npm
)

echo  [OK] Node.js found:
"%NODE_EXE%" --version

:: Install dependencies if needed
if not exist "node_modules" (
    echo.
    echo  [INFO] Installing dependencies (first time only)...
    if "%NPM_EXE%"=="npm" (
        npm install
    ) else (
        "%NPM_EXE%" install
    )
    echo  [OK] Dependencies installed!
)

:: Check if Ollama is running (optional)
echo.
echo  [INFO] Checking Ollama AI status...
curl -s http://localhost:11434/api/tags >nul 2>nul
if %errorlevel% equ 0 (
    echo  [OK] Ollama is running - Full AI Mode ENABLED!
) else (
    echo  [WARN] Ollama not detected - Using Smart Rule-Based Mode
    echo  [TIP] Install Ollama: https://ollama.ai  then run: ollama pull llama3.2:3b
    echo  [NOTE] Chatbot works perfectly without Ollama too!
)

echo.
echo  =========================================
echo   Starting on http://localhost:3000
echo  =========================================
echo.

:: Open browser then start server
start "" http://localhost:3000
"%NODE_EXE%" server.js

pause
