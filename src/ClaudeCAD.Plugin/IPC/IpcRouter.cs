using Autodesk.AutoCAD.ApplicationServices;
using ClaudeCAD.Core.AI;
using ClaudeCAD.Core.License;
using ClaudeCAD.Core.Logging;
using ClaudeCAD.Core.Storage;
using ClaudeCAD.Plugin.AutoLISP;
using ClaudeCAD.Plugin.Drawing;
using System.Text.Json;

namespace ClaudeCAD.Plugin.IPC;

/// <summary>
/// Routes incoming IPC messages from the UI to the correct AutoCAD/AI handler.
///
/// ARCHITECTURE NOTE:
/// WebView2 is NOT a named-pipe client — it connects via postMessage.
/// PaletteHostControl subscribes PipeServer.MessageReceived → ForwardToWebViewAsync.
/// Therefore all outgoing responses MUST go through DispatchAsync (fires MessageReceived)
/// rather than Broadcast (writes only to named-pipe byte streams).
/// </summary>
public sealed class IpcRouter
{
    private readonly PipeServer _pipe;
    private readonly ClaudeClient _claude;

    private CancellationTokenSource? _streamCts;

    public IpcRouter(PipeServer pipe)
    {
        _pipe = pipe;
        _claude = new ClaudeClient(
            SettingsRepository.GetString("api_key", ""),
            SettingsRepository.GetString("api_base", "https://api.wellflow.dev"));

        pipe.MessageReceived += HandleAsync;
    }

    // ─── Helper: send outgoing response to UI ────────────────────────────────
    private void Send(IpcMessage msg) => _pipe.SendToUi(msg);

    private async Task HandleAsync(IpcMessage msg)
    {
        try
        {
            switch (msg.Type)
            {
                case IpcMessageType.ChatMessage:
                    await HandleChatAsync(msg);
                    break;

                case IpcMessageType.CancelStream:
                    _streamCts?.Cancel();
                    break;

                case IpcMessageType.ExecuteCommand:
                    HandleExecuteCommand(msg);
                    break;

                case IpcMessageType.ExecuteLisp:
                    HandleExecuteLisp(msg);
                    break;

                case IpcMessageType.GetContext:
                    HandleGetContext(msg);
                    break;

                case IpcMessageType.GetLayers:
                    HandleGetLayers(msg);
                    break;

                case IpcMessageType.ValidateLicense:
                    await HandleValidateLicenseAsync(msg);
                    break;

                case IpcMessageType.SaveSettings:
                    HandleSaveSettings(msg);
                    break;

                case IpcMessageType.GetSettings:
                    HandleGetSettings(msg);
                    break;

                case IpcMessageType.AcceptDiff:
                    HandleAcceptDiff(msg);
                    break;

                case IpcMessageType.RejectDiff:
                    HandleRejectDiff(msg);
                    break;

                case IpcMessageType.Ping:
                    Send(new IpcMessage { Type = IpcMessageType.PluginReady });
                    break;
            }
        }
        catch (OperationCanceledException)
        {
            Send(new IpcMessage
            {
                Type = IpcMessageType.AiDone,
                Payload = null,
                CorrelationId = msg.Id
            });
        }
        catch (ClaudeException cex)
        {
            AppLogger.Warn("ClaudeException [{Code}]: {Title}", cex.Error.Code, cex.Error.Title);
            Send(new IpcMessage
            {
                Type = IpcMessageType.AiError,
                Payload = JsonSerializer.Serialize(cex.Error),
                CorrelationId = msg.Id
            });
        }
        catch (System.Exception ex)
        {
            AppLogger.Error(ex, "IpcRouter handler error for {Type}", msg.Type);
            var err = ClaudeErrors.Unknown($"{ex.GetType().Name}: {ex.Message}");
            Send(new IpcMessage
            {
                Type = IpcMessageType.AiError,
                Payload = JsonSerializer.Serialize(err),
                CorrelationId = msg.Id
            });
        }
    }

