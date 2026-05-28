import { useState, useCallback, useRef } from 'react'
import { ipc } from '../services/ipc'
import type { ChatMessage, ToolCall } from '../types'

export function useAIChat() {
  const [messages, setMessages]     = useState<ChatMessage[]>([])
  const [isStreaming, setIsStreaming]= useState(false)
  const [tokenInfo, setTokenInfo]   = useState({ input: 0, output: 0 })
  const activeIdRef = useRef<string | null>(null)
  const unsubsRef   = useRef<Array<() => void>>([])

  const clearSubs = () => {
    unsubsRef.current.forEach(fn => fn())
    unsubsRef.current = []
  }

  const sendMessage = useCallback((content: string, useContext = true) => {
    if (isStreaming) return

    const userMsg: ChatMessage = {
      id:        crypto.randomUUID(),
      role:      'user',
      content,
      timestamp: Date.now()
    }

    const assistantMsg: ChatMessage = {
      id:        crypto.randomUUID(),
      role:      'assistant',
      content:   '',
      timestamp: Date.now(),
      pending:   true,
      toolCalls: []
    }

    setMessages(prev => [...prev, userMsg, assistantMsg])
    setIsStreaming(true)

    // Build history for API (exclude current pending)
    const history = [...messages, userMsg].map(m => ({
      role:    m.role === 'user' ? 'user' : 'assistant',
      content: m.content
    }))

    const reqId = ipc.send('SEND_MESSAGE', { content, history, useContext })
    activeIdRef.current = reqId

    clearSubs()

    unsubsRef.current.push(
      ipc.on('AI_CHUNK', msg => {
        const p = msg.payload as { requestId: string; chunk: string }
        if (p.requestId !== reqId) return

        setMessages(prev => prev.map(m =>
          m.id === assistantMsg.id
            ? { ...m, content: m.content + p.chunk }
            : m
        ))
      }),

      ipc.on('TOOL_CALL_START', msg => {
        const p = msg.payload as { tool: string; input: Record<string, unknown> }
        setMessages(prev => prev.map(m =>
          m.id === assistantMsg.id
            ? { ...m, toolCalls: [...(m.toolCalls ?? []), { tool: p.tool, input: p.input }] }
            : m
        ))
      }),

      ipc.on('TOOL_CALL_END', msg => {
        const p = msg.payload as { tool: string; success: boolean; message: string }
        setMessages(prev => prev.map(m => {
          if (m.id !== assistantMsg.id) return m
          const calls = [...(m.toolCalls ?? [])]
          const idx   = calls.findLastIndex(c => c.tool === p.tool && c.success === undefined)
          if (idx >= 0) calls[idx] = { ...calls[idx], success: p.success, message: p.message }
          return { ...m, toolCalls: calls }
        }))
      }),

      ipc.on('AI_DONE', msg => {
        const p = msg.payload as { requestId: string; inputTokens: number; outputTokens: number }
        if (p.requestId !== reqId) return

        setMessages(prev => prev.map(m =>
          m.id === assistantMsg.id ? { ...m, pending: false } : m
        ))
        setTokenInfo({ input: p.inputTokens, output: p.outputTokens })
        setIsStreaming(false)
        clearSubs()
      }),

      ipc.on('AI_ERROR', msg => {
        const p = msg.payload as { requestId: string; message: string }
        if (p.requestId !== reqId) return

        setMessages(prev => prev.map(m =>
          m.id === assistantMsg.id
            ? { ...m, content: `❌ Ошибка: ${p.message}`, pending: false }
            : m
        ))
        setIsStreaming(false)
        clearSubs()
      })
    )
  }, [messages, isStreaming])

  const cancelStream = useCallback(() => {
    if (!isStreaming) return
    ipc.send('CANCEL_AI')
    setIsStreaming(false)
    clearSubs()
    setMessages(prev => prev.map((m, i) =>
      i === prev.length - 1 && m.pending ? { ...m, pending: false } : m
    ))
  }, [isStreaming])

  const clearHistory = useCallback(() => {
    setMessages([])
    setTokenInfo({ input: 0, output: 0 })
  }, [])

  return { messages, isStreaming, tokenInfo, sendMessage, cancelStream, clearHistory }
}
