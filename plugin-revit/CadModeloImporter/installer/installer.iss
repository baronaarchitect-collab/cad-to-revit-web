; Inno Setup - CAD a Modelo MEP · Importador (Life City BIM)
; Genera un instalador .exe de un clic (por usuario, sin admin) que copia el add-in
; a las carpetas de Revit 2025/2026/2027 que existan en el equipo.
;
; Antes de compilar este .iss hay que tener el "payload" listo (DLL + .addin):
;   installer\payload\CadModeloImporter.addin
;   installer\payload\CadModeloImporter\CadModeloImporter.dll
; El script  Compilar-Instalador.bat  lo hace todo (compila y luego llama a ISCC).
;
; Compilar a mano:  "C:\Program Files (x86)\Inno Setup 6\ISCC.exe" installer.iss

#define AppName      "CAD a Modelo MEP - Importador"
#define AppVersion   "1.0.0"
#define Publisher    "Life City BIM"
#define AddinDirName "CadModeloImporter"
#define AddinFile    "CadModeloImporter.addin"
#define DllRel       "CadModeloImporter\CadModeloImporter.dll"

[Setup]
AppId={{B2F7A1C4-9D3E-4E62-A1B8-5C0F2A7D9E14}}
AppName={#AppName}
AppVersion={#AppVersion}
AppPublisher={#Publisher}
DefaultDirName={autopf}\LifeCityBIM\CadModeloImporter
DisableProgramGroupPage=yes
PrivilegesRequired=lowest
OutputDir=Output
OutputBaseFilename=CadModeloImporter_Setup
Compression=lzma2
SolidCompression=yes
WizardStyle=modern
UninstallDisplayName={#AppName}

[Languages]
Name: "es"; MessagesFile: "compiler:Languages\Spanish.isl"

[Files]
; --- Revit 2025 ---
Source: "payload\{#AddinFile}"; DestDir: "{userappdata}\Autodesk\Revit\Addins\2025"; Check: WantYear('2025'); Flags: ignoreversion
Source: "payload\{#DllRel}";    DestDir: "{userappdata}\Autodesk\Revit\Addins\2025\{#AddinDirName}"; Check: WantYear('2025'); Flags: ignoreversion
; --- Revit 2026 ---
Source: "payload\{#AddinFile}"; DestDir: "{userappdata}\Autodesk\Revit\Addins\2026"; Check: WantYear('2026'); Flags: ignoreversion
Source: "payload\{#DllRel}";    DestDir: "{userappdata}\Autodesk\Revit\Addins\2026\{#AddinDirName}"; Check: WantYear('2026'); Flags: ignoreversion
; --- Revit 2027 ---
Source: "payload\{#AddinFile}"; DestDir: "{userappdata}\Autodesk\Revit\Addins\2027"; Check: WantYear('2027'); Flags: ignoreversion
Source: "payload\{#DllRel}";    DestDir: "{userappdata}\Autodesk\Revit\Addins\2027\{#AddinDirName}"; Check: WantYear('2027'); Flags: ignoreversion

[UninstallDelete]
Type: filesandordirs; Name: "{userappdata}\Autodesk\Revit\Addins\2025\{#AddinDirName}"
Type: files;          Name: "{userappdata}\Autodesk\Revit\Addins\2025\{#AddinFile}"
Type: filesandordirs; Name: "{userappdata}\Autodesk\Revit\Addins\2026\{#AddinDirName}"
Type: files;          Name: "{userappdata}\Autodesk\Revit\Addins\2026\{#AddinFile}"
Type: filesandordirs; Name: "{userappdata}\Autodesk\Revit\Addins\2027\{#AddinDirName}"
Type: files;          Name: "{userappdata}\Autodesk\Revit\Addins\2027\{#AddinFile}"

[Code]
function RevitDir(Year: String): String;
begin
  Result := ExpandConstant('{userappdata}\Autodesk\Revit\Addins\') + Year;
end;

function AnyRevit(): Boolean;
begin
  Result := DirExists(RevitDir('2025')) or DirExists(RevitDir('2026')) or DirExists(RevitDir('2027'));
end;

{ Instala en un año si su carpeta de add-ins existe; si el equipo no tiene ninguna, crea 2025. }
function WantYear(Year: String): Boolean;
begin
  Result := DirExists(RevitDir(Year));
  if (Year = '2025') and (not AnyRevit()) then
    Result := True;
end;

function InitializeSetup(): Boolean;
begin
  Result := True;
  if FindWindowByClassName('Afx:00400000:8') <> 0 then
    MsgBox('Cierra Revit antes de continuar para evitar archivos bloqueados.', mbInformation, MB_OK);
end;
