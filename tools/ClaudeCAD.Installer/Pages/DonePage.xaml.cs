using System.IO;
using System.Linq;
using System.Windows;
using System.Windows.Controls;
using ClaudeCAD.Installer.Core;

namespace ClaudeCAD.Installer.Pages;

public partial class DonePage : UserControl
{
    public DonePage()
    {
        InitializeComponent();
        Loaded += OnLoaded;
    }

    private void OnLoaded(object sender, RoutedEventArgs e)
    {
        var s = InstallerState.Current;
        var installed = s.Installations.Where(i => i.IsAvailable && i.IsSelected).ToList();
        var versions  = string.Join(" и ", installed.Select(i => i.Year));

        DoneSubLabel.Text = installed.Count > 0
            ? $"ClaudeCAD v{s.Version} установлен для {versions}. Откройте чертёж и нажмите CC, чтобы вызвать ассистента."
            : $"ClaudeCAD v{s.Version} установлен. Запустите AutoCAD и введите команду CC.";

        // Hide launch button if no AutoCAD found
        LaunchBtn.IsEnabled = installed.Count > 0;
    }

    private void DocsBtn_Click(object sender, RoutedEventArgs e)
    {
        var docsPath = Path.Combine(InstallerState.Current.InstallFolder, "README.md");
        if (!File.Exists(docsPath)) docsPath = "https://github.com/claudecad/claudecad";
        try { System.Diagnostics.Process.Start(new System.Diagnostics.ProcessStartInfo(docsPath) { UseShellExecute = true }); }
        catch { }
    }

    private void CloseBtn_Click(object sender, RoutedEventArgs e)
        => Window.GetWindow(this)?.Close();

    private void LaunchBtn_Click(object sender, RoutedEventArgs e)
    {
        var first = InstallerState.Current.Installations
            .FirstOrDefault(i => i.IsAvailable && i.IsSelected);
        if (first != null)
        {
            var acad = Path.Combine(first.Path, "acad.exe");
            try
            {
                System.Diagnostics.Process.Start(new System.Diagnostics.ProcessStartInfo(acad)
                { UseShellExecute = true });
            }
            catch { }
        }
        Window.GetWindow(this)?.Close();
    }
}
