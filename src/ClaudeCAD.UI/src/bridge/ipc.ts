/** IPC bridge between React UI and AutoCAD plugin via WebView2 postMessage */

export const IpcMessageType = {
  // Plugin → UI
  DrawingContext:    'DrawingContext',
  SelectionChanged:  'SelectionChanged',
  CommandResult:     'CommandResult',
  LispResult:        'LispResult',
  LayerList:         'LayerList',
  AiChunk:           'AiChunk',
  AiThinkingChunk:   'AiThinkingChunk',
  AiDone:            'AiDone',
  AiError:           'AiError',
  LicenseStatus:     'LicenseStatus',
  PluginReady:       'PluginReady',
  // UI → Plugin
  ExecuteCommand:    'ExecuteCommand',
  ExecuteLisp:       'ExecuteLisp',
  GetContext:        'GetContext',
  GetLayers:         'GetLayers',
  ValidateLicense:   'ValidateLicense',
  SaveSettings:      'SaveSettings',
  GetSettings:       'GetSettings',
  ChatMessage:       'ChatMessage',
  CancelStream:      'CancelStream',
  AcceptDiff:        'AcceptDiff',
  RejectDiff:        'RejectDiff',
  Ping:              'Ping',
} as const

export type IpcMessageTypeName = typeof IpcMessageType[keyof typeof IpcMessageType]

export interface IpcMessage {
  id: string
  type: IpcMessageTypeName
  payload?: string
  correlationId?: string
  ts: number
}

type MessageHandler = (msg: IpcMessage) => void
const handlers = new Map<IpcMessageTypeName, Set<MessageHandler>>()

function send(msg: Omit<IpcMessage, 'id' | 'ts'>) {
  const full: IpcMessage = { ...msg, id: crypto.randomUUID(), ts: Date.now() }
  const json = JSON.stringify(full)

  if (window.chrome?.webview) {
    // WebView2 in production
    window.chrome.webview.postMessage(json)
  } else {
    // Dev mode — mock responses via MockIpc
    MockIpc.handle(full)
  }
}

function on(type: IpcMessageTypeName, handler: MessageHandler): () => void {
  if (!handlers.has(type)) handlers.set(type, new Set())
  handlers.get(type)!.add(handler)
  return () => handlers.get(type)?.delete(handler)
}

function dispatch(msg: IpcMessage) {
  handlers.get(msg.type)?.forEach(h => h(msg))
}

// Wire up WebView2 message receiver
if (window.chrome?.webview) {
  window.chrome.webview.addEventListener('message', (e: MessageEvent) => {
    try { dispatch(JSON.parse(e.data as string)) }
    catch { console.error('[IPC] bad message', e.data) }
  })
}

export const ipc = { send, on, dispatch }

// ─── Dev mock (used in Vite dev server) ─────────────────────
const MockIpc = {
  handle(msg: IpcMessage) {
    setTimeout(() => {
      if (msg.type === IpcMessageType.Ping) {
        ipc.dispatch({ id: crypto.randomUUID(), type: IpcMessageType.PluginReady, ts: Date.now() })
      }
      if (msg.type === IpcMessageType.GetLayers) {
        ipc.dispatch({
          id: crypto.randomUUID(),
          type: IpcMessageType.LayerList,
          correlationId: msg.id,
          ts: Date.now(),
          payload: JSON.stringify(MOCK_LAYERS)
        })
      }
      if (msg.type === IpcMessageType.ChatMessage) {
        const text = '**ClaudeCAD (DEV MODE)**: Это демо-ответ. В реальной версии здесь будет ответ Claude Sonnet.'
        // Stream fake chunks
        let i = 0
        const chunks = text.split(' ')
        const interval = setInterval(() => {
          if (i < chunks.length) {
            ipc.dispatch({ id: crypto.randomUUID(), type: IpcMessageType.AiChunk, correlationId: msg.id, ts: Date.now(), payload: chunks[i++] + ' ' })
          } else {
            clearInterval(interval)
            ipc.dispatch({ id: crypto.randomUUID(), type: IpcMessageType.AiDone, correlationId: msg.id, ts: Date.now(), payload: text })
          }
        }, 60)
      }
    }, 100)
  }
}

const MOCK_LAYERS = [
  { name: 'A-WALL', color: '#a5d6a7', isOn: true, isFrozen: false, isLocked: false, objectCount: 632 },
  { name: 'A-DOOR', color: '#ffcc80', isOn: true, isFrozen: false, isLocked: false, objectCount: 48 },
  { name: 'A-WINDOW', color: '#ce93d8', isOn: true, isFrozen: false, isLocked: false, objectCount: 36 },
  { name: 'DIM-01', color: '#fff59d', isOn: true, isFrozen: false, isLocked: false, objectCount: 184 },
  { name: 'TEXT-STD', color: '#cfd8dc', isOn: true, isFrozen: true, isLocked: false, objectCount: 92 },
]

// TypeScript global augment for WebView2
declare global {
  interface Window {
    chrome?: {
      webview?: {
        postMessage(data: string): void
        addEventListener(event: 'message', handler: (e: MessageEvent) => void): void
      }
    }
  }
}
