using System.IO;
using System.IO.Pipes;
using System.Text;
using System.Text.Json;
using ClaudeCAD.Core.Logging;

namespace ClaudeCAD.Plugin.IPC;

/// <summary>
/// Named-pipe server — one connection per WebView2 client.
/// Messages are newline-delimited JSON.
/// </summary>
public sealed class PipeServer : IDisposable
{
    public const string PipeName = "ClaudeCAD_IPC";

    private readonly CancellationTokenSource _cts = new();
    private readonly List<ClientSession> _clients = new List<ClientSession>();
    private readonly object _clientsLock = new object();
    private Task? _acceptLoop;

    /// <summary>Incoming messages from clients/WebView2 → handled by IpcRouter.</summary>
    public event Func<IpcMessage, Task>? MessageReceived;

    /// <summary>
    /// Outgoing messages from IpcRouter → forwarded to WebView2 by PaletteHostControl.
    /// Kept separate from MessageReceived to avoid re-entry and fire-and-forget ordering issues.
    /// </summary>
    public event Action<IpcMessage>? OutgoingMessage;

    public void Start()
    {
        _acceptLoop = AcceptLoopAsync(_cts.Token);
        AppLogger.Info("IPC pipe server started: {PipeName}", PipeName);
    }

    public void Stop()
    {
        _cts.Cancel();
        _acceptLoop?.Wait(TimeSpan.FromSeconds(2));
    }

    public void Broadcast(IpcMessage message)
    {
        var json = JsonSerializer.Serialize(message) + "\n";
        var bytes = Encoding.UTF8.GetBytes(json);
        lock (_clientsLock)
        {
            foreach (var c in _clients.ToArray())
                c.TrySend(bytes);
        }
    }

    public async Task BroadcastAsync(IpcMessage message, CancellationToken ct = default)
    {
        var json = JsonSerializer.Serialize(message) + "\n";
        var bytes = Encoding.UTF8.GetBytes(json);
        List<ClientSession> snapshot;
        lock (_clientsLock) snapshot = _clients.ToList();
        await Task.WhenAll(snapshot.Select(c => c.SendAsync(bytes, ct)));
    }

    private async Task AcceptLoopAsync(CancellationToken ct)
    {
        while (!ct.IsCancellationRequested)
        {
            try
            {
                var pipe = new NamedPipeServerStream(
                    PipeName,
                    PipeDirection.InOut,
                    NamedPipeServerStream.MaxAllowedServerInstances,
                    PipeTransmissionMode.Byte,
                    PipeOptions.Asynchronous);

                await pipe.WaitForConnectionAsync(ct);
                var session = new ClientSession(pipe, OnMessageReceived, OnClientDisconnected);
                lock (_clientsLock) _clients.Add(session);
                _ = session.StartReadLoopAsync(ct);
            }
            catch (OperationCanceledException) { break; }
            catch (System.Exception ex)
            {
                AppLogger.Error(ex, "IPC accept error");
                await Task.Delay(500, ct);
            }
        }
    }

    /// <summary>Directly dispatch an incoming message to IpcRouter subscribers.</summary>
    public Task DispatchAsync(IpcMessage msg) => OnMessageReceived(msg);

    /// <summary>Send an outgoing response message to WebView2 (fires OutgoingMessage event).</summary>
    public void SendToUi(IpcMessage msg) => OutgoingMessage?.Invoke(msg);

    private async Task OnMessageReceived(IpcMessage msg)
    {
        if (MessageReceived != null)
            await MessageReceived.Invoke(msg);
    }

    private void OnClientDisconnected(ClientSession session)
    {
        lock (_clientsLock) _clients.Remove(session);
    }

    public void Dispose()
    {
        _cts.Cancel();
        _cts.Dispose();
    }

    private sealed class ClientSession(
        NamedPipeServerStream pipe,
        Func<IpcMessage, Task> onMessage,
        Action<ClientSession> onDisconnect)
    {
        public void TrySend(byte[] bytes)
        {
            try { pipe.Write(bytes, 0, bytes.Length); }
            catch { onDisconnect(this); }
        }

        public async Task SendAsync(byte[] bytes, CancellationToken ct)
        {
            try { await pipe.WriteAsync(bytes, 0, bytes.Length, ct); }
            catch { onDisconnect(this); }
        }

        public async Task StartReadLoopAsync(CancellationToken ct)
        {
            using var reader = new StreamReader(pipe, Encoding.UTF8);
            try
            {
                string? line;
                while (!ct.IsCancellationRequested && (line = await reader.ReadLineAsync()) != null)
                {
                    if (string.IsNullOrWhiteSpace(line)) continue;
                    try
                    {
                        var msg = JsonSerializer.Deserialize<IpcMessage>(line);
                        if (msg != null) await onMessage(msg);
                    }
                    catch (JsonException ex)
                    {
                        AppLogger.Warn("IPC bad JSON: {Err}", ex.Message);
                    }
                }
            }
            catch (OperationCanceledException) { }
            catch (System.Exception ex)
            {
                AppLogger.Error(ex, "IPC read error");
            }
            finally
            {
                onDisconnect(this);
                pipe.Dispose();
            }
        }
    }
}
