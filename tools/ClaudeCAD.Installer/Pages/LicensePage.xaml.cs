using System;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Media;
using ClaudeCAD.Installer.Core;

namespace ClaudeCAD.Installer.Pages;

public partial class LicensePage : UserControl
{
    public event Action<bool>? AcceptChanged;
    private bool _scrolledToBottom;

    public LicensePage() => InitializeComponent();

    private void LicenseScroll_ScrollChanged(object sender, ScrollChangedEventArgs e)
    {
        if (_scrolledToBottom) return;

        var sv = (ScrollViewer)sender;
        if (sv.VerticalOffset >= sv.ScrollableHeight - 5)
        {
            _scrolledToBottom = true;
            AcceptCheck.IsEnabled = true;
            AcceptLabel.Foreground = (Brush)FindResource("B.Fg");
        }
    }

    private void AcceptCheck_Changed(object sender, RoutedEventArgs e)
    {
        var accepted = AcceptCheck.IsChecked == true;
        InstallerState.Current.LicenseAccepted = accepted;
        AcceptChanged?.Invoke(accepted);
    }

    private void AcceptLabel_Click(object sender, System.Windows.Input.MouseButtonEventArgs e)
    {
        if (AcceptCheck.IsEnabled)
            AcceptCheck.IsChecked = !AcceptCheck.IsChecked;
    }
}
