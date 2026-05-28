using System;
using System.IO;
using System.Reflection;
using System.Windows.Forms;
using System.Windows.Forms.Integration;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;
using Autodesk.AutoCAD.ApplicationServices;
using Autodesk.AutoCAD.Windows;
using ClaudeCAD.Core;
using ClaudeCAD.IPC;
using ClaudeCAD.Services;

namespace ClaudeCAD.UI
{
    public sealed class ClaudeCADPalette : IDisposable
    {
        private PaletteSet?        _paletteSet;
        private WebView2?          _webView;
        private WebViewBridge?     _bridge;
        private MessageDispatcher? _dispatcher;
        private SelectionMonitor?  _monitor;

        public void Show()
        {
            if (_paletteSet != null)
            {
                _paletteSet.Visible = true;
                return;
            }

            _paletteSet = new PaletteSet("ClaudeCAD", new Guid("A2F3E1B4-9C5D-4E8A-B2F1-3D7E9A2C5F8B"))
            {
                Style       = PaletteSetStyles.ShowAutoHideButton
                            | PaletteSetStyles.ShowCloseButton
                            | PaletteSetStyles.Snappable,
                MinimumSize = new System.Drawing.Size(380, 600),
                DockEnabled = DockSides.Left | DockSides.Right | DockSides.None
            };

            var host = CreateHostControl();
            _paletteSet.Add("AI Assistant", host);
            _paletteSet.Visible = true;
        }

        public void Hide()
        {
            if (_paletteSet != null)
                _paletteSet.Visible = false;
        }

        public void Toggle()
        {
            if (_paletteSet == null || !_paletteSet.Visible)
                Show();
            else
                Hide();
        }

        // ── WinForms UserControl containing WebView2 ─────────────────────────

        private UserControl CreateHostControl()
        {
            var panel = new UserControl { Dock = DockStyle.Fill };

            _webView = new WebView2 { Dock = DockStyle.Fill };
            panel.Controls.Add(_webView);

            _webView.HandleCreated += async (s, e) =>
            {
                try
                {
                    var userDataFolder = Path.Combine(
                        Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
                        "ClaudeCAD", "WebView2");

                    var env = await CoreWebView2Environment.CreateAsync(null, userDataFolder);
                    await _webView.EnsureCoreWebView2Async(env);

                    SetupBridge();
                    LoadUI();
                }
                catch (Exception ex)
                {
                    MessageBox.Show(
                        "ClaudeCAD: WebView2 init failed.\n\n" + ex.Message,
                        "ClaudeCAD Error",
                        MessageBoxButtons.OK,
                        MessageBoxIcon.Error);
                }
            };

            return panel;
        }

        private void SetupBridge()
        {
            _bridge     = new WebViewBridge();
            _bridge.Attach(_webView!.CoreWebView2);

            var executor  = new AutoCADCommandExecutor();
            var aiService = new AIService();
            _dispatcher   = new MessageDispatcher(_bridge, executor, aiService);

            _monitor = new SelectionMonitor();
            _monitor.DrawingChanged   += (_, ctx) => _bridge.Send(OutboundMessageType.DrawingContextUpdate, ctx);
            _monitor.SelectionChanged += (_, sel)  => _bridge.Send(OutboundMessageType.SelectionChanged, sel);
            _monitor.Attach();

            _webView!.CoreWebView2.DOMContentLoaded += (_, _2) =>
            {
                var ctx = DrawingContextProvider.GetContext();
                _bridge.Send(OutboundMessageType.DrawingContextUpdate, ctx);
            };
        }

        private void LoadUI()
        {
#if DEBUG
            _webView!.CoreWebView2.Navigate("http://localhost:5173");
#else
            var uiFolder = GetOrExtractUI();
            _webView!.CoreWebView2.SetVirtualHostNameToFolderMapping(
                "claudecad.local", uiFolder, CoreWebView2HostResourceAccessKind.Allow);
            _webView!.CoreWebView2.Navigate("https://claudecad.local/index.html");
#endif
        }

        private static string GetOrExtractUI()
        {
            var targetDir = Path.Combine(
                Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
                "ClaudeCAD", "UI");

            Directory.CreateDirectory(targetDir);

            var asm = Assembly.GetExecutingAssembly();
            foreach (var resName in asm.GetManifestResourceNames())
            {
                if (!resName.Contains(".UI.")) continue;

                // Convert resource name to relative path
                var rel = resName;
                rel = rel.Replace("ClaudeCAD.Plugin.UI.", "");
                // Last segment: restore extension (last dot becomes path separator except the actual extension)
                // Simple heuristic: split on dot, last part is extension
                var parts = rel.Split('.');
                string filePath;
                if (parts.Length >= 2)
                {
                    var ext  = parts[parts.Length - 1];
                    var name = string.Join(".", parts, 0, parts.Length - 1).Replace('.', Path.DirectorySeparatorChar);
                    filePath = name + "." + ext;
                }
                else
                {
                    filePath = rel;
                }

                var outPath = Path.Combine(targetDir, filePath);
                Directory.CreateDirectory(Path.GetDirectoryName(outPath)!);

                using var stream = asm.GetManifestResourceStream(resName)!;
                using var file   = File.Create(outPath);
                stream.CopyTo(file);
            }

            return targetDir;
        }

        public void Dispose()
        {
            _monitor?.Dispose();
            _bridge?.Detach();
            _webView?.Dispose();
            _paletteSet?.Dispose();
        }
    }
}
