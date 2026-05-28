using Autodesk.AutoCAD.Runtime;

namespace ClaudeCAD.App
{
    /// <summary>
    /// AutoCAD command definitions.
    /// Type CLAUDECAD or CCAD in the command line to open/toggle the panel.
    /// </summary>
    public sealed class Commands
    {
        [CommandMethod("CLAUDECAD", CommandFlags.Session)]
        public void OpenPanel()
        {
            ClaudeCADApp.Palette?.Toggle();
        }

        [CommandMethod("CCAD", CommandFlags.Session)]
        public void OpenPanelShort() => OpenPanel();

        [CommandMethod("CCAD_SHOW", CommandFlags.Session)]
        public void ShowPanel()
        {
            ClaudeCADApp.Palette?.Show();
        }

        [CommandMethod("CCAD_HIDE", CommandFlags.Session)]
        public void HidePanel()
        {
            ClaudeCADApp.Palette?.Hide();
        }
    }
}
