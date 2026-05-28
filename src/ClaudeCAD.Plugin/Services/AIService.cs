using System;
using System.Collections.Generic;
using System.IO;
using System.Net.Http;
using System.Net.Http.Headers;
using System.Text;
using System.Threading;
using System.Threading.Tasks;
using ClaudeCAD.IPC;
using Newtonsoft.Json;
using Newtonsoft.Json.Linq;

namespace ClaudeCAD.Services
{
    /// <summary>
    /// Calls the Claude API at https://api.wellflow.dev with streaming SSE.
    /// Supports tool_use for AutoCAD command execution.
    /// </summary>
    public sealed class AIService
    {
        private const string BaseUrl = "https://api.wellflow.dev";
        private const string Model   = "claude-sonnet-4-6";

        private static readonly HttpClient _http = new HttpClient
        {
            Timeout = TimeSpan.FromMinutes(5)
        };

        // Fired for each text delta chunk
        public event EventHandler<(string requestId, string chunk)>?  ChunkReceived;
        // Fired when streaming is complete
        public event EventHandler<(string requestId, int input, int output)>? Completed;
        // Fired on error
        public event EventHandler<(string requestId, string error)>?  ErrorOccurred;
        // Fired when AI requests an AutoCAD tool call
        public event EventHandler<(string requestId, string tool, JObject input)>? ToolCallRequested;

        // ── Tool definitions sent to Claude ──────────────────────────────────