    private async Task HandleChatAsync(IpcMessage msg)
    {
        if (string.IsNullOrWhiteSpace(msg.Payload)) return;

        var request = JsonSerializer.Deserialize<ChatRequest>(msg.Payload)
            ?? throw new InvalidOperationException("Invalid chat payload");

        // Cancel any in-progress stream before starting a new one
        _streamCts?.Cancel();
        _streamCts = new CancellationTokenSource();
        var ct = _streamCts.Token;

        // ── Собираем контекст чертежа СИНХРОННО на вызывающем потоке ──────────
        // ВАЖНО: AutoCAD .NET API (Transaction, Editor, Database) нельзя вызывать
        // из Task.Run / thread pool — это вызывает AccessViolationException в mscorlib.
        // HandleAsync вызывается из OnWebMessageReceived (WinForms UI thread),
        // поэтому здесь мы ещё на UI-потоке AutoCAD и доступ к API безопасен.
        // LockDocument с promptIfNotQuiescent=false сразу бросает исключение
        // если документ заблокирован — не виснет.
        string drawingCtx = "";
        // Если пользователь прикрепил изображение — контекст чертежа не нужен,
        // задача — векторизовать картинку, а не анализировать активный документ.
        // Это даёт огромный выигрыш по скорости и точности.
        bool hasImages = request.Images != null && request.Images.Count > 0;
        if (!hasImages)
        {
            try
            {
                var doc = AcadApp.DocumentManager.MdiActiveDocument;
                if (doc != null)
                {
                    using (doc.LockDocument(
                        Autodesk.AutoCAD.ApplicationServices.DocumentLockMode.ProtectedAutoWrite,
                        null, null, false))
                    {
                        var ctx = DrawingContextBuilder.BuildFullContext(doc, request.IncludeSelection);
                        drawingCtx = JsonSerializer.Serialize(ctx);
                        AppLogger.Info("Drawing context: {File} | слоёв={Layers} | объектов={Total} | выделено={Sel}",
                            ctx.FileName, ctx.Layers.Count, ctx.Stats.TotalObjects, ctx.Selection.Count);
                    }
                }
                else
                {
                    AppLogger.Warn("Drawing context: документ не открыт");
                }
            }
            catch (System.Exception ex)
            {
                AppLogger.Warn("Drawing context unavailable: {Err}", ex.Message);
            }
        }
        else
        {
            AppLogger.Info("Drawing context: пропускаем (запрос с {N} изображениями)", request.Images!.Count);
        }

        // Переходим на thread pool для всей работы с сетью (стриминг Claude).
        // После этого await AutoCAD API вызывать НЕЛЬЗЯ.
        await Task.Delay(0).ConfigureAwait(false);

        // Persist user message (non-fatal if DB unavailable)
        try { ChatRepository.AddMessage(request.ThreadId, "user", request.Content); } catch { }

        // Stream from Claude
        var streamPayload = new
        {
            content = request.Content,
            history = request.History,
            useThinking = request.UseThinking,
            verify = request.Verify,  // включить two-pass верификацию
            images = request.Images,  // мультимодальные вложения
        };

        var fullReply = new System.Text.StringBuilder();
        int thinkChunks = 0, textChunks = 0, thinkChars = 0, textChars = 0;
        try
        {
            await foreach (var (chunk, isThinking) in _claude.StreamAsync(streamPayload, drawingCtx, ct))
            {
                if (isThinking) { thinkChunks++; thinkChars += chunk?.Length ?? 0; }
                else { textChunks++; textChars += chunk?.Length ?? 0; fullReply.Append(chunk); }
                Send(new IpcMessage
                {
                    Type = isThinking ? IpcMessageType.AiThinkingChunk : IpcMessageType.AiChunk,
                    Payload = chunk,
                    CorrelationId = msg.Id
                });
            }
            AppLogger.Info("Stream stats: thinking={TChunks}/{TChars} text={XChunks}/{XChars}",
                thinkChunks, thinkChars, textChunks, textChars);
        }
        catch (OperationCanceledException)
        {
            AppLogger.Info("Stream cancelled by user, correlationId={Id}", msg.Id);
        }
        catch (ClaudeException cex)
        {
            AppLogger.Warn("Stream error [{Code}]: {Title}", cex.Error.Code, cex.Error.Title);
            Send(new IpcMessage
            {
                Type = IpcMessageType.AiError,
                Payload = JsonSerializer.Serialize(cex.Error),
                CorrelationId = msg.Id
            });
            return; // Don't send AiDone — error replaces it
        }

        var reply = fullReply.ToString();
        try { ChatRepository.AddMessage(request.ThreadId, "assistant", reply); } catch { }

        Send(new IpcMessage
        {
            Type = IpcMessageType.AiDone,
            Payload = reply,
            CorrelationId = msg.Id
        });
    }

    private void HandleExecuteCommand(IpcMessage msg)
    {
        if (string.IsNullOrWhiteSpace(msg.Payload)) return;
        var cmd = msg.Payload.Trim();
        if (!cmd.EndsWith(" ")) cmd += " ";

        RunOnDocThread(doc =>
        {
            using var tr = doc.TransactionManager.StartOpenCloseTransaction();
            doc.SendStringToExecute(cmd, false, false, false);
            tr.Commit();
        });
    }

    private void HandleExecuteLisp(IpcMessage msg)
    {
        if (string.IsNullOrWhiteSpace(msg.Payload)) return;
        RunOnDocThread(doc =>
        {
            var result = LispExecutor.Execute(doc, msg.Payload);
            Send(new IpcMessage
            {
                Type = IpcMessageType.LispResult,
                Payload = result,
                CorrelationId = msg.Id
            });
        });
    }

    private void HandleGetContext(IpcMessage msg)
    {
        RunOnDocThread(doc =>
        {
            var ctx = DrawingContextBuilder.BuildFullContext(doc, includeSelection: true);
            Send(new IpcMessage
            {
                Type = IpcMessageType.DrawingContext,
                Payload = JsonSerializer.Serialize(ctx),
                CorrelationId = msg.Id
            });
        });
    }

