using System.Text.Json.Serialization;

namespace ClaudeCAD.Core.Storage;

// Data model types (used by UI serialization)
public sealed class ChatThread
{
    [JsonPropertyName("id")]          public string Id { get; init; } = "";
    [JsonPropertyName("title")]       public string Title { get; init; } = "";
    [JsonPropertyName("createdAt")]   public string CreatedAt { get; init; } = "";
    [JsonPropertyName("updatedAt")]   public string UpdatedAt { get; init; } = "";
    [JsonPropertyName("drawingName")] public string? DrawingName { get; init; }
}

public sealed class ChatMessage
{
    [JsonPropertyName("id")]          public string Id { get; init; } = "";
    [JsonPropertyName("threadId")]    public string ThreadId { get; init; } = "";
    [JsonPropertyName("role")]        public string Role { get; init; } = "";
    [JsonPropertyName("content")]     public string Content { get; init; } = "";
    [JsonPropertyName("createdAt")]   public string CreatedAt { get; init; } = "";
    [JsonPropertyName("diffPayload")] public string? DiffPayload { get; init; }
}

/// <summary>
/// No-op stub — chat history persistence is deferred until SQLite can be
/// reliably initialized in the AutoCAD plugin context.
/// History is held in-memory by the React store for the current session.
/// </summary>
public static class ChatRepository
{
    public static ChatThread CreateThread(string title, string? drawingName = null)
        => new ChatThread
        {
            Id = Guid.NewGuid().ToString("N"),
            Title = title,
            CreatedAt = DateTime.UtcNow.ToString("O"),
            UpdatedAt = DateTime.UtcNow.ToString("O"),
            DrawingName = drawingName
        };

    public static List<ChatThread> GetThreads(int limit = 20)
        => new List<ChatThread>();

    public static void AddMessage(string threadId, string role, string content, string? diffPayload = null) { }

    public static List<ChatMessage> GetMessages(string threadId, int limit = 100)
        => new List<ChatMessage>();

    public static void DeleteThread(string threadId) { }
}
