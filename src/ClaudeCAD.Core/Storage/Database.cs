namespace ClaudeCAD.Core.Storage;

/// <summary>
/// Database stub — SQLite is not used in the AutoCAD plugin context because
/// Microsoft.Data.Sqlite's bundle initializer requires the WinRT ApplicationData API
/// which is unavailable in a classic Win32 / AutoCAD desktop process.
/// Settings are persisted via SettingsRepository (JSON file).
/// Chat history is held in memory only for the current session.
/// </summary>
public static class Database
{
    public static void Initialize(string? path = null) { }
    public static void Shutdown() { }
}