        private static readonly JArray Tools = JArray.Parse(@"[
          {
            ""name"": ""execute_autocad_command"",
            ""description"": ""Execute a native AutoCAD command. Use this to perform drafting operations on the active drawing."",
            ""input_schema"": {
              ""type"": ""object"",
              ""properties"": {
                ""command"": { ""type"": ""string"", ""description"": ""AutoCAD command name, e.g. LINE, CIRCLE, LAYER"" },
                ""args"":    { ""type"": ""string"", ""description"": ""Command arguments/options string"" }
              },
              ""required"": [""command""]
            }
          },
          {
            ""name"": ""run_lisp"",
            ""description"": ""Execute an AutoLISP expression in the active drawing."",
            ""input_schema"": {
              ""type"": ""object"",
              ""properties"": {
                ""code"": { ""type"": ""string"", ""description"": ""AutoLISP expression(s) to evaluate"" }
              },
              ""required"": [""code""]
            }
          },
          {
            ""name"": ""set_layer"",
            ""description"": ""Create or switch to a named layer."",
            ""input_schema"": {
              ""type"": ""object"",
              ""properties"": {
                ""name"":  { ""type"": ""string"" },
                ""color"": { ""type"": ""integer"", ""description"": ""AutoCAD color index 1-255"" },
                ""create"":{ ""type"": ""boolean"", ""description"": ""Create the layer if it doesn't exist"" }
              },
              ""required"": [""name""]
            }
          }
        ]");

        // ── Public API ────────────────────────────────────────────────────────

        public async Task SendAsync(
            string requestId,
            List<ChatMessage> history,
            string drawingContextSummary,
            CancellationToken ct = default)
        {
            var systemPrompt = BuildSystemPrompt(drawingContextSummary);

            var messages = new JArray();
            foreach (var m in history)
                messages.Add(new JObject
                {
                    ["role"]    = m.Role,
                    ["content"] = m.Content
                });

            var body = new JObject
            {
                ["model"]      = Model,
                ["max_tokens"] = 4096,
                ["system"]     = systemPrompt,
                ["tools"]      = Tools,
                ["stream"]     = true,
                ["messages"]   = messages
            };

            await StreamRequestAsync(requestId, body.ToString(Formatting.None), ct);
        }

        // ── Internals ─────────────────────────────────────────────────────────

        private async Task StreamRequestAsync(string requestId, string bodyJson, CancellationToken ct)
        {
            var req = new HttpRequestMessage(HttpMethod.Post, $"{BaseUrl}/v1/messages");
            req.Headers.Accept.Add(new MediaTypeWithQualityHeaderValue("text/event-stream"));
            req.Content = new StringContent(bodyJson, Encoding.UTF8, "application/json");

            HttpResponseMessage resp;
            try
            {
                resp = await _http.SendAsync(req, HttpCompletionOption.ResponseHeadersRead, ct);
            }
            catch (Exception ex)
            {
                ErrorOccurred?.Invoke(this, (requestId, ex.Message));
                return;
            }

            if (!resp.IsSuccessStatusCode)
            {
                var err = await resp.Content.ReadAsStringAsync();
                ErrorOccurred?.Invoke(this, (requestId, $"HTTP {(int)resp.StatusCode}: {err}"));
                return;
            }

            using var stream = await resp.Content.ReadAsStreamAsync();
            using var reader = new StreamReader(stream);

            int inputTokens = 0, outputTokens = 0;
            string? currentToolName = null;
            var toolInputBuilder = new StringBuilder();

            while (!reader.EndOfStream && !ct.IsCancellationRequested)
            {
                var line = await reader.ReadLineAsync();
                if (string.IsNullOrEmpty(line)) continue;
                if (!line.StartsWith("data: ")) continue;

                var data = line.Substring("data: ".Length);
                if (data == "[DONE]") break;

                JObject? evt;
                try { evt = JObject.Parse(data); }
                catch { continue; }

                var evtType = evt["type"]?.ToString();

                switch (evtType)
                {
                    case "content_block_start":
                        var blockType = evt["content_block"]?["type"]?.ToString();
                        if (blockType == "tool_use")
                        {
                            currentToolName  = evt["content_block"]?["name"]?.ToString();
                            toolInputBuilder.Clear();
                        }
                        break;

                    case "content_block_delta":
                        var deltaType = evt["delta"]?["type"]?.ToString();
                        if (deltaType == "text_delta")
                        {
                            var chunk = evt["delta"]?["text"]?.ToString() ?? "";
                            if (!string.IsNullOrEmpty(chunk))
                                ChunkReceived?.Invoke(this, (requestId, chunk));
                        }
                        else if (deltaType == "input_json_delta" && currentToolName != null)
                        {
                            toolInputBuilder.Append(evt["delta"]?["partial_json"]?.ToString() ?? "");
                        }
                        break;

                    case "content_block_stop":
                        if (currentToolName != null)
                        {
                            JObject toolInput;
                            try { toolInput = JObject.Parse(toolInputBuilder.ToString()); }
                            catch { toolInput = new JObject(); }

                            ToolCallRequested?.Invoke(this, (requestId, currentToolName, toolInput));
                            currentToolName = null;
                            toolInputBuilder.Clear();
                        }
                        break;

                    case "message_delta":
                        inputTokens  = evt["usage"]?["input_tokens"]?.Value<int>()  ?? inputTokens;
                        outputTokens = evt["usage"]?["output_tokens"]?.Value<int>() ?? outputTokens;
                        break;

                    case "message_stop":
                        Completed?.Invoke(this, (requestId, inputTokens, outputTokens));
                        return;

                    case "error":
                        var msg = evt["error"]?["message"]?.ToString() ?? "Unknown error";
                        ErrorOccurred?.Invoke(this, (requestId, msg));
                        return;
                }
            }

            Completed?.Invoke(this, (requestId, inputTokens, outputTokens));
        }

        private static string BuildSystemPrompt(string drawingContext)
        {
            return $@"You are ClaudeCAD — an expert AI assistant embedded inside AutoCAD.
You have deep knowledge of AutoCAD commands, AutoLISP, 2D drafting standards (GOST, ISO, ANSI), layers, blocks, dimensions, and CAD workflows.

When the user asks you to perform drawing operations, use the provided tools to execute AutoCAD commands directly.
Always prefer using tools over just describing what to do.
When executing commands, group related operations with begin_undo_group / end_undo_group.

CURRENT DRAWING STATE:
{drawingContext}

RULES:
- Always confirm destructive operations before executing.
- Use correct AutoCAD command syntax.
- Explain what you are doing in one sentence before each tool call.
- After executing, briefly describe the result.
- If a command requires user input mid-execution, describe what inputs are needed.
- Respond in the same language the user writes in.";
        }
    }
}
