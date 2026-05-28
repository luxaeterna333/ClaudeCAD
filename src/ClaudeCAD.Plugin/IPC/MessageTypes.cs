using System.Collections.Generic;
using System.Text.Json;
using System.Text.Json.Serialization;

namespace ClaudeCAD.IPC
{
    public enum MessageDirection { ToPlugin, ToUI }

    // ── Outbound (C# → UI) ──────────────────────────────────────────────────

    public static class OutboundMessageType
    {
        public const string DrawingContextUpdate = "DRAWING_CONTEXT_UPDATE";
        public const string SelectionChanged     = "SELECTION_CHANGED";
        public const string CommandResult        = "COMMAND_RESULT";
        public const string AiChunk              = "AI_CHUNK";
        public const string AiDone               = "AI_DONE";
        public const string AiError              = "AI_ERROR";
        public const string ToolCallStart        = "TOOL_CALL_START";
        public const string ToolCallEnd          = "TOOL_CALL_END";
        public const string Notification         = "NOTIFICATION";
    }

    // ── Inbound (UI → C#) ───────────────────────────────────────────────────

    public static class InboundMessageType
    {
        public const string SendMessage      = "SEND_MESSAGE";
        public const string ExecuteCommand   = "EXECUTE_COMMAND";
        public const string GetDrawingContext= "GET_DRAWING_CONTEXT";
        public const string GetSelection     = "GET_SELECTION";
        public const string CancelAi         = "CANCEL_AI";
        public const string UndoLast         = "UNDO_LAST";
    }

    // ── Envelope ────────────────────────────────────────────────────────────

    public class IpcMessage
    {
        [JsonPropertyName("type")]    public string       Type    { get; set; } = "";
        [JsonPropertyName("id")]      public string       Id      { get; set; } = "";
        [JsonPropertyName("payload")] public JsonElement? Payload { get; set; }
    }

    // ── Payload types ────────────────────────────────────────────────────────

    public class SendMessagePayload
    {
        [JsonPropertyName("content")]    public string           Content            { get; set; } = "";
        [JsonPropertyName("history")]    public List<ChatMessage> History           { get; set; } = new();
        [JsonPropertyName("useContext")] public bool             UseDrawingContext  { get; set; } = true;
    }

    public class ChatMessage
    {
        [JsonPropertyName("role")]    public string Role    { get; set; } = "";
        [JsonPropertyName("content")] public string Content { get; set; } = "";
    }

    public class ExecuteCommandPayload
    {
        [JsonPropertyName("command")] public string Command { get; set; } = "";
        [JsonPropertyName("args")]    public string Args    { get; set; } = "";
    }

    public class CommandResultPayload
    {
        [JsonPropertyName("commandId")] public string CommandId { get; set; } = "";
        [JsonPropertyName("success")]   public bool   Success   { get; set; }
        [JsonPropertyName("message")]   public string Message   { get; set; } = "";
    }

    public class DrawingContextPayload
    {
        [JsonPropertyName("fileName")]      public string          FileName      { get; set; } = "";
        [JsonPropertyName("layers")]        public List<LayerInfo> Layers        { get; set; } = new();
        [JsonPropertyName("objectCount")]   public int             ObjectCount   { get; set; }
        [JsonPropertyName("selectedCount")] public int             SelectedCount { get; set; }
        [JsonPropertyName("currentLayer")]  public string          CurrentLayer  { get; set; } = "";
        [JsonPropertyName("currentSpace")]  public string          CurrentSpace  { get; set; } = "";
        [JsonPropertyName("units")]         public string          Units         { get; set; } = "";
    }

    public class LayerInfo
    {
        [JsonPropertyName("name")]    public string Name    { get; set; } = "";
        [JsonPropertyName("color")]   public string Color   { get; set; } = "";
        [JsonPropertyName("visible")] public bool   Visible { get; set; }
        [JsonPropertyName("frozen")]  public bool   Frozen  { get; set; }
        [JsonPropertyName("locked")]  public bool   Locked  { get; set; }
    }

    public class SelectionPayload
    {
        [JsonPropertyName("objects")] public List<SelectedObjectInfo> Objects { get; set; } = new();
    }

    public class SelectedObjectInfo
    {
        [JsonPropertyName("handle")]     public string                     Handle     { get; set; } = "";
        [JsonPropertyName("type")]       public string                     Type       { get; set; } = "";
        [JsonPropertyName("layer")]      public string                     Layer      { get; set; } = "";
        [JsonPropertyName("properties")] public Dictionary<string, string> Properties { get; set; } = new();
    }

    public class AiChunkPayload
    {
        [JsonPropertyName("requestId")] public string RequestId { get; set; } = "";
        [JsonPropertyName("chunk")]     public string Chunk     { get; set; } = "";
    }

    public class AiDonePayload
    {
        [JsonPropertyName("requestId")]    public string RequestId    { get; set; } = "";
        [JsonPropertyName("inputTokens")]  public int    InputTokens  { get; set; }
        [JsonPropertyName("outputTokens")] public int    OutputTokens { get; set; }
    }

    public class NotificationPayload
    {
        [JsonPropertyName("level")]   public string Level   { get; set; } = "info";
        [JsonPropertyName("message")] public string Message { get; set; } = "";
    }
}
