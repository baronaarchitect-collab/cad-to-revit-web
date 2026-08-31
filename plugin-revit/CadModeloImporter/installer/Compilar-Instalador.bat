@echo off
setlocal
title Compilar instalador Inno Setup - CAD a Modelo MEP
echo ============================================================
echo   CAD a Modelo MEP  -  Generar instalador .exe (Inno Setup)
echo ============================================================
echo.

set "HERE=%~dp0"
set "PROJDIR=%HERE%.."
set "PAYLOAD=%HERE%payload"

echo [1/3] Compilando el plugin (dotnet build -c Release)...
dotnet build "%PROJDIR%\CadModeloImporter.csproj" -c Release
if errorlevel 1 (
  echo.
  echo [X] La compilacion fallo. Instala el .NET 8 SDK y revisa el error de dotnet.
  pause & exit /b 1
)

echo.
echo [2/3] Preparando payload...
if not exist "%PAYLOAD%\CadModeloImporter" mkdir "%PAYLOAD%\CadModeloImporter"
copy /Y "%PROJDIR%\CadModeloImporter.addin" "%PAYLOAD%\CadModeloImporter.addin" >nul
copy /Y "%PROJDIR%\bin\Release\CadModeloImporter.dll" "%PAYLOAD%\CadModeloImporter\CadModeloImporter.dll" >nul
if not exist "%PAYLOAD%\CadModeloImporter\CadModeloImporter.dll" (
  echo [X] No se encontro la DLL compilada en bin\Release. Abortando.
  pause & exit /b 1
)

echo.
echo [3/3] Compilando el instalador con Inno Setup (ISCC)...
set "ISCC=%ProgramFiles(x86)%\Inno Setup 6\ISCC.exe"
if not exist "%ISCC%" set "ISCC=%ProgramFiles%\Inno Setup 6\ISCC.exe"
if not exist "%ISCC%" (
  echo [!] No se encontro ISCC.exe ^(Inno Setup 6^).
  echo     Instala Inno Setup 6 desde https://jrsoftware.org/isdl.php y vuelve a ejecutar,
  echo     o abre installer.iss en el IDE de Inno Setup y pulsa Compile.
  echo     El payload ya quedo listo en: %PAYLOAD%
  pause & exit /b 1
)

"%ISCC%" "%HERE%installer.iss"
if errorlevel 1 ( echo [X] ISCC fallo. & pause & exit /b 1 )

echo.
echo [OK] Instalador generado en:  %HERE%Output\CadModeloImporter_Setup.exe
echo      Distribuye ese .exe: instala en Revit 2025/2026/2027 sin admin.
pause
