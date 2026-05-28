using Serilog;
using Serilog.Events;

namespace ClaudeCAD.Core.Logging;

public static class AppLogger
{
    private static ILogger _logger = Log.Logger;

    public static void Initialize(string logFilePath)
    {
        Directory.CreateDirectory(Path.GetDirectoryName(logFilePath)!);
        _logger = new LoggerConfiguration()
            .MinimumLevel.Debug()
            .WriteTo.File(
                logFilePath,
                rollingInterval: RollingInterval.Day,
                retainedFileCountLimit: 7,
                outputTemplate: "{Timestamp:yyyy-MM-dd HH:mm:ss.fff} [{Level:u3}] {Message:lj}{NewLine}{Exception}")
#if DEBUG
            .WriteTo.Console()
#endif
            .CreateLogger();

        Log.Logger = _logger;
        Info("Logger initialized: {Path}", logFilePath);
    }

    public static void Info(string template, params object[] args)
        => _logger.Information(template, args);

    public static void Warn(string template, params object[] args)
        => _logger.Warning(template, args);

    public static void Error(Exception ex, string template, params object[] args)
        => _logger.Error(ex, template, args);

    public static void Debug(string template, params object[] args)
        => _logger.Debug(template, args);
}
