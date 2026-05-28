using System.Collections.Generic;
using System.Windows;
using System.Windows.Media;
using ClaudeCAD.Installer.Core;
using ClaudeCAD.Installer.Pages;

namespace ClaudeCAD.Installer;

public partial class MainWindow : Window
{
    private readonly List<StepVM> _steps;
    private int _currentStep = 0;

    private readonly StartPage      _pageStart;
    private readonly LicensePage    _pageLicense;
    private readonly ParametersPage _pageParams;
    private readonly InstallPage    _pageInstall;
    private readonly DonePage       _pageDone;

    public MainWindow()
    {
        InitializeComponent();

        _steps =
        [
            new(1, "Старт"),
            new(2, "Лицензия"),
            new(3, "Параметры"),
            new(4, "Установка"),
            new(5, "Готово"),
        ];
        StepperItems.ItemsSource = _steps;

        // Detect AutoCAD
        InstallerState.Current.Installations = AutoCADDetector.Detect();

        // Create pages
        _pageStart   = new StartPage();
        _pageLicense = new LicensePage();
        _pageParams  = new ParametersPage();
        _pageInstall = new InstallPage();
        _pageDone    = new DonePage();

        // Wire up install page completion
        _pageInstall.InstallCompleted += () => GoTo(4);

        NavigateTo(0);
    }

    // ── Navigation ─────────────────────────────────────────────────────────

    private void NavigateTo(int index)
    {
        _currentStep = index;

        for (int i = 0; i < _steps.Count; i++)
            _steps[i].SetState(i < index ? StepState.Done
                             : i == index ? StepState.Active
                             : StepState.Pending);

        PageContent.Content = index switch
        {
            0 => _pageStart,
            1 => _pageLicense,
            2 => _pageParams,
            3 => _pageInstall,
            4 => _pageDone,
            _ => _pageStart
        };

        // Update buttons
        BtnBack.Visibility   = index is > 0 and < 4 ? Visibility.Visible : Visibility.Collapsed;
        BtnCancel.Visibility = index < 4 ? Visibility.Visible : Visibility.Collapsed;

        switch (index)
        {
            case 0:
                BtnNext.Content    = "Далее →";
                BtnNext.Visibility = Visibility.Visible;
                BtnNext.IsEnabled  = true;
                StatusLabel.Text   = "";
                break;
            case 1:
                BtnNext.Content    = "Далее →";
                BtnNext.Visibility = Visibility.Visible;
                BtnNext.IsEnabled  = false;
                _pageLicense.AcceptChanged += accepted => BtnNext.IsEnabled = accepted;
                StatusLabel.Text   = "";
                break;
            case 2:
                BtnNext.Content    = "Установить";
                BtnNext.Visibility = Visibility.Visible;
                BtnNext.IsEnabled  = true;
                StatusLabel.Text   = $"~184 МБ свободно после установки";
                break;
            case 3:
                BtnNext.Visibility = Visibility.Collapsed;
                BtnBack.Visibility = Visibility.Collapsed;
                BtnCancel.Content  = "Отмена";
                StatusLabel.Text   = "Не закрывайте окно";
                _pageInstall.StartInstall();
                break;
            case 4:
                BtnNext.Visibility = Visibility.Collapsed;
                BtnBack.Visibility = Visibility.Collapsed;
                StatusLabel.Text   = "";
                break;
        }
    }

    // ── Button handlers ─────────────────────────────────────────────────────

    private void BtnNext_Click(object sender, RoutedEventArgs e)
    {
        if (_currentStep < 4)
            GoTo(_currentStep + 1);
    }

    private void BtnBack_Click(object sender, RoutedEventArgs e)
    {
        if (_currentStep > 0 && _currentStep < 4)
            GoTo(_currentStep - 1);
    }

    private void BtnCancel_Click(object sender, RoutedEventArgs e)
    {
        if (_currentStep == 3)
        {
            _pageInstall.Cancel();
            return;
        }
        Close();
    }

    internal void GoTo(int step) => NavigateTo(step);

    // ── Window drag ─────────────────────────────────────────────────────────

    private void TitleBar_Drag(object sender, System.Windows.Input.MouseButtonEventArgs e)
        => DragMove();

    private void CloseBtn_Click(object sender, RoutedEventArgs e) => Close();
}

// ── Step view model ──────────────────────────────────────────────────────────

public enum StepState { Pending, Active, Done }

public class StepVM : System.ComponentModel.INotifyPropertyChanged
{
    public event System.ComponentModel.PropertyChangedEventHandler? PropertyChanged;

    public int    Number { get; }
    public string Label  { get; }
    private StepState _state = StepState.Pending;

    public StepVM(int n, string label) { Number = n; Label = label; }

    public void SetState(StepState state)
    {
        _state = state;
        PropertyChanged?.Invoke(this, new("DoneVis"));
        PropertyChanged?.Invoke(this, new("ActiveVis"));
        PropertyChanged?.Invoke(this, new("PendingVis"));
        PropertyChanged?.Invoke(this, new("LabelColor"));
    }

    public Visibility DoneVis    => _state == StepState.Done    ? Visibility.Visible : Visibility.Collapsed;
    public Visibility ActiveVis  => _state == StepState.Active  ? Visibility.Visible : Visibility.Collapsed;
    public Visibility PendingVis => _state == StepState.Pending ? Visibility.Visible : Visibility.Collapsed;

    public Brush LabelColor => _state switch
    {
        StepState.Active  => new SolidColorBrush(Color.FromRgb(0xE8, 0xE6, 0xE3)),
        StepState.Done    => new SolidColorBrush(Color.FromRgb(0x52, 0xA3, 0x61)),
        _                 => new SolidColorBrush(Color.FromRgb(0x54, 0x52, 0x50)),
    };
}
