using System.IO;
using Autodesk.AutoCAD.ApplicationServices;
using Autodesk.AutoCAD.Runtime;
using ClaudeCAD.Core.License;
using ClaudeCAD.Core.Logging;
using ClaudeCAD.Core.Storage;
using ClaudeCAD.Plugin.IPC;
using ClaudeCAD.Plugin.Palette;

[assembly: ExtensionApplication(typeof(ClaudeCAD.Plugin.PluginApp))]
[assembly: CommandClass(typeof(ClaudeCAD.Plugin.Commands.ClaudeCADCommands))]

namespace ClaudeCAD.Plugin;

public sealed class PluginApp : IExtensionApplication
{
    private static PluginApp? _instance;
    public static PluginApp Instance => _instance!;

    private PipeServer? _pipeServer;
    private ClaudeCADPalette? _palette;

    public static string PluginDirectory =>
        Path.GetDirectoryName(typeof(PluginApp).Assembly.Location)!;

    public void Initialize()
    {
        _instance = this;

        // Logging — independent step
        try
        {
            AppLogger.Initialize(Path.Combine(
                Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData),
                "ClaudeCAD", "logs", "claudecad-.log"));
            AppLogger.Info("ClaudeCAD initializing...");
        }
        catch { }

        // License — must run before DB so DEBUG bypass works without SQLite
        try
        {
            LicenseManager.Instance.LoadCached();
        }
        catch (System.Exception ex)
        {
            try { AppLogger.Error(ex, "License load failed"); } catch { }
        }

        // Database — failure is non-fatal for core functionality
        try
        {
            Database.Initialize();
        }
        catch (System.Exception ex)
        {
            try { AppLogger.Error(ex, "Database init failed (non-fatal)"); } catch { }
        }

        // IPC + palette
        try
        {
            _pipeServer = new PipeServer();
            _pipeServer.Start();
            AcadApp.Idle += OnFirstIdle;
            AppLogger.Info("ClaudeCAD initialized OK");
            WriteToCommandLine("\nClaudeCAD loaded. Команды: CLAUDECAD / CC / CCTOGGLE\n");
        }
        catch (System.Exception ex)
        {
            var msg = $"\nClaudeCAD ERROR: {ex.Message}\nСм. лог: %APPDATA%\\ClaudeCAD\\logs\\\n";
            WriteToCommandLine(msg);
            try { AppLogger.Error(ex, "ClaudeCAD failed to initialize"); } catch { }
        }
    }

    private static void WriteToCommandLine(string message)
    {
        try
        {
            var doc = AcadApp.DocumentManager.MdiActiveDocument;
            doc?.Editor.WriteMessage(message);
        }
        catch { }
    }

    private void OnFirstIdle(object? sender, EventArgs e)
    {
        AcadApp.Idle -= OnFirstIdle;
        _palette = new ClaudeCADPalette();
        _palette.Register();
    }

    public void Terminate()
    {
        AppLogger.Info("ClaudeCAD shutting down");
        _pipeServer?.Stop();
        Database.Shutdown();
    }

    public PipeServer? PipeServer => _pipeServer;
    public ClaudeCADPalette? Palette => _palette;
}
