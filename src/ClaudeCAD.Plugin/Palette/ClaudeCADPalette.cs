using Autodesk.AutoCAD.Windows;
using ClaudeCAD.Plugin.IPC;

namespace ClaudeCAD.Plugin.Palette;

/// <summary>
/// Dockable palette that hosts a WinForms WebView2 control serving the React UI.
/// Uses WinForms WebView2 directly (no ElementHost) so WebView2 renders correctly
/// inside AutoCAD's WinForms-based PaletteSet.
/// </summary>
public sealed class ClaudeCADPalette
{
    private PaletteSet? _paletteSet;

    private static readonly Guid PaletteSetGuid = new("7C4A8E1B-2D3F-4E5A-9B6C-1D2E3F4A5B6C");

    public void Register()
    {
        var host = new PaletteHostControl();

        _paletteSet = new PaletteSet("ClaudeCAD", PaletteSetGuid)
        {
            Size = new System.Drawing.Size(460, 800),
            Visible = false,
            MinimumSize = new System.Drawing.Size(380, 480),
            Style = PaletteSetStyles.ShowPropertiesMenu
                  | PaletteSetStyles.ShowAutoHideButton
                  | PaletteSetStyles.ShowCloseButton
        };

        _paletteSet.Add("ClaudeCAD", host);
        _paletteSet.StateChanged += OnStateChanged;

        // Wire IPC router
        var router = new IpcRouter(PluginApp.Instance.PipeServer!);
        _ = router;
    }

    public void Show()
    {
        if (_paletteSet == null) return;
        _paletteSet.Visible = true;
    }

    public void Hide()
    {
        if (_paletteSet == null) return;
        _paletteSet.Visible = false;
    }

    public void Toggle()
    {
        if (_paletteSet == null) return;
        _paletteSet.Visible = !_paletteSet.Visible;
    }

    private void OnStateChanged(object? sender, PaletteSetStateEventArgs e) { }
}
