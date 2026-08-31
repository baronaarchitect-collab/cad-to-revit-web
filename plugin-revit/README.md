# CAD a Modelo MEP · Importador para Revit (2025+)

Plugin de **Revit 2025 / 2026 / 2027** que lee el **JSON exportado** por la web app
[CAD → Modelo MEP](https://baronaarchitect-collab.github.io/cad-to-revit-web/) y crea
**tubería y accesorios NATIVOS** de Revit (`Pipe` + codos/tees/cruces reales), listos
para cuantificar, coordinar y documentar.

## Flujo completo

1. En la **web app**: modela la tubería y los dispositivos → botón **⬇ Exportar a Revit**
   → se descarga `TuProyecto.cadmodel.json`.
2. En **Revit** (con una plantilla **mecánica**, o que tenga al menos un *Tipo de sistema
   de tubería* y un *Tipo de tubería*): pestaña **Life City BIM → CAD → Modelo MEP →
   Importar tubería** → elige el JSON.
3. El plugin crea:
   - **Tubos nativos** (`Pipe.Create`) por cada tramo, con su **diámetro** y **nivel**
     (crea los niveles que falten a partir del JSON).
   - **Accesorios nativos**: une los conectores coincidentes con
     `NewElbowFitting` / `NewTeeFitting` / `NewCrossFitting` (codo / tee / cruz).
   - **Dispositivos** (opcional, *best-effort*): coloca una `FamilyInstance` si existe una
     familia cuyo nombre coincida con el tipo o el nombre de bloque; si no, los reporta sin
     colocar. La caracterización va en **Comments** (como en la skill `dxf-bloques-a-revit`).

## Formato del archivo (`*.cadmodel.json`)

Todo en **metros**, recentrado al mínimo del modelo (cerca del origen de Revit):

```json
{
  "format": "CADMODEL-MEP", "version": 1, "units": "m",
  "basePoint_m": [x, y, 0],
  "levels":  [ { "name": "Nivel 1", "elevation": 0.0 } ],
  "pipes":   [ { "system": "hidraulico", "diameter_mm": 21.3, "level": "Nivel 1",
                 "start": [x,y,z], "end": [x,y,z], "vertical": false } ],
  "fittings":[ { "kind": "codo", "position": [x,y,z] } ],
  "devices": [ { "type": "toma_normal", "block": "TOMA", "rotation_deg": 30,
                 "position": [x,y,z], "level": "Nivel 1" } ]
}
```

El plugin usa `pipes` (tubos), regenera los accesorios desde las uniones y usa `devices`
como *best-effort*. `fittings` y `summary` son informativos.

## Compilar e instalar (recomendado)

Requiere el **.NET 8 SDK** y acceso a NuGet (paquetes `Nice3point.Revit.Api.*`).
Cierra Revit y ejecuta:

```bat
CadModeloImporter\installer\Instalar.bat
```

Compila en *Release* e instala el add-in en las carpetas de Revit detectadas
(`%AppData%\Autodesk\Revit\Addins\2025|2026|2027`), sin permisos de administrador.

- Forzar años:  `Instalar.bat -Years 2025,2026`
- Desinstalar:  `installer\Desinstalar.bat`  (o `Instalar.bat -Uninstall`)
- Instalar sin compilar (desde `installer\payload\` con la DLL + `.addin`):
  `Instalar.bat -NoBuild`

## Instalador .exe (Inno Setup)

Para distribuir un **instalador de un clic** (`CadModeloImporter_Setup.exe`):

```bat
CadModeloImporter\installer\Compilar-Instalador.bat
```

Ese script compila el plugin en *Release*, arma el `payload\` (DLL + `.addin`) y llama a
**Inno Setup** (`ISCC.exe`) para generar `installer\Output\CadModeloImporter_Setup.exe`.
Requiere el **.NET 8 SDK** e **[Inno Setup 6](https://jrsoftware.org/isdl.php)**.

El `.exe` instala por usuario (sin admin) en las carpetas de **Revit 2025/2026/2027** que
existan (si no hay ninguna, crea la de 2025), y queda registrado en *Agregar o quitar
programas* para desinstalar. El script Inno es `installer\installer.iss`.

### Compilar a mano

```bash
dotnet build CadModeloImporter/CadModeloImporter.csproj -c Release
# API de otra versión de Revit:
dotnet build CadModeloImporter/CadModeloImporter.csproj -c Release -p:RevitApiVersion=2026.*
```

El *target* `DeployAddin` también copia el add-in a Revit 2025 al compilar. Si no usas
NuGet, referencia directo `RevitAPI.dll` y `RevitAPIUI.dll` de
`C:\Program Files\Autodesk\Revit 20XX\` con `<Private>false</Private>`.

## Notas

- El plugin toma el **primer** *Tipo de sistema de tubería* y *Tipo de tubería* del proyecto.
  Si necesitas mapear cada sistema del JSON a un tipo concreto de Revit, es una extensión
  directa (leer `pipe.system` y elegir el `PipeType`/`PipingSystemType` correspondiente).
- Los codos se generan donde **coinciden** los extremos de los tubos (tolerancia ~1 mm),
  igual que la lógica de la web app. Tramos colineales quedan como unión sin codo.
- Compilado contra la API 2025; carga en 2026/2027 (API estable en esos puntos). Para
  estricta compatibilidad, recompila con `-p:RevitApiVersion=<año>.*`.
```
