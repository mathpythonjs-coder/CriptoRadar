@echo off
chcp 65001 >nul
title CriptoRadar
cd /d "%~dp0"

where node >nul 2>nul
if errorlevel 1 (
  echo.
  echo  Node.js nao encontrado neste PC.
  echo  Instale a versao LTS em https://nodejs.org e depois rode este arquivo de novo.
  echo.
  start "" "https://nodejs.org"
  pause
  exit /b 1
)

if not exist "server\.env" copy "server\.env.example" "server\.env" >nul

if not exist "node_modules" (
  echo Instalando dependencias pela primeira vez, pode levar alguns minutos...
  call npm run install:all
)

start "" /min cmd /c "%~dp0abrir-chrome.bat"

echo.
echo  CriptoRadar rodando. Para parar, feche esta janela.
echo.
call npm run dev
