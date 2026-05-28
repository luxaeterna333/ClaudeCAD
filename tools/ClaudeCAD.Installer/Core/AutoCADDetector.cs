using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using Microsoft.Win32;

namespace ClaudeCAD.Installer.Core;

public static class AutoCADDetector
{
    private static readonly Dictionary<string, string> SeriesYearMap = new()
    {
        ["R26.0"] = "AutoCAD 2026",
        ["R25.0"] = "AutoCAD 2025",
        ["R24.2"] = "AutoCAD 2024",
        ["R24.1"] = "AutoCAD 2023",
        ["R24.0"] = "AutoCAD 2022",
        ["R23.1"] = "AutoCAD 2021",
        ["R23.0"] = "AutoCAD 2020",
    };

    public static List<AcadInstall> Detect()
    {
        var results = new List<AcadInstall>();

        // Scan both 64-bit and 32-bit registry hives
        var baseKeys = new[]
        {
            @"SOFTWARE\Autodesk\AutoCAD",
            @"SOFTWARE\WOW6432Node\Autodesk\AutoCAD",
        };

        foreach (var baseKey in baseKeys)
        {
            try
            {
                using var key = Registry.LocalMachine.OpenSubKey(baseKey);
                if (key == null) continue;

                foreach (var versionName in key.GetSubKeyNames())
                {
                    if (!SeriesYearMap.TryGetValue(versionName, out var year)) continue;

                    using var versionKey = key.OpenSubKey(versionName);
                    if (versionKey == null) continue;

                    foreach (var productCode in versionKey.GetSubKeyNames())
                    {
                        using var productKey = versionKey.OpenSubKey(productCode);
                        var loc = productKey?.GetValue("AcadLocation") as string;
                        if (string.IsNullOrEmpty(loc)) continue;

                        // Normalize trailing slash
                        loc = loc.TrimEnd('\\', '/');

                        if (!Directory.Exists(loc)) continue;
                        if (!File.Exists(Path.Combine(loc, "acad.exe"))) continue;

                        // Skip duplicates (same path from 32/64-bit hive)
                        if (results.Any(r => string.Equals(r.Path, loc, StringComparison.OrdinalIgnoreCase)))
                            continue;

                        results.Add(new AcadInstall
                        {
                            Year       = year,
                            Path       = loc,
                            SeriesMin  = versionName,
                            IsAvailable = true,
                            IsSelected  = true,
                        });
                    }
                }
            }
            catch { /* registry unavailable or access denied */ }
        }

        // Sort newest first
        results.Sort((a, b) => string.Compare(b.SeriesMin, a.SeriesMin, StringComparison.Ordinal));
        return results;
    }
}
