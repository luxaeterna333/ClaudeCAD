using Autodesk.AutoCAD.Runtime;
using ClaudeCAD.UI;

[assembly: ExtensionApplication(typeof(ClaudeCAD.App.ClaudeCADApp))]
[assembly: CommandClass(typeof(ClaudeCAD.App.Commands))]

namespace ClaudeCAD.App
{
    /// <summary>
    /// Plugin entry point. AutoCAD calls Initialize() on load and Terminate() on unload.
    /// </summary>
    public sealed class ClaudeCADApp : IExtensionApplication
    {
        internal static ClaudeCADPalette? Palette { get; private set; }

        public void Initialize()
        {
            Palette = new ClaudeCADPalette();

            // Auto-open on startup
            Palette.Show();
        }

        public void Terminate()
        {
            Palette?.Dispose();
            Palette = null;
        }
    }
}
