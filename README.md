# CAD → Modelo MEP · Web App

Web app que replica el flujo del plugin **CAD to Revit** (repo 76) en el navegador:
subes un **DXF**, eliges qué **capa** modelar, el **sistema**, el **tipo de tubo**, el
**nivel** y la **altura de desfase**, y genera la tubería con **codos en las
intersecciones**. Detecta los **dispositivos** del plano y los coloca a su **altura
predeterminada**. Todo lo trazado en **planta** se ve en **3D**. Incluye apartado de
**Planos** con **rótulo editable** y **cantidades** (metros lineales de tubo + unidades de
accesorios y dispositivos).

Interfaz y estética derivadas de **LifeCity ARQ** (repo 74): las paletas de dispositivos,
símbolos SVG y sistema visual provienen de ahí. La gestión de **niveles + planta/3D**
(referencia repo 44, que estaba vacía) se implementó en el mismo lenguaje visual.

## Ejecutar

```bash
python serve.py
```

Abre `http://localhost:8010`. (Requiere servidor por los *ES modules*; no funciona con
`file://`.) Hay un DXF de prueba en `ejemplos/planta-demo.dxf`.

## Flujo de trabajo (barra izquierda “Proceso”)

1. **Insertar DXF** — se parsea y se dibuja de fondo en planta; aparecen sus capas.
2. **Detectar dispositivos** — lee los bloques `INSERT` (y puntos por capa), los empareja
   con tipos conocidos por nombre y los coloca a su **altura predeterminada** en planta y 3D.
3. **Modelar tubería** — configura **capa(s)**, **sistema**, **tipo de tubo**, **nivel** y
   **desfase (m)**; convierte los segmentos de esas capas en tubos y crea
   **codos / tees / cruces** en vértices e intersecciones.
4. **Conectar extremos** — cada extremo de tubo que no continúa en otro tubo se conecta
   (bajante/subida vertical + codo) al **dispositivo más cercano de su mismo sistema**.

Luego, en el panel derecho: **Agrupar** la selección y **cambiar el grupo de nivel**
(el grupo se reubica en Z automáticamente).

## Vistas

- **Planta (2D):** SVG top-down con pan/zoom/grid, colocación manual de dispositivos,
  selección por clic o caja (Shift+arrastre), mover, rotar (R), borrar (Supr).
- **3D:** visor orbital propio (sin librerías) — arrastra para orbitar, rueda para zoom,
  Shift+arrastre para encuadrar. Muestra todos los niveles como rejillas de referencia.
- **Planos:** lámina con la planta embebida, **rótulo editable** y tablas de cantidades.
  Botón **Imprimir / PDF** (usa el diálogo del navegador).

## Estructura

| Archivo | Rol |
|---|---|
| `js/catalog.js` | Sistemas, diámetros de tubo, tipos de dispositivo (símbolo + altura + detección) |
| `js/dxf.js` | Parser DXF ASCII (LINE, LWPOLYLINE, POLYLINE, ARC, CIRCLE, POINT, INSERT) |
| `js/model.js` | Estado, persistencia y algoritmos: niveles, tubos, codos, conexión, grupos, cantidades |
| `js/view2d.js` | Vista en planta (SVG) |
| `js/view3d.js` | Visor 3D orbital (SVG) |
| `js/planos.js` | Lámina + rótulo editable + cantidades |
| `js/app.js` | Shell e orquestación del flujo |

## Exportar a Revit (elementos nativos)

Botón **⬇ Exportar a Revit** (barra superior): descarga `TuProyecto.cadmodel.json`
con toda la tubería y dispositivos **en metros**, recentrado al origen del modelo.

El **plugin de Revit 2025/2026/2027** en [`plugin-revit/`](plugin-revit/) lee ese JSON y
crea **tubería y accesorios NATIVOS** (`Pipe` + codos/tees/cruces reales), y coloca
dispositivos como familias si existe una que coincida por nombre. Instalación con
`plugin-revit/CadModeloImporter/installer/Instalar.bat` (compila con .NET 8 SDK e instala
el add-in). Ver [`plugin-revit/README.md`](plugin-revit/README.md).

## Notas

- **Unidades del DXF:** selecciónalas en *Configuración* (mm/cm/m/in/ft). Afectan las
  longitudes de las cantidades y la escala en 3D. Las cotas de nivel y el desfase son en
  metros.
- La detección de dispositivos se apoya en los **nombres de bloque** del DXF (p. ej.
  `LAVAMANOS`, `TOMA`, `LUMINARIA`). Amplía las palabras clave en `DEVICES` (catalog.js).
- El estado se guarda en `localStorage`; **Limpiar modelo** borra lo modelado y conserva
  el DXF y los niveles.
- Este es un **modelador de referencia** en web: para llevarlo a Revit real se usaría el
  plugin de la repo 76 o el MCP `revit-claude`.