    private void HandleGetLayers(IpcMessage msg)
    {
        RunOnDocThread(doc =>
        {
            var layers = DrawingContextBuilder.GetLayers(doc);
            Send(new IpcMessage
            {
                Type = IpcMessageType.LayerList,
                Payload = JsonSerializer.Serialize(layers),
                CorrelationId = msg.Id
            });
        });
    }

    private async Task HandleValidateLicenseAsync(IpcMessage msg)
    {
        if (string.IsNullOrWhiteSpace(msg.Payload)) return;
        var key = msg.Payload.Trim();
        var result = await LicenseManager.Instance.ActivateAsync(key);
        Send(new IpcMessage
        {
            Type = IpcMessageType.LicenseStatus,
            Payload = JsonSerializer.Serialize(result),
            CorrelationId = msg.Id
        });
    }

    private void HandleSaveSettings(IpcMessage msg)
    {
        if (string.IsNullOrWhiteSpace(msg.Payload)) return;
        var dict = JsonSerializer.Deserialize<Dictionary<string, string>>(msg.Payload);
        if (dict == null) return;
        foreach (var kvp in dict)
            SettingsRepository.Set(kvp.Key, kvp.Value);

        // Hot-reload connection if API credentials changed
        if (dict.ContainsKey("api_key") || dict.ContainsKey("api_base"))
        {
            _claude.Reconfigure(
                SettingsRepository.GetString("api_key", ""),
                SettingsRepository.GetString("api_base", "https://api.wellflow.dev"));
        }
    }

    private void HandleGetSettings(IpcMessage msg)
    {
        var all = SettingsRepository.GetAll();
        Send(new IpcMessage
        {
            Type = IpcMessageType.SaveSettings,  // UI listens on SaveSettings for incoming settings
            Payload = JsonSerializer.Serialize(all),
            CorrelationId = msg.Id
        });
    }

    private void HandleAcceptDiff(IpcMessage msg)
    {
        if (string.IsNullOrWhiteSpace(msg.Payload))
        {
            AppLogger.Warn("AcceptDiff: пустой payload");
            return;
        }

        DiffPayload? diff;
        try
        {
            diff = JsonSerializer.Deserialize<DiffPayload>(msg.Payload);
        }
        catch (System.Exception ex)
        {
            AppLogger.Error(ex, "AcceptDiff: ошибка парсинга payload");
            return;
        }

        if (diff?.LispCode == null)
        {
            var preview = msg.Payload.Length > 200 ? msg.Payload.Substring(0, 200) + "..." : msg.Payload;
            AppLogger.Warn("AcceptDiff: lispCode=null после парсинга. Payload: {P}", preview);
            return;
        }

        var doc = AcadApp.DocumentManager.MdiActiveDocument;
        if (doc == null)
        {
            AppLogger.Warn("AcceptDiff: активный документ отсутствует");
            return;
        }

        AppLogger.Info("AcceptDiff: выполняем LISP, {Len} символов", diff.LispCode.Length);
        // SendStringToExecute сама ставит команду в очередь AutoCAD — lock не нужен.
        // Более того, lock на UI-потоке может помешать AutoCAD взять команду из очереди.
        LispExecutor.Execute(doc, diff.LispCode);
    }

    private void HandleRejectDiff(IpcMessage msg)
    {
        AppLogger.Info("Diff rejected, correlationId={Id}", msg.CorrelationId);
    }

    // ─── Thread helpers ───────────────────────────────────────────────────────

    private static void RunOnDocThread(Action<Autodesk.AutoCAD.ApplicationServices.Document> action)
    {
        var doc = AcadApp.DocumentManager.MdiActiveDocument;
        if (doc == null) return;
        using (doc.LockDocument()) action(doc);
    }

    private static Task<T> RunOnDocThreadAsync<T>(Func<T> func)
    {
        return Task.Run(() =>
        {
            var doc = AcadApp.DocumentManager.MdiActiveDocument;
            if (doc != null)
                using (doc.LockDocument())
                    return func();
            return func();
        });
    }

    private sealed record ChatRequest(
        [property: System.Text.Json.Serialization.JsonPropertyName("threadId")]         string ThreadId,
        [property: System.Text.Json.Serialization.JsonPropertyName("content")]          string Content,
        [property: System.Text.Json.Serialization.JsonPropertyName("includeSelection")] bool IncludeSelection,
        [property: System.Text.Json.Serialization.JsonPropertyName("useThinking")]      bool UseThinking,
        [property: System.Text.Json.Serialization.JsonPropertyName("verify")]           bool Verify,
        [property: System.Text.Json.Serialization.JsonPropertyName("history")]          List<ChatHistoryItem>? History,
        [property: System.Text.Json.Serialization.JsonPropertyName("images")]           List<ChatImagePayload>? Images);

    public sealed record ChatImagePayload(
        [property: System.Text.Json.Serialization.JsonPropertyName("data")]      string Data,
        [property: System.Text.Json.Serialization.JsonPropertyName("mediaType")] string MediaType);

    private sealed record DiffPayload(
        [property: System.Text.Json.Serialization.JsonPropertyName("lispCode")]    string? LispCode,
        [property: System.Text.Json.Serialization.JsonPropertyName("description")] string? Description);
}
