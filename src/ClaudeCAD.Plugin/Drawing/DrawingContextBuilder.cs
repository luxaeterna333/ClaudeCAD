using System.IO;
using Autodesk.AutoCAD.ApplicationServices;
using Autodesk.AutoCAD.DatabaseServices;
using Autodesk.AutoCAD.EditorInput;
using Autodesk.AutoCAD.Geometry;
using System.Text.Json.Serialization;

namespace ClaudeCAD.Plugin.Drawing;

public sealed class DrawingContext
{
    [JsonPropertyName("fileName")]    public string FileName { get; init; } = "";
    [JsonPropertyName("units")]       public string Units { get; init; } = "";
    [JsonPropertyName("layers")]      public List<LayerInfo> Layers { get; init; } = new List<LayerInfo>();
    [JsonPropertyName("selection")]   public List<EntityInfo> Selection { get; init; } = new List<EntityInfo>();
    [JsonPropertyName("stats")]       public DrawingStats Stats { get; init; } = new DrawingStats();
    [JsonPropertyName("currentLayer")]public string CurrentLayer { get; init; } = "";
    [JsonPropertyName("limits")]      public DrawingLimits Limits { get; init; } = new DrawingLimits();
}

public sealed class LayerInfo
{
    [JsonPropertyName("name")]      public string Name { get; init; } = "";
    [JsonPropertyName("color")]     public string Color { get; init; } = "";
    [JsonPropertyName("isOn")]      public bool IsOn { get; init; }
    [JsonPropertyName("isFrozen")]  public bool IsFrozen { get; init; }
    [JsonPropertyName("isLocked")]  public bool IsLocked { get; init; }
    [JsonPropertyName("objectCount")]public int ObjectCount { get; init; }
    [JsonPropertyName("lineType")]  public string LineType { get; init; } = "";
    [JsonPropertyName("lineWeight")]public string LineWeight { get; init; } = "";
}

public sealed class EntityInfo
{
    [JsonPropertyName("handle")]    public string Handle { get; init; } = "";
    [JsonPropertyName("type")]      public string Type { get; init; } = "";
    [JsonPropertyName("layer")]     public string Layer { get; init; } = "";
    [JsonPropertyName("bounds")]    public BoundsInfo? Bounds { get; init; }
    [JsonPropertyName("properties")]public Dictionary<string, string> Properties { get; init; } = new Dictionary<string, string>();
}

public sealed class BoundsInfo
{
    [JsonPropertyName("minX")] public double MinX { get; init; }
    [JsonPropertyName("minY")] public double MinY { get; init; }
    [JsonPropertyName("maxX")] public double MaxX { get; init; }
    [JsonPropertyName("maxY")] public double MaxY { get; init; }
    [JsonPropertyName("width")] public double Width => MaxX - MinX;
    [JsonPropertyName("height")] public double Height => MaxY - MinY;
}

public sealed class DrawingStats
{
    [JsonPropertyName("totalObjects")]   public int TotalObjects { get; init; }
    [JsonPropertyName("layerCount")]     public int LayerCount { get; init; }
    [JsonPropertyName("blockCount")]     public int BlockCount { get; init; }
}

public sealed class DrawingLimits
{
    [JsonPropertyName("minX")] public double MinX { get; init; }
    [JsonPropertyName("minY")] public double MinY { get; init; }
    [JsonPropertyName("maxX")] public double MaxX { get; init; }
    [JsonPropertyName("maxY")] public double MaxY { get; init; }
}

public static class DrawingContextBuilder
{
    private const int MaxSelectionEntities = 100;
    /// <summary>Стоп-лимит сканирования модельного пространства — спасает FPS на больших файлах.</summary>
    private const int MaxScannedEntities = 8000;

