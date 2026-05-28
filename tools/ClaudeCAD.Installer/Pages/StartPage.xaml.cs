using System.Linq;
using System.Windows;
using System.Windows.Controls;
using ClaudeCAD.Installer.Core;

namespace ClaudeCAD.Installer.Pages;

public partial class StartPage : UserControl
{
    public StartPage()
    {
        InitializeComponent();
        Loaded += OnLoaded;
    }

    private void OnLoaded(object sender, RoutedEventArgs e)
    {
        var s = InstallerState.Current;
        VersionLabel.Text = $"v{s.Version} (build {s.BuildNum}) · Claude Sonnet 4";

        var available = s.Installations.Where(i => i.IsAvailable).ToList();
        if (available.Count > 0)
        {
            var names = string.Join(" и ", available.Select(i => i.Year));
            DetectedText.Text = $"Обнаружен {names} на этом компьютере";
            DetectedBadge.Visibility = Visibility.Visible;
            NoAcadBadge.Visibility   = Visibility.Collapsed;
        }
        else
        {
            DetectedBadge.Visibility = Visibility.Collapsed;
            NoAcadBadge.Visibility   = Visibility.Visible;
        }
    }
}
