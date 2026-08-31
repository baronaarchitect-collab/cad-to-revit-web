using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Text.Json;
using Autodesk.Revit.Attributes;
using Autodesk.Revit.DB;
using Autodesk.Revit.DB.Plumbing;
using Autodesk.Revit.DB.Structure;
using Autodesk.Revit.UI;

namespace CadModeloImporter.Commands
{
    /// <summary>
    /// Lee el JSON exportado por la web app (CADMODEL-MEP) y crea en Revit:
    ///  - Tubería NATIVA (Pipe) por cada tramo, con su diámetro y nivel.
    ///  - Accesorios NATIVOS (codo/tee/cruz) uniendo los conectores coincidentes
    ///    con NewElbowFitting / NewTeeFitting / NewCrossFitting.
    ///  - (Opcional) dispositivos como FamilyInstance si existe una familia que
    ///    coincida por nombre; si no, se reportan sin colocar.
    /// </summary>
    [Transaction(TransactionMode.Manual)]
    public class ImportPipesCommand : IExternalCommand
    {
        public Result Execute(ExternalCommandData cmd, ref string message, ElementSet elements)
        {
            UIDocument uidoc = cmd.Application.ActiveUIDocument;
            if (uidoc == null) { message = "Abre un proyecto de Revit primero."; return Result.Cancelled; }
            Document doc = uidoc.Document;

            // 1) Elegir el JSON
            var dlg = new Microsoft.Win32.OpenFileDialog
            {
                Title = "Selecciona el modelo exportado (CAD → Modelo MEP)",
                Filter = "Modelo CAD→MEP (*.cadmodel.json;*.json)|*.cadmodel.json;*.json|Todos (*.*)|*.*",
            };
            if (dlg.ShowDialog() != true) return Result.Cancelled;

            MepModel model;
            try
            {
                string json = File.ReadAllText(dlg.FileName);
                model = JsonSerializer.Deserialize<MepModel>(json, new JsonSerializerOptions { PropertyNameCaseInsensitive = true });
            }
            catch (Exception ex) { message = "No se pudo leer el JSON: " + ex.Message; return Result.Failed; }

            if (model == null || model.pipes == null || model.pipes.Count == 0)
            {
                TaskDialog.Show("CAD → MEP", "El archivo no contiene tubería.");
                return Result.Cancelled;
            }

            // 2) Catálogos base
            PipingSystemType systemType = new FilteredElementCollector(doc)
                .OfClass(typeof(PipingSystemType)).Cast<PipingSystemType>().FirstOrDefault();
            PipeType pipeType = new FilteredElementCollector(doc)
                .OfClass(typeof(PipeType)).Cast<PipeType>().FirstOrDefault();

            if (systemType == null || pipeType == null)
            {
                message = "El proyecto no tiene un Tipo de sistema de tubería y/o un Tipo de tubería. " +
                          "Usa una plantilla mecánica o carga esos tipos antes de importar.";
                return Result.Failed;
            }

            int ok = 0, fail = 0, fitOk = 0, fitFail = 0, devOk = 0, devSkip = 0;
            // conectores por punto (clave redondeada a ~1 mm) para generar accesorios
            var byPoint = new Dictionary<string, List<Connector>>();

            using (var t = new Transaction(doc, "Importar tubería CAD → MEP"))
            {
                t.Start();

                Dictionary<string, Level> levelMap = EnsureLevels(doc, model.levels);

                // 3) Crear tubos
                foreach (MepPipe mp in model.pipes)
                {
                    try
                    {
                        XYZ p1 = ToXYZ(mp.start), p2 = ToXYZ(mp.end);
                        if (p1 == null || p2 == null || p1.DistanceTo(p2) < 1e-6) { fail++; continue; }
                        Level lvl = PickLevel(levelMap, doc, mp.level, p1.Z);

                        Pipe pipe = Pipe.Create(doc, systemType.Id, pipeType.Id, lvl.Id, p1, p2);

                        // diámetro
                        double diaFt = UnitUtils.ConvertToInternalUnits(mp.diameter_mm <= 0 ? 25 : mp.diameter_mm, UnitTypeId.Millimeters);
                        Parameter dp = pipe.get_Parameter(BuiltInParameter.RBS_PIPE_DIAMETER_PARAM);
                        if (dp != null && !dp.IsReadOnly) { try { dp.Set(diaFt); } catch { } }

                        ok++;

                        foreach (Connector c in pipe.ConnectorManager.Connectors)
                        {
                            if (c.ConnectorType != ConnectorType.End) continue;
                            string k = Key(c.Origin);
                            if (!byPoint.TryGetValue(k, out var lst)) { lst = new List<Connector>(); byPoint[k] = lst; }
                            lst.Add(c);
                        }
                    }
                    catch { fail++; }
                }

                // 4) Accesorios nativos en los puntos donde coinciden 2+ conectores libres
                foreach (var kv in byPoint)
                {
                    var cons = kv.Value.Where(c => !c.IsConnected).ToList();
                    if (cons.Count < 2) continue;
                    try
                    {
                        if (cons.Count == 2) doc.Create.NewElbowFitting(cons[0], cons[1]);
                        else if (cons.Count == 3) doc.Create.NewTeeFitting(cons[0], cons[1], cons[2]);
                        else doc.Create.NewCrossFitting(cons[0], cons[1], cons[2], cons[3]);
                        fitOk++;
                    }
                    catch { fitFail++; }
                }

                // 5) Dispositivos (best-effort): coloca FamilyInstance si hay familia que coincida
                if (model.devices != null && model.devices.Count > 0)
                {
                    var symbols = new FilteredElementCollector(doc)
                        .OfClass(typeof(FamilySymbol)).Cast<FamilySymbol>().ToList();
                    foreach (MepDevice d in model.devices)
                    {
                        FamilySymbol sym = FindSymbol(symbols, d);
                        if (sym == null) { devSkip++; continue; }
                        try
                        {
                            if (!sym.IsActive) sym.Activate();
                            XYZ p = ToXYZ(d.position);
                            Level lvl = PickLevel(levelMap, doc, d.level, p.Z);
                            FamilyInstance fi = doc.Create.NewFamilyInstance(p, sym, lvl, StructuralType.NonStructural);
                            if (Math.Abs(d.rotation_deg) > 0.01)
                            {
                                Line axis = Line.CreateBound(p, p + XYZ.BasisZ);
                                ElementTransformUtils.RotateElement(doc, fi.Id, axis, d.rotation_deg * Math.PI / 180.0);
                            }
                            // caracteriza con el nombre del bloque (como en el skill dxf-bloques-a-revit)
                            if (!string.IsNullOrEmpty(d.block))
                            {
                                var cm = fi.get_Parameter(BuiltInParameter.ALL_MODEL_INSTANCE_COMMENTS);
                                if (cm != null && !cm.IsReadOnly) { try { cm.Set(d.block); } catch { } }
                            }
                            devOk++;
                        }
                        catch { devSkip++; }
                    }
                }

                t.Commit();
            }

            var td = new TaskDialog("CAD → MEP · Importación")
            {
                MainInstruction = "Importación completada",
                MainContent =
                    $"Tubos nativos creados: {ok}   (errores: {fail})\n" +
                    $"Accesorios nativos (codo/tee/cruz): {fitOk}   (no resueltos: {fitFail})\n" +
                    $"Dispositivos colocados: {devOk}   (sin familia / omitidos: {devSkip})\n\n" +
                    $"Sistema: {systemType.Name}\nTipo de tubería: {pipeType.Name}",
            };
            td.Show();
            return Result.Succeeded;
        }

