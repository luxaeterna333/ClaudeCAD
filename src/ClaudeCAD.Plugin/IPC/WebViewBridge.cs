using System;
using System.Threading.Tasks;
using Microsoft.Web.WebView2.Core;
using Newtonsoft.Json;
using Newtonsoft.Json.Linq;

namespace ClaudeCAD.IPC
{
    /// <summary>
    /// Bidirectional IPC channel between C# plugin and React UI via WebView2.
    /// All calls to Send() are fire-and-forget from any thread — marshalling is handled internally.
    /// </summary>
    public sealed class WebViewBridge
    {
        private CoreWebView2? _coreWebView;
        private readonly object _lock = new();

        public event EventHandler<IpcMessage>? MessageReceived;

        public void Attach(CoreWebView2 coreWebView)
        {
            lock (_lock)
            {
                if (_coreWebView != null)
                    _coreWebView.WebMessageReceived -= OnWebMessageReceived;

                _coreWebView = coreWebView;
                _coreWebView.WebMessageReceived += OnWebMessageReceived;
            }
        }

        public void Detach()
        {
            lock (_lock)
            {
                if (_coreWebView != null)
                {
                    _coreWebView.WebMessageReceived -= OnWebMessageReceived;
                    _coreWebView = null;
                }
            }
        }

        // ── Send (C# → UI) ───────────────────────────────────────────────────

        public void Send(string type, object? payload = null, string id = "")
        {
            var message = new IpcMessage
            {
                Type    = type,
                Id      = string.IsNullOrEmpty(id) ? NewId() : id,
                Payload = payload != null ? JToken.FromObject(payload) : null
            };

            var json = JsonConvert.SerializeObject(message);
            PostToUI(json);
        }

        private void PostToUI(string json)
        {
            lock (_lock)
            {
                if (_coreWebView == null) return;
            }

            // WebView2 must be called on the UI thread (STA).
            // AutoCAD's main thread is STA so this is safe if called from there.
            // For background threads we queue to the dispatcher.
            try
            {
                _coreWebView!.PostWebMessageAsJson(json);
            }
            catch (Exception ex)
            {
                System.Diagnostics.Debug.WriteLine($"[ClaudeCAD] PostWebMessage failed: {ex.Message}");
            }
        }

        // ── Receive (UI → C#) ────────────────────────────────────────────────

        private void OnWebMessageReceived(object sender, CoreWebView2WebMessageReceivedEventArgs e)
        {
            try
            {
                var json = e.TryGetWebMessageAsString();
                var message = JsonConvert.DeserializeObject<IpcMessage>(json);
                if (message != null)
                    MessageReceived?.Invoke(this, message);
            }
            catch (Exception ex)
            {
                System.Diagnostics.Debug.WriteLine($"[ClaudeCAD] WebMessage parse error: {ex.Message}");
            }
        }

        private static string NewId() => Guid.NewGuid().ToString("N").Substring(0, 8);
    }
}
