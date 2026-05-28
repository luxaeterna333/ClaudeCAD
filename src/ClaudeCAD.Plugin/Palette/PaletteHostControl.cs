using System.IO;
using System.Text.Json;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;
using ClaudeCAD.Core.Logging;
using ClaudeCAD.Plugin.IPC;

namespace ClaudeCAD.Plugin.Palette;

/// <summary>
/// WinForms UserControl that hosts WebView2 and bridges JS ↔ PipeServer.
/// WinForms (not WPF) is required because AutoCAD PaletteSet is WinForms-based.
///
/// Message flow:
///   UI → Plugin : WebMessageReceived → PipeServer.DispatchAsync → IpcRouter.HandleAsync
///   Plugin → UI : IpcRouter.Send → PipeServer.SendToUi → OutgoingMessage → ForwardToWebView
///
/// Using a dedicated OutgoingMessage event (not MessageReceived) avoids the
/// multicast delegate fire-and-forget issue where the last subscriber's Task is
/// the only one awaited.
/// </summary>
public sealed class PaletteHostControl : UserControl
{
    private readonly WebView2 _webView;
    private bool _initialized;

    public PaletteHostControl()
    {
        _webView = new WebView2 { Dock = DockStyle.Fill };
        Controls.Add(_webView);
        Load += OnLoad;
    }

    private async void OnLoad(object? sender, EventArgs e)
    {
        if (_initialized) return;
        _initialized = true;

        try
        {
            var userDataFolder = Path.Combine(
                Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData),
                "ClaudeCAD", "webview2");

            var env = await CoreWebView2Environment.CreateAsync(null, userDataFolder);
            await _webView.EnsureCoreWebView2Async(env);

#if DEBUG
            _webView.CoreWebView2.Settings.AreDevToolsEnabled = true;
#else
            _webView.CoreWebView2.Settings.AreDevToolsEnabled = false;
#endif
            _webView.CoreWebView2.Settings.IsStatusBarEnabled = false;

            // Incoming: UI → Plugin
            _webView.CoreWebView2.WebMessageReceived += OnWebMessageReceived;

            // Outgoing: Plugin → UI via dedicated channel (no multicast ordering issues)
            PluginApp.Instance.PipeServer!.OutgoingMessage += ForwardToWebView;

            var uiFolder = Path.Combine(PluginApp.PluginDirectory, "ui");
            if (!Directory.Exists(uiFolder))
                throw new DirectoryNotFoundException($"UI folder not found: {uiFolder}");

            _webView.CoreWebView2.SetVirtualHostNameToFolderMapping(
                "claudecad.local", uiFolder,
                CoreWebView2HostResourceAccessKind.Allow);

            _webView.CoreWebView2.Navigate("https://claudecad.local/index.html");
            AppLogger.Info("WebView2 loaded: {Folder}", uiFolder);
        }
        catch (Exception ex)
        {
            AppLogger.Error(ex, "WebView2 initialization failed");
            ShowError(ex);
        }
    }

    private void OnWebMessageReceived(object? sender, CoreWebView2WebMessageReceivedEventArgs e)
    {
        try
        {
            var json = e.TryGetWebMessageAsString();
            var msg = JsonSerializer.Deserialize<IpcMessage>(json);
            if (msg != null)
                _ = PluginApp.Instance.PipeServer?.DispatchAsync(msg);
        }
        catch (Exception ex)
        {
            AppLogger.Warn("WebView2 message parse error: {Err}", ex.Message);
        }
    }

    /// <summary>Receives outgoing plugin messages and posts them to the WebView2 page.</summary>
    private void ForwardToWebView(IpcMessage msg)
    {
        // _initialized — plain bool, безопасно с любого потока.
        // IsHandleCreated/IsDisposed/CoreWebView2 — только UI thread (проверяем внутри Post).
        if (!_initialized) return;

        void Post()
        {
            try
            {
                if (_webView.IsDisposed || _webView.CoreWebView2 == null) return;
                _webView.CoreWebView2.PostWebMessageAsString(JsonSerializer.Serialize(msg));
            }
            catch (Exception ex) { AppLogger.Warn("WebView2 post error: {Err}", ex.Message); }
        }

        try
        {
            // BeginInvoke на контроле без Handle или после Dispose → AV.
            if (!IsHandleCreated || IsDisposed) return;
            if (InvokeRequired) BeginInvoke(new Action(Post));
            else Post();
        }
        catch (Exception ex)
        {
            AppLogger.Warn("ForwardToWebView invoke failed: {Err}", ex.Message);
        }
    }

    private void ShowError(Exception ex)
    {
        _webView.Visible = false;
        Controls.Add(new Label
        {
            Text = $"ClaudeCAD UI Error:\n{ex.Message}",
            Dock = DockStyle.Fill,
            BackColor = System.Drawing.Color.FromArgb(18, 18, 18),
            ForeColor = System.Drawing.Color.White,
            Font = new System.Drawing.Font("Segoe UI", 10f),
            TextAlign = System.Drawing.ContentAlignment.MiddleCenter,
        });
    }
}