        // ---------- helpers ----------

        /// <summary>metros → XYZ en pies internos de Revit.</summary>
        private static XYZ ToXYZ(double[] m)
        {
            if (m == null || m.Length < 3) return null;
            return new XYZ(
                UnitUtils.ConvertToInternalUnits(m[0], UnitTypeId.Meters),
                UnitUtils.ConvertToInternalUnits(m[1], UnitTypeId.Meters),
                UnitUtils.ConvertToInternalUnits(m[2], UnitTypeId.Meters));
        }

        /// <summary>Clave de punto redondeada a ~1 mm para agrupar conectores coincidentes.</summary>
        private static string Key(XYZ p)
        {
            const double mmPerFt = 304.8;
            long x = (long)Math.Round(p.X * mmPerFt);
            long y = (long)Math.Round(p.Y * mmPerFt);
            long z = (long)Math.Round(p.Z * mmPerFt);
            return x + "_" + y + "_" + z;
        }

        /// <summary>Crea los niveles que falten y devuelve el mapa nombre→Level (case-insensitive).</summary>
        private static Dictionary<string, Level> EnsureLevels(Document doc, List<MepLevel> levels)
        {
            var map = new Dictionary<string, Level>(StringComparer.OrdinalIgnoreCase);
            foreach (Level l in new FilteredElementCollector(doc).OfClass(typeof(Level)).Cast<Level>())
                if (!map.ContainsKey(l.Name)) map[l.Name] = l;

            if (levels != null)
                foreach (MepLevel ml in levels)
                {
                    if (string.IsNullOrWhiteSpace(ml.name) || map.ContainsKey(ml.name)) continue;
                    try
                    {
                        double elevFt = UnitUtils.ConvertToInternalUnits(ml.elevation, UnitTypeId.Meters);
                        Level nl = Level.Create(doc, elevFt);
                        try { nl.Name = ml.name; } catch { }
                        map[ml.name] = nl;
                    }
                    catch { }
                }
            return map;
        }

        /// <summary>Nivel por nombre; si no está, el más cercano por elevación al Z dado.</summary>
        private static Level PickLevel(Dictionary<string, Level> map, Document doc, string name, double zFt)
        {
            if (!string.IsNullOrEmpty(name) && map.TryGetValue(name, out var l)) return l;
            Level best = null; double bd = double.MaxValue;
            foreach (Level lv in map.Values.Concat(new FilteredElementCollector(doc).OfClass(typeof(Level)).Cast<Level>()))
            {
                double d = Math.Abs(lv.Elevation - zFt);
                if (d < bd) { bd = d; best = lv; }
            }
            return best;
        }

        /// <summary>Busca una familia que coincida con el dispositivo por nombre de tipo o de bloque.</summary>
        private static FamilySymbol FindSymbol(List<FamilySymbol> symbols, MepDevice d)
        {
            string[] keys = new[] { d.block, d.name, d.type }
                .Where(s => !string.IsNullOrWhiteSpace(s))
                .Select(s => s.ToLowerInvariant()).ToArray();
            foreach (FamilySymbol s in symbols)
            {
                string fam = (s.Family != null ? s.Family.Name : "").ToLowerInvariant();
                string sn = s.Name.ToLowerInvariant();
                foreach (string k in keys)
                    if (fam.Contains(k) || sn.Contains(k)) return s;
            }
            return null;
        }
    }
}
