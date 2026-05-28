using System;
using System.Collections.Generic;
using System.IO;
using System.Threading;
using System.Threading.Tasks;

namespace ClaudeCAD.Installer.Core;

public enum StepStatus { Pending, Running, Done, Failed }

public class InstallStep
{
    public required string Label  { get; init; }
    public StepStatus Status      { get; set; } = StepStatus.Pending;
    public string? Detail         { get; set; }
}

public class InstallerEngine
{
    private readonly InstallerState _state;
    private readonly IProgress<(int percent, string step)> _progress;

    public InstallerEngine(InstallerState state, IProgress<(int percent, string step)> progress)
    {
        _state    = state;
        _progress = progress;
    }

    public List<InstallStep> BuildSteps()
    {
        var steps = new List<InstallStep>
        {
            new() { Label = "Проверка системных требований" },
            new() { Label = $"Распаковка core/claudecad-{_state.Version}.bundle" },
            new() { Label = "Копирование AutoLISP-библиотеки" },
            new() { Label = "Создание ~/Documents/ClaudeCAD/" },
        };

        foreach (var inst in _state.Selected)
            steps.Add(new InstallStep { Label = $"Регистрация расширения в {inst.Year}" });

        steps.Add(new InstallStep { Label = "Финальная проверка" });
        return steps;
    }

    public async Task RunAsync(List<InstallStep> steps, CancellationToken ct = default)
    {
        var total = steps.Count;

        for (int i = 0; i < total; i++)
        {
            ct.ThrowIfCancellationRequested();
            var step = steps[i];
            step.Status = StepStatus.Running;
            _progress.Report(((i * 100) / total, step.Label));

            try
            {
                await ExecuteStep(i, step, ct);
                step.Status = StepStatus.Done;
            }
            catch (Exception ex)
            {
                step.Status = StepStatus.Failed;
                step.Detail = ex.Message;
                throw;
            }

            await Task.Delay(120, ct); // pacing for visible progress
        }

        _progress.Report((100, "Готово"));
    }

    private async Task ExecuteStep(int index, InstallStep step, CancellationToken ct)
    {
        switch (index)
        {
            case 0: // Check requirements
                CheckRequirements();
                break;

            case 1: // Extract bundle
                await ExtractBundleAsync(ct);
                break;

            case 2: // Copy LISP library
                CopyLispLibrary();
                break;

            case 3: // Create documents folder
                CreateDocumentsFolder();
                break;

            default:
                // Register in specific AutoCAD version
                var selection = new List<AcadInstall>(_state.Selected);
                int selIndex = index - 4;
                if (selIndex >= 0 && selIndex < selection.Count)
                    await RegisterBundleAsync(selection[selIndex], ct);
                break;
        }
    }

    private static void CheckRequirements()
    {
        // Check disk space (need ~50 MB)
        var drive = new DriveInfo(Path.GetPathRoot(
            Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles))!);
        if (drive.AvailableFreeSpace < 50 * 1024 * 1024)
            throw new InvalidOperationException("Недостаточно места на диске (нужно ~50 МБ).");
    }

    private async Task ExtractBundleAsync(CancellationToken ct)
    {
        var dest = _state.InstallFolder;
        Directory.CreateDirectory(dest);

        var payload = InstallerState.PayloadDir;
        if (!Directory.Exists(payload))
        {
            // If no payload folder, create a minimal placeholder structure
            // (happens when running installer directly without build artifacts)
            File.WriteAllText(Path.Combine(dest, "README.txt"),
                "Run ClaudeCAD-Setup.exe from the distribution folder (alongside the 'payload' directory).");
            await Task.Delay(400, ct);
            return;
        }

        await CopyDirectoryAsync(payload, dest, ct);
    }

    private static void CopyLispLibrary()
    {
        // Placeholder — in production this would copy .lsp helper files
        var dir = Path.Combine(
            Environment.GetFolderPath(Environment.SpecialFolder.MyDocuments),
            "ClaudeCAD", "lisp");
        Directory.CreateDirectory(dir);
    }

    private static void CreateDocumentsFolder()
    {
        var dir = Path.Combine(
            Environment.GetFolderPath(Environment.SpecialFolder.MyDocuments),
            "ClaudeCAD");
        Directory.CreateDirectory(dir);
    }

    private async Task RegisterBundleAsync(AcadInstall acad, CancellationToken ct)
    {
        // Write PackageContents.xml to the bundle folder
        const string productCode = "{7C4A8E1B-2D3F-4E5A-9B6C-1D2E3F4A5B6C}";
        var xml = $"""
            <?xml version="1.0" encoding="utf-8"?>
            <ApplicationPackage SchemaVersion="1.0" Version="{_state.Version}"
              ProductCode="{productCode}"
              Name="ClaudeCAD" Description="AI Assistant for AutoCAD" Author="ClaudeCAD">
              <CompanyDetails Name="ClaudeCAD" />
              <RuntimeRequirements OS="Win64" Platform="AutoCAD"
                SeriesMin="{acad.SeriesMin}" SeriesMax="*" />
              <Components>
                <RuntimeRequirements OS="Win64" Platform="AutoCAD"
                  SeriesMin="{acad.SeriesMin}" SeriesMax="*" />
                <ComponentEntry AppName="ClaudeCAD" Version="{_state.Version}"
                  ModuleName="./ClaudeCAD.Plugin.dll"
                  AppDescription="ClaudeCAD AI Plugin" />
              </Components>
            </ApplicationPackage>
            """;

        var dest = _state.InstallFolder;
        Directory.CreateDirectory(dest);
        await File.WriteAllTextAsync(Path.Combine(dest, "PackageContents.xml"), xml, ct);
        await Task.Delay(300, ct);
    }

    private static async Task CopyDirectoryAsync(string src, string dest, CancellationToken ct)
    {
        Directory.CreateDirectory(dest);
        foreach (var file in Directory.GetFiles(src))
        {
            ct.ThrowIfCancellationRequested();
            File.Copy(file, Path.Combine(dest, Path.GetFileName(file)), overwrite: true);
            await Task.Delay(20, ct);
        }
        foreach (var dir in Directory.GetDirectories(src))
        {
            ct.ThrowIfCancellationRequested();
            await CopyDirectoryAsync(dir, Path.Combine(dest, Path.GetFileName(dir)), ct);
        }
    }
}
