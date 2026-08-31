using System.Reflection;
using Autodesk.Revit.UI;

namespace CadModeloImporter
{
    /// <summary>Crea la pestaña/panel del ribbon y el botón que lanza la importación.</summary>
    public class App : IExternalApplication
    {
        public Result OnStartup(UIControlledApplication app)
        {
            const string tab = "Life City BIM";
            try { app.CreateRibbonTab(tab); } catch { /* ya existe */ }

            RibbonPanel panel = app.CreateRibbonPanel(tab, "CAD → Modelo MEP");
            string dll = Assembly.GetExecutingAssembly().Location;

            var btn = new PushButtonData(
                "ImportCadMepPipes",
                "Importar\ntubería",
                dll,
                "CadModeloImporter.Commands.ImportPipesCommand")
            {
                ToolTip = "Importa el JSON exportado por la web app 'CAD → Modelo MEP' y crea tubería y accesorios NATIVOS de Revit.",
                LongDescription =
                    "Lee un archivo *.cadmodel.json (metros) y crea Pipe nativos con su diámetro y nivel; " +
                    "genera codos/tees/cruces nativos uniendo los conectores coincidentes. " +
                    "Opcionalmente coloca dispositivos como familias si existe una que coincida por nombre."
            };

            panel.AddItem(btn);
            return Result.Succeeded;
        }

        public Result OnShutdown(UIControlledApplication app) => Result.Succeeded;
    }
}
