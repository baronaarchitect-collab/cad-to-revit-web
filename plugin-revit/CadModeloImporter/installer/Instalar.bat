@echo off
title Instalador CAD a Modelo MEP - Life City BIM
echo ==========================================================
echo   CAD a Modelo MEP  -  Importador de tuberia (Life City BIM)
echo   Compila el plugin e instala en Revit 2025/2026/2027
echo ==========================================================
echo.
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0Install.ps1" %*
echo.
pause
