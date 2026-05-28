using System.Collections.Generic;
using System.ComponentModel;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Input;
using System.Windows.Media;
using ClaudeCAD.Installer.Core;

namespace ClaudeCAD.Installer.Pages;

public partial class ParametersPage : UserControl
{
    private List<VersionVM> _vms = [];

    public ParametersPage()
    {
        InitializeComponent();
        Loaded += OnLoaded;
    }

    private void OnLoaded(object sender, RoutedEventArgs e)
    {
        FolderBox.Text = InstallerState.Current.InstallFolder;
        _vms = InstallerState.Current.Installations.ConvertAll(i => new VersionVM(i));
        VersionList.ItemsSource = _vms;

        if (_vms.Count == 0)
        {
            NoAcadHint.Visibility   = Visibility.Visible;
            VersionList.Visibility  = Visibility.Collapsed;
        }
    }

    private void BrowseBtn_Click(object sender, RoutedEventArgs e)
    {
        var dlg = new Microsoft.Win32.OpenFolderDialog
        {
            Title = "Выберите папку для установки",
            InitialDirectory = FolderBox.Text,
        };
        if (dlg.ShowDialog() == true)
        {
            FolderBox.Text = dlg.FolderName;
            InstallerState.Current.InstallFolder = dlg.FolderName;
        }
    }

    private void FolderBox_TextChanged(object sender, TextChangedEventArgs e)
        => InstallerState.Current.InstallFolder = FolderBox.Text;

    private void VersionRow_Click(object sender, MouseButtonEventArgs e)
    {
        if (sender is FrameworkElement fe && fe.DataContext is VersionVM vm)
            vm.Toggle();
    }
}

// ── VersionVM ────────────────────────────────────────────────────────────────

public class VersionVM : INotifyPropertyChanged
{
    public event PropertyChangedEventHandler? PropertyChanged;

    private readonly AcadInstall _model;

    public VersionVM(AcadInstall model) => _model = model;

    public string Year     => _model.Year;
    public string PathText => _model.IsAvailable ? _model.Path : "— не установлен";

    public void Toggle()
    {
        if (!_model.IsAvailable) return;
        _model.IsSelected = !_model.IsSelected;
        Notify();
    }

    private void Notify()
    {
        foreach (var p in new[] { "RowBackground","RowBorder","CheckBorder","CheckBg","CheckVis","YearColor" })
            PropertyChanged?.Invoke(this, new PropertyChangedEventArgs(p));
    }

    public Cursor RowCursor => _model.IsAvailable ? Cursors.Hand : Cursors.Arrow;

    public Brush RowBackground => _model.IsSelected
        ? new SolidColorBrush(Color.FromRgb(0x2A, 0x1A, 0x0E))
        : new SolidColorBrush(Color.FromRgb(0x1E, 0x1E, 0x1E));

    public Brush RowBorder => _model.IsSelected
        ? new SolidColorBrush(Color.FromRgb(0xD9, 0x77, 0x57))
        : new SolidColorBrush(Color.FromRgb(0x2D, 0x2D, 0x2D));

    public Brush CheckBorder => _model.IsSelected
        ? new SolidColorBrush(Color.FromRgb(0xD9, 0x77, 0x57))
        : new SolidColorBrush(Color.FromRgb(0x4A, 0x4A, 0x4A));

    public Brush CheckBg => _model.IsSelected
        ? new SolidColorBrush(Color.FromRgb(0x3D, 0x22, 0x18))
        : Brushes.Transparent;

    public Visibility CheckVis => _model.IsSelected ? Visibility.Visible : Visibility.Collapsed;

    public Brush YearColor => _model.IsAvailable
        ? new SolidColorBrush(Color.FromRgb(0xE8, 0xE6, 0xE3))
        : new SolidColorBrush(Color.FromRgb(0x54, 0x52, 0x50));

    public Visibility UnavailVis => _model.IsAvailable ? Visibility.Collapsed : Visibility.Visible;
}
