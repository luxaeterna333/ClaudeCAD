using System;
using System.Threading;
using System.Threading.Tasks;
using ClaudeCAD.Core;
using ClaudeCAD.Services;
using Newtonsoft.Json;
using Newtonsoft.Json.Linq;

namespace ClaudeCAD.IPC
{
    /// <summary>
    /// Routes inbound IPC messages from the UI to the correct handler,
    /// and pushes outbound events back through the bridge.
    /// </summary>
    public sealed class MessageDispatcher
    {
        private readonly WebViewBridge         _bridge;
        private readonly AutoCADCommandExecutor _executor;
        private readonly AIService             _ai;

        private CancellationTokenSource? _aiCts;

        public MessageDispatcher(WebViewBridge bridge, AutoCADCommandExecutor executor, AIService ai)
        {
            _bridge   = bridge;
            _executor = executor;
            _ai       = ai;

            _bridge.MessageReceived += OnMessage;

            _ai.ChunkReceived    += (_, e) => _bridge.Send(OutboundMessageType.AiChunk, new AiChunkPayload    { RequestId = e.requestId, Chunk = e.chunk });
            _ai.Completed        += (_, e) => _bridge.Send(OutboundMessageType.AiDone,  new AiDonePayload    { RequestId = e.requestId, InputTokens = e.input, OutputTokens = e.output });
            _ai.ErrorOccurred    += (_, e) => _bridge.Send(OutboundMessageType.AiError, new { requestId = e.requestId, message = e.error });
            _ai.ToolCallRequested += OnToolCallRequested;
        }

        // ── Inbound routing ───────────────────────────────────────────────────

        private void OnMessage(object sender, IpcMessage msg)
        {
            switch (msg.Type)
            {
                case InboundMessageType.SendMessage:
                    HandleSendMessage(msg);
                    break;

                case InboundMessageType.ExecuteCommand:
                    HandleExecuteCommand(msg);
                    break;

                case InboundMessageType.GetDrawingContext:
                    HandleGetDrawingContext(msg);
                    break;

                case InboundMessageType.GetSelection:
                    HandleGetSelection(msg);
                    break;

                case InboundMessageType.CancelAi:
                    _aiCts?.Cancel();
                    break;

                case InboundMessageType.UndoLast:
                    _executor.UndoLastGroup();
                    _bridge.Send(OutboundMessageType.Notification, new NotificationPayload { Message = "Undo complete." });
                    break;
            }
        }

        private void HandleSendMessage(IpcMessage msg)
        {
            var payload = msg.Payload?.ToObject<SendMessagePayload>();
            if (payload == null) return;

            _aiCts?.Cancel();
            _aiCts = new CancellationTokenSource();
            var ct = _aiCts.Token;

            var context = payload.UseDrawingContext
                ? DrawingContextProvider.GetContextSummary()
                : "";

            // Run on background thread — never block AutoCAD's main thread
            Task.Run(async () =>
            {
                _executor.BeginUndoGroup("ClaudeCAD-AI");
                await _ai.SendAsync(msg.Id, payload.History, context, ct);
                _executor.EndUndoGroup();
            }, ct);
        }

        private void HandleExecuteCommand(IpcMessage msg)
        {
            var payload = msg.Payload?.ToObject<ExecuteCommandPayload>();
            if (payload == null) return;

            var (success, message) = _executor.Execute(payload.Command, payload.Args ?? "");
            _bridge.Send(OutboundMessageType.CommandResult, new CommandResultPayload
            {
                CommandId = msg.Id,
                Success   = success,
                Message   = message
            }, msg.Id);
        }

        private void HandleGetDrawingContext(IpcMessage msg)
        {
            var ctx = DrawingContextProvider.GetContext();
            _bridge.Send(OutboundMessageType.DrawingContextUpdate, ctx, msg.Id);
        }

        private void HandleGetSelection(IpcMessage msg)
        {
            var sel = _executor.GetCurrentSelection();
            _bridge.Send(OutboundMessageType.SelectionChanged, new SelectionPayload { Objects = sel.Objects }, msg.Id);
        }

        // ── Tool call routing ─────────────────────────────────────────────────

        private void OnToolCallRequested(object sender, (string requestId, string tool, JObject input) e)
        {
            _bridge.Send(OutboundMessageType.ToolCallStart, new { tool = e.tool, input = e.input });

            (bool success, string message) result;

            switch (e.tool)
            {
                case "execute_autocad_command":
                    var cmd  = e.input["command"]?.ToString() ?? "";
                    var args = e.input["args"]?.ToString() ?? "";
                    result   = _executor.Execute(cmd, args);
                    break;

                case "run_lisp":
                    var code = e.input["code"]?.ToString() ?? "";
                    result   = _executor.ExecuteLisp(code);
                    break;

                case "set_layer":
                    var name   = e.input["name"]?.ToString() ?? "";
                    var create = e.input["create"]?.Value<bool>() ?? false;
                    var color  = e.input["color"]?.Value<short>() ?? 7;
                    result     = create
                        ? _executor.CreateLayer(name, color)
                        : _executor.SetCurrentLayer(name);
                    break;

                default:
                    result = (false, $"Unknown tool: {e.tool}");
                    break;
            }

            _bridge.Send(OutboundMessageType.ToolCallEnd, new
            {
                tool    = e.tool,
                success = result.success,
                message = result.message
            });

            // Push updated context after any tool execution
            var ctx = DrawingContextProvider.GetContext();
            _bridge.Send(OutboundMessageType.DrawingContextUpdate, ctx);
        }
    }
}
