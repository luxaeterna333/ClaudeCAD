using Autodesk.AutoCAD.ApplicationServices;
using Autodesk.AutoCAD.EditorInput;
using Autodesk.AutoCAD.Internal;
using Autodesk.AutoCAD.Runtime;
using ClaudeCAD.Core.Logging;

namespace ClaudeCAD.Plugin.AutoLISP;

/// <summary>
/// Safely executes AutoLISP expressions in the AutoCAD document context.
/// Each execution is wrapped in an AutoCAD group undo so it can be rolled back
/// as a single UNDO step.
/// </summary>
public static class LispExecutor
{
    private static readonly HashSet<string> DangerousKeywords = new HashSet<string>
    {
        "wblock", "shell", "startapp", "vl-file-delete", "vl-registry-write",
        "vl-file-copy", "acet-sys-force-regen", "quit", "exit"
    };

    /// <summary>
    /// Ставит LISP-выражение в очередь команд AutoCAD. Возвращает "OK" либо текст ошибки.
    /// SendStringToExecute — асинхронная: реальное выполнение происходит, когда AutoCAD
    /// освобождает текущий контекст и переходит в idle. Lock документа не нужен.
    /// </summary>
    public static string? Execute(Document doc, string expression)
    {
        if (string.IsNullOrWhiteSpace(expression)) return null;

        var lower = expression.ToLowerInvariant();
        foreach (var kw in DangerousKeywords)
        {
            if (lower.Contains(kw))
            {
                AppLogger.Warn("LISP: заблокировано опасное ключевое слово '{Kw}'", kw);
                return $"ERROR: Dangerous keyword '{kw}' is not allowed.";
            }
        }

        try
        {
            // Claude уже оборачивает свой код в (command "_.UNDO" "_GROUP")/«_END»,
            // дополнительные внешние группы UNDO ломают вложенность.
            var sanitized = SanitizeExpression(expression);

            var preview = sanitized.Length > 200 ? sanitized.Substring(0, 200) + "..." : sanitized;
            AppLogger.Info("LISP: ставим в очередь ({Len} симв): {Preview}",
                sanitized.Length, preview);

            // activate=true — выводим AutoCAD на фронт чтобы пользователь видел результат.
            // echoCommand=true — печать в командную строку для отладки.
            doc.SendStringToExecute(sanitized + "\n", true, false, true);

            AppLogger.Info("LISP: команда поставлена в очередь, ожидаем idle AutoCAD");
            return "OK";
        }
        catch (System.Exception ex)
        {
            AppLogger.Error(ex, "LISP execution failed");
            return $"ERROR: {ex.Message}";
        }
    }

    /// <summary>Strip line comments and sanitize the expression string.</summary>
    private static string SanitizeExpression(string expr)
    {
        // Remove single-line LISP comments (;; ...)
        var lines = expr.Split('\n');
        var clean = string.Join(" ",
            lines.Select(l =>
            {
                var idx = l.IndexOf(';');
                return idx >= 0 ? l.Substring(0, idx) : l;
            }).Where(l => !string.IsNullOrWhiteSpace(l)));
        return clean.Trim();
    }
}