    public static DrawingContext BuildFullContext(Document doc, bool includeSelection = true)
    {
        using var tr = doc.TransactionManager.StartTransaction();
        var db = doc.Database;

        // ОДИН проход модельного пространства: считаем total + per-layer counts + blocks.
        // Раньше было ДВА прохода (GetStats + CountObjectsPerLayer) — это давало 2× оверхед
        // на больших чертежах. Также: try-catch ВНУТРИ цикла, чтобы один битый объект
        // не обрывал весь скан.
        var perLayerCount = new Dictionary<string, int>(StringComparer.OrdinalIgnoreCase);
        int totalObjects = 0;
        bool scanCapped = false;

        try
        {
            var ms = (BlockTableRecord)tr.GetObject(
                SymbolUtilityServices.GetBlockModelSpaceId(db), OpenMode.ForRead);

            foreach (ObjectId id in ms)
            {
                if (totalObjects >= MaxScannedEntities) { scanCapped = true; break; }
                totalObjects++;
                try
                {
                    var ent = (Entity)tr.GetObject(id, OpenMode.ForRead);
                    var layer = ent.Layer;
                    perLayerCount.TryGetValue(layer, out int c);
                    perLayerCount[layer] = c + 1;
                }
                catch { /* битый объект — пропускаем */ }
            }
        }
        catch { /* MS недоступен — оставляем нули */ }

        // Слои строим из таблицы, подставляем подсчитанные счётчики
        var layers = new List<LayerInfo>();
        try
        {
            var lt = (LayerTable)tr.GetObject(db.LayerTableId, OpenMode.ForRead);
            foreach (ObjectId id in lt)
            {
                try
                {
                    var layer = (LayerTableRecord)tr.GetObject(id, OpenMode.ForRead);
                    perLayerCount.TryGetValue(layer.Name, out int objectCount);
                    layers.Add(new LayerInfo
                    {
                        Name = layer.Name,
                        Color = layer.Color.ColorNameForDisplay,
                        IsOn = !layer.IsOff,
                        IsFrozen = layer.IsFrozen,
                        IsLocked = layer.IsLocked,
                        ObjectCount = objectCount,
                        LineWeight = layer.LineWeight.ToString()
                    });
                }
                catch { }
            }
        }
        catch { }
        layers = layers.OrderBy(l => l.Name).ToList();

        // Блоки — только если ещё не упёрлись в лимит сканирования
        int blocks = 0;
        if (!scanCapped)
        {
            try
            {
                var bt = (BlockTable)tr.GetObject(db.BlockTableId, OpenMode.ForRead);
                foreach (ObjectId id in bt)
                {
                    try
                    {
                        var btr = (BlockTableRecord)tr.GetObject(id, OpenMode.ForRead);
                        if (!btr.IsLayout && !btr.IsAnonymous) blocks++;
                    }
                    catch { }
                }
            }
            catch { }
        }

        var currentLayer = "0";
        try { if (!db.Clayer.IsNull) currentLayer = GetLayerName(db.Clayer, tr); } catch { }

        var ctx = new DrawingContext
        {
            FileName = Path.GetFileName(doc.Name),
            Units = GetUnitsString(db.Insunits),
            Layers = layers,
            Selection = includeSelection ? GetSelection(doc, tr) : new List<EntityInfo>(),
            Stats = new DrawingStats
            {
                TotalObjects = scanCapped ? MaxScannedEntities : totalObjects,
                LayerCount = layers.Count,
                BlockCount = blocks
            },
            CurrentLayer = currentLayer,
            Limits = new DrawingLimits
            {
                MinX = db.Limmin.X, MinY = db.Limmin.Y,
                MaxX = db.Limmax.X, MaxY = db.Limmax.Y
            }
        };

        tr.Commit();  // быстрее чем Abort на read-only transaction
        return ctx;
    }

    public static DrawingContext BuildSelectionContext(Document doc)
        => BuildFullContext(doc, includeSelection: true);

    public static List<LayerInfo> GetLayers(Document doc)
    {
        using var tr = doc.TransactionManager.StartTransaction();
        var result = GetLayers(doc, tr);
        tr.Commit();
        return result;
    }

    private static List<LayerInfo> GetLayers(Document doc, Transaction tr)
    {
        var db = doc.Database;
        var lt = (LayerTable)tr.GetObject(db.LayerTableId, OpenMode.ForRead);
        var layers = new List<LayerInfo>();

        foreach (ObjectId id in lt)
        {
            try
            {
                var layer = (LayerTableRecord)tr.GetObject(id, OpenMode.ForRead);
                layers.Add(new LayerInfo
                {
                    Name = layer.Name,
                    Color = layer.Color.ColorNameForDisplay,
                    IsOn = !layer.IsOff,
                    IsFrozen = layer.IsFrozen,
                    IsLocked = layer.IsLocked,
                    LineWeight = layer.LineWeight.ToString()
                });
            }
            catch { }
        }
        return layers.OrderBy(l => l.Name).ToList();
    }

