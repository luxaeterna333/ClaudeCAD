import type { IpcMessage } from '../types'

type Handler = (msg: IpcMessage) => void

class IPCService {
  private handlers = new Map<string, Set<Handler>>()
  private connected = false

  constructor() {
    if (window.chrome?.webview) {
      window.chrome.webview.addEventListener('message', (e: MessageEvent) => {
        try {
          const msg: IpcMessage = typeof e.data === 'string'
            ? JSON.parse(e.data)
            : e.data
          this.dispatch(msg)
        } catch {
          console.error('[IPC] Parse error', e.data)
        }
      })
      this.connected = true
    } else {
      // Dev mode: simulate with mock events
      console.warn('[IPC] WebView2 not available — running in mock mode')
      this.startMockMode()
    }
  }

  // ── Send ──────────────────────────────────────────────────────────────────

  send(type: string, payload?: unknown, id?: string): string {
    const msgId = id ?? crypto.randomUUID().slice(0, 8)
    const msg: IpcMessage = { type, id: msgId, payload }

    if (this.connected) {
      window.chrome?.webview?.postMessage(JSON.stringify(msg))
    } else {
      // Mock: echo back to simulate responses
      this.handleMock(msg)
    }

    return msgId
  }

  // ── Subscribe ─────────────────────────────────────────────────────────────

  on(type: string, handler: Handler): () => void {
    if (!this.handlers.has(type))
      this.handlers.set(type, new Set())

    this.handlers.get(type)!.add(handler)

    return () => this.handlers.get(type)?.delete(handler)
  }

  once(type: string, id?: string): Promise<IpcMessage> {
    return new Promise(resolve => {
      const unsub = this.on(type, msg => {
        if (!id || msg.id === id) {
          unsub()
          resolve(msg)
        }
      })
    })
  }

  // ── Internals ─────────────────────────────────────────────────────────────

  private dispatch(msg: IpcMessage) {
    const set = this.handlers.get(msg.type)
    if (set) set.forEach(h => h(msg))

    // Also dispatch to wildcard listeners
    const all = this.handlers.get('*')
    if (all) all.forEach(h => h(msg))
  }

  // ── Mock mode (dev without AutoCAD) ──────────────────────────────────────

  private handleMock(msg: IpcMessage) {
    setTimeout(() => {
      switch (msg.type) {
        case 'GET_DRAWING_CONTEXT':
          this.dispatch({
            type: 'DRAWING_CONTEXT_UPDATE',
            id: msg.id,
            payload: {
              fileName: 'example.dwg',
              layers: [
                { name: '0',          color: 'white',  visible: true,  frozen: false, locked: false },
                { name: 'WALLS',      color: 'red',    visible: true,  frozen: false, locked: false },
                { name: 'DIMENSIONS', color: 'yellow', visible: true,  frozen: false, locked: false },
                { name: 'HATCH',      color: 'cyan',   visible: true,  frozen: false, locked: true  },
              ],
              objectCount: 142,
              selectedCount: 0,
              currentLayer: '0',
              currentSpace: 'Model',
              units: 'Millimeters'
            }
          })
          break

        case 'SEND_MESSAGE':
          this.simulateAIStream(msg.id, (msg.payload as { content: string })?.content)
          break

        case 'EXECUTE_COMMAND':
          this.dispatch({
            type: 'COMMAND_RESULT',
            id: msg.id,
            payload: { commandId: msg.id, success: true, message: 'Command sent (mock).' }
          })
          break
      }
    }, 50)
  }

  private simulateAIStream(requestId: string, _prompt: string) {
    const chunks = [
      'Понял задачу. ',
      'Сейчас выполню команду AutoCAD. ',
      '\n\nИспользую инструмент `execute_autocad_command` для создания линии.'
    ]
    let i = 0
    const interval = setInterval(() => {
      if (i < chunks.length) {
        this.dispatch({ type: 'AI_CHUNK', id: requestId, payload: { requestId, chunk: chunks[i++] } })
      } else {
        clearInterval(interval)
        this.dispatch({ type: 'AI_DONE', id: requestId, payload: { requestId, inputTokens: 120, outputTokens: 45 } })
      }
    }, 80)
  }

  private startMockMode() {
    // Send initial drawing context
    setTimeout(() => {
      this.dispatch({
        type: 'DRAWING_CONTEXT_UPDATE',
        id: 'init',
        payload: {
          fileName: 'example.dwg',
          layers: [
            { name: '0',          color: 'white',  visible: true,  frozen: false, locked: false },
            { name: 'WALLS',      color: 'red',    visible: true,  frozen: false, locked: false },
            { name: 'DIMENSIONS', color: 'yellow', visible: true,  frozen: false, locked: false },
          ],
          objectCount: 142,
          selectedCount: 0,
          currentLayer: '0',
          currentSpace: 'Model',
          units: 'Millimeters'
        }
      })
    }, 300)
  }
}

export const ipc = new IPCService()
