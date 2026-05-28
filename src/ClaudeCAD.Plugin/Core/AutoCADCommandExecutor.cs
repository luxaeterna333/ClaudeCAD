using System;
using System.Collections.Generic;
using System.Threading;
using System.Threading.Tasks;
using Autodesk.AutoCAD.ApplicationServices;
using Autodesk.AutoCAD.DatabaseServices;
using Autodesk.AutoCAD.EditorInput;

namespace ClaudeCAD.Core
{
    /// <summary>
    /// Executes AutoCAD commands safely on the document's execution context.
    /// Supports undo grouping so AI-generated sequences can be rolled back atomically.
    /// </summary>
    public sealed class AutoCADCommandExecutor
    {
        private readonly List<string> _undoGroupStack = new();

        // ── Public API ───────────────────────────────────────────────────────

        /// <summary>
        /// Run a native AutoCAD command (e.g. "ZOOM", "LAYER").
        /// Returns (success, message). Must be called on the document thread.
        /// </summary>
        public (bool success, string message) Execute(string command, string args = "")
        {
            var doc = Application.DocumentManager.MdiActiveDocument;
            if (doc == null)
                return (false, "No active document.");

            try
            {
                using (doc.LockDocument())
                {
                    // Build full command string with trailing space/enter to confirm
                    var full = string.IsNullOrWhiteSpace(args)
                        ? $"{command} "
                        : $"{command} {args} ";

                    doc.SendStringToExecute(full, true, false, false);
                }

                return (true, $"Command '{command}' sent.");
            }
            catch (Exception ex)
            {
                return (false, $"Command failed: {ex.Message}");
            }
        }

        /// <summary>
        /// Run an AutoLISP expression on the active document.
        /// </summary>
        public (bool success, string message) ExecuteLisp(string lisp)
        {
            var doc = Application.DocumentManager.MdiActiveDocument;
            if (doc == null)
                return (false, "No active document.");

            try
            {
                using (doc.LockDocument())
                {
                    doc.SendStringToExecute($"(progn {lisp}) ", true, false, false);
                }

                return (true, "LISP expression sent.");
            }
            catch (Exception ex)
            {
                return (false, $"LISP failed: {ex.Message}");
            }
        }

        /// <summary>
        /// Begin an undo group so all subsequent AI commands appear as one undo step.
        /// </summary>
        public void BeginUndoGroup(string groupName = "ClaudeCAD")
        {
            var doc = Application.DocumentManager.MdiActiveDocument;
            if (doc == null) return;

            _undoGroupStack.Add(groupName);
            using (doc.LockDocument())
                doc.SendStringToExecute("_.UNDO _Begin ", true, false, false);
        }

        /// <summary>
        /// End the current undo group.
        /// </summary>
        public void EndUndoGroup()
        {
            if (_undoGroupStack.Count == 0) return;

            var doc = Application.DocumentManager.MdiActiveDocument;
            if (doc == null) return;

            _undoGroupStack.RemoveAt(_undoGroupStack.Count - 1);
            using (doc.LockDocument())
                doc.SendStringToExecute("_.UNDO _End ", true, false, false);
        }

        /// <summary>
        /// Undo the last undo group created by ClaudeCAD.
        /// </summary>
        public void UndoLastGroup()
        {
            var doc = Application.DocumentManager.MdiActiveDocument;
            if (doc == null) return;

            using (doc.LockDocument())
                doc.SendStringToExecute("_.UNDO _Back ", true, false, false);
        }

        // ── Layer helpers ────────────────────────────────────────────────────

        public (bool, string) SetCurrentLayer(string name)
        {
            return Execute("-LAYER", $"S {name} ");
        }

        public (bool, string) CreateLayer(string name, short colorIndex = 7)
        {
            return Execute("-LAYER", $"N {name} C {colorIndex} {name} ");
        }

        // ── Selection helpers ────────────────────────────────────────────────

        public SelectionResult GetCurrentSelection()
        {
            var doc = Application.DocumentManager.MdiActiveDocument;
            if (doc == null) return new SelectionResult();

            var ss = doc.Editor.SelectImplied();
            if (ss.Status != PromptStatus.OK)
                return new SelectionResult { Count = 0 };

            var result = new SelectionResult { Count = ss.Value.Count };

            using var tr = doc.Database.TransactionManager.StartOpenCloseTransaction();
            foreach (SelectedObject so in ss.Value)
            {
                if (so == null) continue;
                try
                {
                    var ent = tr.GetObject(so.ObjectId, OpenMode.ForRead) as Entity;
                    if (ent == null) continue;
                    result.Objects.Add(new IPC.SelectedObjectInfo
                    {
                        Handle = ent.Handle.ToString(),
                        Type   = ent.GetType().Name,
                        Layer  = ent.Layer,
                        Properties = GetEntityProperties(ent)
                    });
                }
                catch { /* skip unreadable objects */ }
            }
            tr.Commit();
            return result;
        }

        private static Dictionary<string, string> GetEntityProperties(Entity ent)
        {
            var props = new Dictionary<string, string>
            {
                ["color"] = ent.Color.ColorNameForDisplay,
                ["linetype"] = ent.Linetype
            };

            switch (ent)
            {
                case Line line:
                    props["length"] = line.Length.ToString("F4");
                    props["startX"] = line.StartPoint.X.ToString("F4");
                    props["startY"] = line.StartPoint.Y.ToString("F4");
                    props["endX"]   = line.EndPoint.X.ToString("F4");
                    props["endY"]   = line.EndPoint.Y.ToString("F4");
                    break;
                case Circle circle:
                    props["radius"]  = circle.Radius.ToString("F4");
                    props["centerX"] = circle.Center.X.ToString("F4");
                    props["centerY"] = circle.Center.Y.ToString("F4");
                    break;
                case Arc arc:
                    props["radius"]     = arc.Radius.ToString("F4");
                    props["startAngle"] = (arc.StartAngle * 180.0 / Math.PI).ToString("F2");
                    props["endAngle"]   = (arc.EndAngle * 180.0 / Math.PI).ToString("F2");
                    break;
                case BlockReference br:
                    props["blockName"] = br.Name;
                    props["scaleX"] = br.ScaleFactors.X.ToString("F4");
                    props["scaleY"] = br.ScaleFactors.Y.ToString("F4");
                    break;
                case DBText txt:
                    props["text"]   = txt.TextString;
                    props["height"] = txt.Height.ToString("F4");
                    break;
                case MText mt:
                    props["text"]   = mt.Contents;
                    props["height"] = mt.TextHeight.ToString("F4");
                    break;
            }

            return props;
        }
    }

    public class SelectionResult
    {
        public int Count { get; set; }
        public List<IPC.SelectedObjectInfo> Objects { get; set; } = new();
    }
}
