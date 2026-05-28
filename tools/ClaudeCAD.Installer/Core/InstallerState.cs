using System.Collections.Generic;

namespace ClaudeCAD.Installer.Core;

public class AcadInstall
{
    public required string Year       { get; init; }   // "AutoCAD 2026"
    public required string Path       { get; init; }   // "C:\Program Files\Autodesk\AutoCAD 2026"
    public required string SeriesMin  { get; init; }   // "R26.0"
    public bool IsAvailable           { get; init; }
    public bool IsSelected            { get; set; }
}

public class InstallerState
{
    public static InstallerState Current { get; } = new();

    public string Version    => "0.2.1";
    public string BuildNum   => "248";

    public bool   LicenseAccepted    { get; set; }
    public string InstallFolder      { get; set; } = @"C:\ProgramData\Autodesk\ApplicationPlugins\ClaudeCAD.bundle";
    public bool   LaunchAfterInstall { get; set; }

    public List<AcadInstall> Installations { get; set; } = [];

    public IEnumerable<AcadInstall> Selected =>
        Installations.FindAll(i => i.IsSelected && i.IsAvailable);

    // Payload folder next to the installer exe
    public static string PayloadDir =>
        System.IO.Path.Combine(AppContext.BaseDirectory, "payload");
}
