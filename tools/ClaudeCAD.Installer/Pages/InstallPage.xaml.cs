using System;
using System.Collections.Generic;
using System.ComponentModel;
using System.Threading;
using System.Threading.Tasks;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Media;
using System.Windows.Threading;
using ClaudeCAD.Installer.Core;

namespace ClaudeCAD.Installer.Pages;

public partial class InstallPage : UserControl
{
    public event Action? InstallCompleted;

    private CancellationTokenSource? _cts;
    private List<StepLogVM> _logItems = [];
    private DateTime _startTime;
    private DispatcherTimer? _timer;
    private double _progressWidth;

    public InstallPage() => InitializeComponent();

    public void StartInstall()
    {
        var s = InstallerState.Current;
        var selected = new List<AcadInstall>(s.Selected);
        SubLabel.Text = selected.Count > 0
            ? $"Файлы копируются в {string.Join(" и ", selected.ConvertAll(i => i.Year))}."
            : "Файлы копируются...";

        _cts = new CancellationTokenSource();
        _startTime = DateTime.Now;

        var engine = new InstallerEngine(s,
            new Progress<(int percent, string step)>(OnProgress));
        var steps = engine.BuildSteps();

        _logItems = steps.ConvertAll(st => new StepLogVM(st));
        StepLog.ItemsSource = _logItems;

        _timer = new DispatcherTimer { Interval = TimeSpan.FromSeconds(1) };
        _timer.Tick += (_, _) => UpdateTimer();
        _timer.Start();

        _ = RunAsync(engine, steps);
    }

    private async Task RunAsync(InstallerEngine engine, List<InstallStep> steps)
    {
        try
        {
            await engine.RunAsync(steps, _cts!.Token);
            _timer?.Stop();
            InstallCompleted?.Invoke();
        }
        catch (OperationCanceledException)
        {
            _timer?.Stop();
        }
        catch (Exception ex)
        {
            _timer?.Stop();
            MessageBox.Show($"Ошибка установки:\n{ex.Message}", "ClaudeCAD Setup",
                MessageBoxButton.OK, MessageBoxImage.Error);
        }
    }

    private void OnProgress((int percent, string step) p)
    {
        Dispatcher.Invoke(() =>
        {
            PercentLabel.Text     = $"{p.percent}%";
            CurrentStepLabel.Text = p.step;

            // Animate progress bar
            var container = ProgressFill.Parent as FrameworkElement;
            var maxW = container?.ActualWidth ?? 620;
            ProgressFill.Width = maxW * p.percent / 100.0;

            // Refresh step log
            foreach (var vm in _logItems)
                vm.Refresh();
        });
    }

    private void UpdateTimer()
    {
        var elapsed = DateTime.Now - _startTime;
        ElapsedLabel.Text = $"прошло {(int)elapsed.TotalSeconds} с";
        var remaining = Math.Max(0, 23 - (int)elapsed.TotalSeconds);
        RemainingLabel.Text = remaining > 0 ? $"осталось ~{remaining} с" : "";
    }

    public void Cancel() => _cts?.Cancel();
}

// ── StepLogVM ────────────────────────────────────────────────────────────────

public class StepLogVM : INotifyPropertyChanged
{
    public event PropertyChangedEventHandler? PropertyChanged;
    private readonly InstallStep _step;

    public StepLogVM(InstallStep step) => _step = step;

    public string Label => _step.Label;

    public void Refresh()
    {
        PropertyChanged?.Invoke(this, new("Icon"));
        PropertyChanged?.Invoke(this, new("IconColor"));
        PropertyChanged?.Invoke(this, new("LabelColor"));
        PropertyChanged?.Invoke(this, new("Tag"));
        PropertyChanged?.Invoke(this, new("TagColor"));
    }

    public string Icon => _step.Status switch
    {
        StepStatus.Done    => "✓",
        StepStatus.Running => "▶",
        StepStatus.Failed  => "✗",
        _                  => "·",
    };

    public Brush IconColor => _step.Status switch
    {
        StepStatus.Done    => new SolidColorBrush(Color.FromRgb(0x52, 0xA3, 0x61)),
        StepStatus.Running => new SolidColorBrush(Color.FromRgb(0xD9, 0x77, 0x57)),
        StepStatus.Failed  => new SolidColorBrush(Color.FromRgb(0xCC, 0x44, 0x44)),
        _                  => new SolidColorBrush(Color.FromRgb(0x54, 0x52, 0x50)),
    };

    public Brush LabelColor => _step.Status switch
    {
        StepStatus.Done    => new SolidColorBrush(Color.FromRgb(0x8E, 0x8A, 0x84)),
        StepStatus.Running => new SolidColorBrush(Color.FromRgb(0xE8, 0xE6, 0xE3)),
        StepStatus.Failed  => new SolidColorBrush(Color.FromRgb(0xCC, 0x44, 0x44)),
        _                  => new SolidColorBrush(Color.FromRgb(0x54, 0x52, 0x50)),
    };

    public string Tag => _step.Status switch
    {
        StepStatus.Done    => "ok",
        StepStatus.Running => "выполняется",
        StepStatus.Failed  => "ошибка",
        _                  => "",
    };

    public Brush TagColor => _step.Status switch
    {
        StepStatus.Done    => new SolidColorBrush(Color.FromRgb(0x54, 0x52, 0x50)),
        StepStatus.Running => new SolidColorBrush(Color.FromRgb(0xD9, 0x77, 0x57)),
        StepStatus.Failed  => new SolidColorBrush(Color.FromRgb(0xCC, 0x44, 0x44)),
        _                  => Brushes.Transparent,
    };
}
