using System.Text.Json.Serialization;

namespace ClaudeCAD.Core.AI;

/// <summary>
/// Categorised error sent to the UI via AiError so the user gets a clear,
/// localised explanation of what went wrong and what to do about it.
/// </summary>
public sealed class ClaudeError
{
    [JsonPropertyName("code")]   public string Code   { get; init; } = "Unknown";
    [JsonPropertyName("title")]  public string Title  { get; init; } = "";
    [JsonPropertyName("detail")] public string? Detail { get; init; }
    [JsonPropertyName("hint")]   public string? Hint   { get; init; }
}

public sealed class ClaudeException : Exception
{
    public ClaudeError Error { get; }
    public ClaudeException(ClaudeError error) : base(error.Title) { Error = error; }
    public ClaudeException(ClaudeError error, Exception inner) : base(error.Title, inner) { Error = error; }
}

public static class ClaudeErrors
{
    public static ClaudeError NoApiKey() => new()
    {
        Code = "NoApiKey",
        Title = "Не задан API ключ",
        Detail = "ClaudeCAD не может обратиться к Claude без ключа.",
        Hint = "Откройте Настройки → Модель и API и вставьте ключ формата wf_..."
    };

    public static ClaudeError InvalidApiBase(string url) => new()
    {
        Code = "InvalidApiBase",
        Title = "Некорректный API Base URL",
        Detail = url,
        Hint = "Сбросьте URL до https://api.wellflow.dev в Настройках."
    };

    public static ClaudeError NetworkUnreachable(string host, string err) => new()
    {
        Code = "NetworkUnreachable",
        Title = $"Нет связи с {host}",
        Detail = err,
        Hint = "Проверьте интернет / прокси / firewall. Хост должен быть доступен по HTTPS."
    };

    public static ClaudeError Timeout(int seconds) => new()
    {
        Code = "Timeout",
        Title = $"Сервер не ответил за {seconds} секунд",
        Hint = "Возможно, сервер перегружен. Попробуйте через минуту."
    };

    public static ClaudeError StreamStalled(int seconds) => new()
    {
        Code = "StreamStalled",
        Title = "Поток ответа прервался",
        Detail = $"Сервер замолчал на {seconds}с в середине стрима.",
        Hint = "Это похоже на разрыв соединения. Повторите запрос."
    };

    public static ClaudeError Unauthorized(string body) => new()
    {
        Code = "Unauthorized",
        Title = "Неверный API ключ (401)",
        Detail = TrimBody(body),
        Hint = "Проверьте ключ в Настройках → Модель и API. Возможно ключ отозван или ещё не активирован."
    };

    public static ClaudeError Forbidden(string body) => new()
    {
        Code = "Forbidden",
        Title = "Доступ запрещён (403)",
        Detail = TrimBody(body),
        Hint = "Лицензия ключа не позволяет этот запрос. Проверьте план в личном кабинете wellflow.dev."
    };

    public static ClaudeError NotFound(string url) => new()
    {
        Code = "NotFound",
        Title = "Endpoint не найден (404)",
        Detail = url,
        Hint = "Проверьте API Base URL — должен быть корнем API без /v1/messages."
    };

    public static ClaudeError RateLimit(string body) => new()
    {
        Code = "RateLimit",
        Title = "Превышен лимит запросов (429)",
        Detail = TrimBody(body),
        Hint = "Подождите минуту и повторите."
    };

    public static ClaudeError BadRequest(string body) => new()
    {
        Code = "BadRequest",
        Title = "API отклонил запрос (400)",
        Detail = TrimBody(body),
        Hint = "Скорее всего, выбранная модель недоступна или контекст слишком велик."
    };

    public static ClaudeError ServerError(int code, string body) => new()
    {
        Code = "ServerError",
        Title = $"Ошибка сервера API ({code})",
        Detail = TrimBody(body),
        Hint = "Это проблема на стороне сервера. Попробуйте через несколько минут."
    };

    public static ClaudeError Unknown(string message) => new()
    {
        Code = "Unknown",
        Title = "Неизвестная ошибка",
        Detail = message,
        Hint = "См. лог: %APPDATA%\\ClaudeCAD\\logs\\"
    };

    private static string TrimBody(string body)
    {
        if (string.IsNullOrEmpty(body)) return "";
        return body.Length > 500 ? body.Substring(0, 500) + "..." : body;
    }
}