    private static List<EntityInfo> GetSelection(Document doc, Transaction tr)
    {
        var ed = doc.Editor;
        var sel = ed.SelectImplied();
        if (sel.Status != PromptStatus.OK || sel.Value == null)
            return new List<EntityInfo>();

        var ids = sel.Value.GetObjectIds();
        var result = new List<EntityInfo>(Math.Min(ids.Length, MaxSelectionEntities));

        foreach (var id in ids.Take(MaxSelectionEntities))
        {
            try
            {
                var ent = (Entity)tr.GetObject(id, OpenMode.ForRead);
                result.Add(SerializeEntity(ent, tr));
            }
            catch { }
        }
        return result;
    }

    private static EntityInfo SerializeEntity(Entity ent, Transaction tr)
    {
        var props = new Dictionary<string, string>
        {
            ["color"] = ent.Color.ColorNameForDisplay,
            ["lineType"] = ent.Linetype,
            ["lineWeight"] = ent.LineWeight.ToString()
        };

        BoundsInfo? bounds = null;
        try
        {
            var ext = ent.GeometricExtents;
            bounds = new BoundsInfo
            {
                MinX = Math.Round(ext.MinPoint.X, 4),
                MinY = Math.Round(ext.MinPoint.Y, 4),
                MaxX = Math.Round(ext.MaxPoint.X, 4),
                MaxY = Math.Round(ext.MaxPoint.Y, 4)
            };
        }
        catch { }

        // Type-specific properties
        switch (ent)
        {
            case Line line:
                props["startX"] = Math.Round(line.StartPoint.X, 4).ToString();
                props["startY"] = Math.Round(line.StartPoint.Y, 4).ToString();
                props["endX"] = Math.Round(line.EndPoint.X, 4).ToString();
                props["endY"] = Math.Round(line.EndPoint.Y, 4).ToString();
                props["length"] = Math.Round(line.Length, 4).ToString();
                props["angle"] = Math.Round(line.Angle * 180 / Math.PI, 2).ToString();
                break;
            case Circle circle:
                props["centerX"] = Math.Round(circle.Center.X, 4).ToString();
                props["centerY"] = Math.Round(circle.Center.Y, 4).ToString();
                props["radius"] = Math.Round(circle.Radius, 4).ToString();
                break;
            case Arc arc:
                props["centerX"] = Math.Round(arc.Center.X, 4).ToString();
                props["centerY"] = Math.Round(arc.Center.Y, 4).ToString();
                props["radius"] = Math.Round(arc.Radius, 4).ToString();
                props["startAngle"] = Math.Round(arc.StartAngle * 180 / Math.PI, 2).ToString();
                props["endAngle"] = Math.Round(arc.EndAngle * 180 / Math.PI, 2).ToString();
                break;
            case Polyline poly:
                props["vertexCount"] = poly.NumberOfVertices.ToString();
                props["isClosed"] = poly.Closed.ToString();
                props["length"] = Math.Round(poly.Length, 4).ToString();
                break;
            case BlockReference br:
                var bt = (BlockTableRecord)tr.GetObject(br.BlockTableRecord, OpenMode.ForRead);
                props["blockName"] = bt.Name;
                props["insertX"] = Math.Round(br.Position.X, 4).ToString();
                props["insertY"] = Math.Round(br.Position.Y, 4).ToString();
                props["rotation"] = Math.Round(br.Rotation * 180 / Math.PI, 2).ToString();
                props["scaleX"] = Math.Round(br.ScaleFactors.X, 4).ToString();
                props["scaleY"] = Math.Round(br.ScaleFactors.Y, 4).ToString();
                break;
            case DBText text:
                props["text"] = text.TextString;
                props["height"] = Math.Round(text.Height, 4).ToString();
                props["style"] = text.TextStyleName;
                break;
            case Dimension dim:
                props["measurement"] = Math.Round(dim.Measurement, 4).ToString();
                props["dimStyle"] = dim.DimensionStyleName;
                break;
        }

        return new EntityInfo
        {
            Handle = ent.Handle.ToString(),
            Type = ent.GetType().Name,
            Layer = ent.Layer,
            Bounds = bounds,
            Properties = props
        };
    }

    private static string GetLayerName(ObjectId id, Transaction tr)
    {
        var layer = (LayerTableRecord)tr.GetObject(id, OpenMode.ForRead);
        return layer.Name;
    }

    private static string GetUnitsString(UnitsValue units) => units switch
    {
        UnitsValue.Millimeters => "mm",
        UnitsValue.Centimeters => "cm",
        UnitsValue.Meters => "m",
        UnitsValue.Inches => "in",
        UnitsValue.Feet => "ft",
        _ => "unitless"
    };
}
