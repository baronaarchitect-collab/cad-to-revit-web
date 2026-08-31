using System.Collections.Generic;

namespace CadModeloImporter
{
    /// <summary>DTOs que espejan el JSON exportado por la web app (formato CADMODEL-MEP).</summary>
    public class MepModel
    {
        public string format { get; set; }
        public int version { get; set; }
        public string units { get; set; }
        public string project { get; set; }
        public double[] basePoint_m { get; set; }
        public List<MepLevel> levels { get; set; }
        public List<MepPipe> pipes { get; set; }
        public List<MepFitting> fittings { get; set; }
        public List<MepDevice> devices { get; set; }
    }

    public class MepLevel
    {
        public string name { get; set; }
        public double elevation { get; set; }   // metros
    }

    public class MepPipe
    {
        public string id { get; set; }
        public string system { get; set; }
        public string systemName { get; set; }
        public double diameter_mm { get; set; }
        public string diameter_label { get; set; }
        public string level { get; set; }
        public string group { get; set; }
        public double[] start { get; set; }     // [x,y,z] metros
        public double[] end { get; set; }
        public bool vertical { get; set; }
        public bool connector { get; set; }
    }

    public class MepFitting
    {
        public string kind { get; set; }        // codo | tee | cruz
        public string level { get; set; }
        public double angle { get; set; }
        public double[] position { get; set; }
    }

    public class MepDevice
    {
        public string type { get; set; }
        public string name { get; set; }
        public string block { get; set; }
        public string level { get; set; }
        public double rotation_deg { get; set; }
        public double[] position { get; set; }  // [x,y,z] metros
    }
}
