using Autodesk.AutoCAD.ApplicationServices;
using Autodesk.AutoCAD.DatabaseServices;
using Autodesk.AutoCAD.EditorInput;
using Autodesk.AutoCAD.Runtime;
using ClaudeCAD.Core.License;
using ClaudeCAD.Plugin.Drawing;
using ClaudeCAD.Plugin.IPC;
using ClaudeCAD.Plugin.Palette;
using System.Text.Json;

namespace ClaudeCAD.Plugin.Commands;

public class ClaudeCADCommands
{
    /// <summary>Opens / shows the ClaudeCAD panel. CLAUDECAD or CC</summary>
    [CommandMethod("CLAUDECAD", CommandFlags.Session)]
    public void OpenPanel()
    {
        if (PluginApp.Instance == null)
        {
            AcadApp.ShowAlertDialog("ClaudeCAD: плагин не инициализирован. Перезагрузите DLL через NETLOAD.");
            return;
        }
        if (!LicenseManager.Instance.IsValid)
        {
            ShowLicensePrompt();
            return;
        }
        PluginApp.Instance.Palette?.Show();
    }

    [CommandMethod("CC", CommandFlags.Session)]
    public void OpenPanelShort() => OpenPanel();

    /// <summary>Toggle the panel. CCTOGGLE</summary>
    [CommandMethod("CCTOGGLE", CommandFlags.Session)]
    public void TogglePanel() => PluginApp.Instance?.Palette?.Toggle();

    /// <summary>Push current selection context to AI. CCCONTEXT</summary>
    [CommandMethod("CCCONTEXT", CommandFlags.Modal)]
    public void PushContext()
    {
        if (PluginApp.Instance == null || !LicenseManager.Instance.IsValid) return;
        var doc = AcadApp.DocumentManager.MdiActiveDocument;
        if (doc == null) return;

        var ctx = DrawingContextBuilder.BuildSelectionContext(doc);
        var json = JsonSerializer.Serialize(ctx);

        PluginApp.Instance.PipeServer?.Broadcast(new IpcMessage
        {
            Type = IpcMessageType.DrawingContext,
            Payload = json
        });
    }

    /// <summary>Run an AI-generated AutoLISP expression. CCLISP</summary>
    [CommandMethod("CCLISP", CommandFlags.Modal)]
    public void RunLisp()
    {
        var doc = AcadApp.DocumentManager.MdiActiveDocument;
        if (doc == null) return;
        var ed = doc.Editor;
        var res = ed.GetString("\nВведите выражение LISP: ");
        if (res.Status != PromptStatus.OK) return;

        AutoLISP.LispExecutor.Execute(doc, res.StringResult);
    }

    /// <summary>Undo last AI operation. CCUNDO</summary>
    [CommandMethod("CCUNDO", CommandFlags.Modal)]
    public void UndoLastAi()
    {
        var doc = AcadApp.DocumentManager.MdiActiveDocument;
        doc?.SendStringToExecute("_.UNDO 1 ", false, false, false);
    }

    /// <summary>Show plugin diagnostic status. CCSTATUS</summary>
    [CommandMethod("CCSTATUS", CommandFlags.Session)]
    public void ShowStatus()
    {
        var instance = PluginApp.Instance;
        var lines = new System.Text.StringBuilder();
        lines.AppendLine("\n=== ClaudeCAD Status ===");
        lines.AppendLine($"Plugin instance: {(instance != null ? "OK" : "NULL - перезагрузите DLL")}");
        lines.AppendLine($"Pipe server: {(instance?.PipeServer != null ? "running" : "not running")}");
        lines.AppendLine($"Palette: {(instance?.Palette != null ? "created" : "not yet created")}");
        lines.AppendLine($"License: {(LicenseManager.Instance.IsValid ? $"valid ({LicenseManager.Instance.Current.Plan})" : "not activated")}");
        lines.AppendLine($"Log: %APPDATA%\\ClaudeCAD\\logs\\");
        lines.AppendLine("========================");

        var doc = AcadApp.DocumentManager.MdiActiveDocument;
        if (doc != null)
            doc.Editor.WriteMessage(lines.ToString());
        else
            AcadApp.ShowAlertDialog(lines.ToString());
    }

    private static void ShowLicensePrompt()
    {
        AcadApp.ShowAlertDialog(
            "ClaudeCAD: требуется активная лицензия.\n" +
            "Введите ключ в настройках плагина или купите на сайте.");
    }
}
