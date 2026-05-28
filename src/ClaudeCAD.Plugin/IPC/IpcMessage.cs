using System.Text.Json.Serialization;

namespace ClaudeCAD.Plugin.IPC;

[JsonConverter(typeof(JsonStringEnumConverter))]
public enum IpcMessageType
{
    // Plugin → UI
    DrawingContext,
    SelectionChanged,
    CommandResult,
    LispResult,
    LayerList,
    AiChunk,
    AiThinkingChunk,
    AiDone,
    AiError,
    LicenseStatus,
    PluginReady,

    // UI → Plugin
    ExecuteCommand,
    ExecuteLisp,
    GetContext,
    GetLayers,
    ValidateLicense,
    SaveSettings,
    GetSettings,
    ChatMessage,
    CancelStream,
    AcceptDiff,
    RejectDiff,
    Ping
}

public sealed class IpcMessage
{
    [JsonPropertyName("id")]
    public string Id { get; init; } = Guid.NewGuid().ToString("N");

    [JsonPropertyName("type")]
    public IpcMessageType Type { get; init; }

    [JsonPropertyName("payload")]
    public string? Payload { get; init; }

    [JsonPropertyName("correlationId")]
    public string? CorrelationId { get; init; }

    [JsonPropertyName("ts")]
    public long Timestamp { get; init; } = DateTimeOffset.UtcNow.ToUnixTimeMilliseconds();
}
