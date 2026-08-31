<#
  Instalador de "CAD a Modelo MEP - Importador" (Life City BIM)
  - Compila el plugin (dotnet build) si no hay payload, y lo copia a
    %AppData%\Autodesk\Revit\Addins\<anio>  (por usuario, sin admin)
  - Compatible con Revit 2025, 2026 y 2027 (todos .NET 8)

  Uso:
    powershell -ExecutionPolicy Bypass -File Install.ps1                 # compila e instala
    powershell -ExecutionPolicy Bypass -File Install.ps1 -Uninstall      # desinstala
    powershell ... -Years 2025,2026                                      # forzar anios destino
    powershell ... -NoBuild                                              # usa .\payload sin compilar
    powershell ... -Force                                                # no preguntar por Revit abierto
#>
param(
    [switch]$Uninstall,
    [switch]$Force,
    [switch]$NoBuild,
    [int[]]$Years
)

$ErrorActionPreference = 'Stop'
$AppName    = 'CAD a Modelo MEP'
$AddinFile  = 'CadModeloImporter.addin'
$AsmDir     = 'CadModeloImporter'
$ProjDir    = Split-Path $PSScriptRoot -Parent           # ...\CadModeloImporter
$Proj       = Join-Path $ProjDir 'CadModeloImporter.csproj'
$Root       = Join-Path $env:APPDATA 'Autodesk\Revit\Addins'

function Head($t){ Write-Host ""; Write-Host "==== $t ====" -ForegroundColor Cyan }

# --- anios destino ---
if (-not $Years -or $Years.Count -eq 0) {
    $Years = @()
    foreach ($y in 2025,2026,2027) { if (Test-Path (Join-Path $Root "$y")) { $Years += $y } }
    if ($Years.Count -eq 0) { $Years = @(2025) }
}

# --- desinstalar ---
if ($Uninstall) {
    Head "Desinstalando $AppName"
    foreach ($y in $Years) {
        $dst = Join-Path $Root "$y"
        Remove-Item (Join-Path $dst $AddinFile) -Force -ErrorAction SilentlyContinue
        Remove-Item (Join-Path $dst $AsmDir)    -Recurse -Force -ErrorAction SilentlyContinue
        Write-Host "  - Quitado de Revit $y" -ForegroundColor Green
    }
    Write-Host "`nListo. Add-in desinstalado." -ForegroundColor Green
    return
}

# --- Revit abierto? ---
if (-not $Force -and (Get-Process -Name 'Revit' -ErrorAction SilentlyContinue)) {
    Write-Host "[!] Revit esta ABIERTO. Cierralo antes de continuar." -ForegroundColor Yellow
    Read-Host "    Cierra Revit y presiona ENTER (o Ctrl+C para abortar)"
    if (Get-Process -Name 'Revit' -ErrorAction SilentlyContinue) { throw "Revit sigue abierto." }
}

# --- obtener payload (DLL + addin) ---
$payloadDir = Join-Path $PSScriptRoot 'payload'
$dllPath = $null

if (-not $NoBuild) {
    Head "Compilando el plugin (dotnet build -c Release)"
    $dotnet = (Get-Command dotnet -ErrorAction SilentlyContinue)
    if (-not $dotnet) { throw "No se encontro 'dotnet'. Instala el .NET 8 SDK, o usa -NoBuild con una carpeta .\payload (DLL + addin)." }
    & dotnet build "$Proj" -c Release
    if ($LASTEXITCODE -ne 0) { throw "La compilacion fallo. Revisa el mensaje de dotnet arriba." }
    $dllPath = Join-Path $ProjDir 'bin\Release\CadModeloImporter.dll'
    if (-not (Test-Path $dllPath)) { $dllPath = Get-ChildItem -Path (Join-Path $ProjDir 'bin') -Recurse -Filter 'CadModeloImporter.dll' | Select-Object -First 1 -ExpandProperty FullName }
}
else {
    if (-not (Test-Path (Join-Path $payloadDir 'CadModeloImporter.dll'))) { throw "No hay .\payload\CadModeloImporter.dll. Compila primero o quita -NoBuild." }
    $dllPath = Join-Path $payloadDir 'CadModeloImporter.dll'
}
if (-not $dllPath -or -not (Test-Path $dllPath)) { throw "No se encontro la DLL compilada." }

$addinSrc = Join-Path $ProjDir $AddinFile

# --- instalar ---
Head "Instalando $AppName"
foreach ($y in $Years) {
    $dst = Join-Path $Root "$y"
    $asm = Join-Path $dst $AsmDir
    New-Item -ItemType Directory -Path $asm -Force | Out-Null
    Copy-Item $addinSrc -Destination $dst -Force
    Copy-Item $dllPath  -Destination $asm -Force
    Write-Host "  + Instalado en Revit $y  ($dst)" -ForegroundColor Green
}

Write-Host "`n[OK] Instalacion completa." -ForegroundColor Green
Write-Host "Abre Revit -> pestana 'Life City BIM' -> panel 'CAD -> Modelo MEP' -> boton 'Importar tuberia'."
