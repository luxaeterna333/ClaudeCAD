using System;
using System.Collections.Generic;
using Autodesk.AutoCAD.ApplicationServices;
using Autodesk.AutoCAD.DatabaseServices;
using Autodesk.AutoCAD.EditorInput;
using ClaudeCAD.IPC;

namespace ClaudeCAD.Core
{
    /// <summary>
    /// Reads the current state of the active drawing and returns it as a structured payload.
    /// Must be called on the AutoCAD document thread (document.LockDocument or within a command).
    /// </summary>
    public static class DrawingContextProvider
    {
        public static DrawingContextPayload GetContext()
        {
            var doc = Application.DocumentManager.MdiActiveDocument;
            if (doc == null)
                return new DrawingContextPayload { FileName = "(no document)" };

            var db = doc.Database;

            using var tr = db.TransactionManager.StartOpenCloseTransaction();

            var layers = ReadLayers(db, tr);
            var objectCount = CountModelSpaceObjects(db, tr);
            var selectedCount = GetSelectionCount(doc);

            tr.Commit();

            return new DrawingContextPayload
            {
                FileName      = System.IO.Path.GetFileName(doc.Name),
                Layers        = layers,
                ObjectCount   = objectCount,
                SelectedCount = selectedCount,
                CurrentLayer  = db.Clayer.IsNull ? "" : GetLayerName(db, tr, db.Clayer),
                CurrentSpace  = db.TileMode ? "Model" : "Paper",
                Units         = db.Insunits.ToString()
            };
        }

        private static List<LayerInfo> ReadLayers(Database db, Transaction tr)
        {
            var result = new List<LayerInfo>();
            var lt = tr.GetObject(db.LayerTableId, OpenMode.ForRead) as LayerTable;
            if (lt == null) return result;

            foreach (ObjectId id in lt)
            {
                var layer = tr.GetObject(id, OpenMode.ForRead) as LayerTableRecord;
                if (layer == null) continue;

                result.Add(new LayerInfo
                {
                    Name    = layer.Name,
                    Color   = layer.Color.ColorNameForDisplay,
                    Visible = !layer.IsOff,
                    Frozen  = layer.IsFrozen,
                    Locked  = layer.IsLocked
                });
            }

            return result;
        }

        private static int CountModelSpaceObjects(Database db, Transaction tr)
        {
            var bt = tr.GetObject(db.BlockTableId, OpenMode.ForRead) as BlockTable;
            if (bt == null) return 0;

            var ms = tr.GetObject(bt[BlockTableRecord.ModelSpace], OpenMode.ForRead) as BlockTableRecord;
            if (ms == null) return 0;

            var count = 0;
            foreach (ObjectId _ in ms) count++;
            return count;
        }

        private static int GetSelectionCount(Document doc)
        {
            try
            {
                var ss = doc.Editor.SelectImplied();
                return ss.Status == PromptStatus.OK ? ss.Value.Count : 0;
            }
            catch { return 0; }
        }

        private static string GetLayerName(Database db, Transaction tr, ObjectId layerId)
        {
            try
            {
                var layer = tr.GetObject(layerId, OpenMode.ForRead) as LayerTableRecord;
                return layer?.Name ?? "";
            }
            catch { return ""; }
        }

        /// <summary>
        /// Returns a compact text summary of the drawing context for injection into AI system prompt.
        /// </summary>
        public static string GetContextSummary()
        {
            try
            {
                var ctx = GetContext();
                var sb = new System.Text.StringBuilder();
                sb.AppendLine($"Drawing: {ctx.FileName}");
                sb.AppendLine($"Space: {ctx.CurrentSpace} | Units: {ctx.Units}");
                sb.AppendLine($"Objects in model space: {ctx.ObjectCount}");
                sb.AppendLine($"Selected: {ctx.SelectedCount}");
                sb.AppendLine($"Current layer: {ctx.CurrentLayer}");
                sb.AppendLine($"Layers ({ctx.Layers.Count}):");
                foreach (var l in ctx.Layers)
                    sb.AppendLine($"  - {l.Name} | color:{l.Color} | visible:{l.Visible} | locked:{l.Locked}");
                return sb.ToString();
            }
            catch (Exception ex)
            {
                return $"(context unavailable: {ex.Message})";
            }
        }
    }
}
