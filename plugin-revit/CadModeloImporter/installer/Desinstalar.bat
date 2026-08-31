@echo off
title Desinstalador CAD a Modelo MEP - Life City BIM
echo Desinstalando el add-in de Revit...
echo.
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0Install.ps1" -Uninstall
echo.
pause
