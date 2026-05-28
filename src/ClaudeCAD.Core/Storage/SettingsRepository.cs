using System.IO;
using System.Text.Json;

namespace ClaudeCAD.Core.Storage;

/// <summary>
/// Thread-safe key/value settings store backed by a JSON file.
/// No SQLite dependency — works in any .NET 4.8 / AutoCAD plugin context.
/// </summary>
public static class SettingsRepository
{
    private static readonly string _filePath;
    private static readonly object _lock = new();
    private static Dictionary<string, string> _cache;

    static SettingsRepository()
    {
        var dir = Path.Combine(
            Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData),
            "ClaudeCAD");
        Directory.CreateDirectory(dir);
        _filePath = Path.Combine(dir, "settings.json");
        _cache = Load();
    }

    private static Dictionary<string, string> Load()
    {
        try
        {
            if (!File.Exists(_filePath)) return new Dictionary<string, string>();
            var json = File.ReadAllText(_filePath);
            return JsonSerializer.Deserialize<Dictionary<string, string>>(json)
                   ?? new Dictionary<string, string>();
        }
        catch { return new Dictionary<string, string>(); }
    }

    private static void Save()
    {
        try
        {
            var json = JsonSerializer.Serialize(_cache, new JsonSerializerOptions { WriteIndented = true });
            File.WriteAllText(_filePath, json);
        }
        catch { }
    }

    public static string GetString(string key, string defaultValue = "")
    {
        lock (_lock) return _cache.TryGetValue(key, out var v) ? v : defaultValue;
    }

    public static DateTime? GetDateTime(string key)
    {
        var s = GetString(key);
        if (string.IsNullOrEmpty(s)) return null;
        return DateTime.TryParse(s, out var dt) ? dt : (DateTime?)null;
    }

    public static void Set(string key, string value)
    {
        lock (_lock)
        {
            _cache[key] = value;
            Save();
        }
    }

    public static Dictionary<string, string> GetAll()
    {
        lock (_lock) return new Dictionary<string, string>(_cache);
    }
}
