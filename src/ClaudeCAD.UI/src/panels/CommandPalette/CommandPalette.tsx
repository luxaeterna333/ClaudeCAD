import { useState, useEffect, useRef } from 'react'
import { C } from '@/design-tokens'
import { ClaudeSpark } from '@/components/ClaudeSpark'
import { Icon } from '@/components/ui/Icon'
import { useChatStore } from '@/store/chat'
import { ipc, IpcMessageType } from '@/bridge/ipc'

type Mode = 'ask' | 'agent' | 'lisp' | 'audit'

interface Suggestion {
  id: string
  title: string
  description: string
  meta: string[]
  lispCode?: string
}

interface Props { onClose: () => void }

export function CommandPalette({ onClose }: Props) {
  const [query, setQuery] = useState('')
  const [mode, setMode] = useState<Mode>('ask')
  const [suggestions, setSuggestions] = useState<Suggestion[]>([])
  const [selected, setSelected] = useState(0)
  const [isThinking, setIsThinking] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)
  const sendMessage = useChatStore(s => s.sendMessage)

  useEffect(() => {
    inputRef.current?.focus()
  }, [])

  // Keyboard navigation
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
      if (e.key === 'ArrowDown') setSelected(s => Math.min(s + 1, suggestions.length))
      if (e.key === 'ArrowUp') setSelected(s => Math.max(s - 1, 0))
      if (e.key === 'Tab') {
        e.preventDefault()
        const modes: Mode[] = ['ask', 'agent', 'lisp', 'audit']
        setMode(m => modes[(modes.indexOf(m) + 1) % modes.length])
      }
      if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); executeSelected() }
    }
    document.addEventListener('keydown', handler)
    return () => document.removeEventListener('keydown', handler)
  }, [suggestions, selected, query])

  // AI suggestions when query changes (debounced)
  useEffect(() => {
    if (!query.trim()) { setSuggestions([]); return }
    const timer = setTimeout(() => {
      fetchSuggestions(query, mode)
    }, 350)
    return () => clearTimeout(timer)
  }, [query, mode])

  async function fetchSuggestions(q: string, m: Mode) {
    setIsThinking(true)
    // In production, send to Claude for structured suggestions
    // Here we generate plausible mock suggestions immediately
    setSuggestions(generateSuggestions(q, m))
    setIsThinking(false)
  }

  function executeSelected() {
    if (!query.trim()) return
    if (selected === 0) {
      // Top recommendation
      sendMessage(query, true)
    } else {
      sendMessage(suggestions[selected - 1]?.title ?? query, true)
    }
    onClose()
  }

  function executeSuggestion(s: Suggestion) {
    if (mode === 'lisp' && s.lispCode) {
      ipc.send({ type: IpcMessageType.ExecuteLisp, payload: s.lispCode })
    } else {
      sendMessage(s.title, true)
    }
    onClose()
  }

  const MODES: { key: Mode; label: string }[] = [
    { key: 'ask', label: 'Спросить' },
    { key: 'agent', label: 'Агент' },
    { key: 'lisp', label: 'LISP' },
    { key: 'audit', label: 'Аудит' },
  ]

  return (
    <div
      onClick={onClose}
      onWheel={e => e.preventDefault()}
      style={{ position: 'fixed', inset: 0, zIndex: 200, background: 'rgba(10,12,16,0.7)', backdropFilter: 'blur(6px)', fontFamily: C.sans }}
    >
      <div
        onClick={e => e.stopPropagation()}
        style={{
          position: 'absolute', left: '50%', top: 40, transform: 'translateX(-50%)',
          width: 620, background: C.panel, borderRadius: 14, border: `1px solid ${C.border}`,
          boxShadow: '0 32px 96px rgba(0,0,0,0.7), 0 0 0 1px rgba(255,255,255,0.04)',
          overflow: 'hidden',
        }}
      >
        {/* Input */}
        <div style={{
          padding: '14px 18px', display: 'flex', alignItems: 'center', gap: 12,
          borderBottom: `1px solid ${C.borderSoft}`,
        }}>
          <div style={{ color: C.accent }}><ClaudeSpark size={20} color="currentColor" /></div>
          <input
            ref={inputRef}
            value={query}
            onChange={e => setQuery(e.target.value)}
            placeholder="Введите команду или вопрос…"
            style={{
              background: 'transparent', border: 'none', outline: 'none',
              color: C.fg, fontSize: 16, fontFamily: C.sans, flex: 1, padding: 0,
            }}
          />
          {isThinking && <div style={{ width: 8, height: 8, borderRadius: 4, background: C.accent, opacity: 0.8 }} />}
          <span style={{ fontSize: 10, fontFamily: C.mono, color: C.fgFaint, background: C.panelAlt, padding: '2px 6px', borderRadius: 4 }}>⌘K</span>
        </div>

        {/* Mode chips */}
        <div style={{ padding: '8px 14px 6px', display: 'flex', gap: 4, borderBottom: `1px solid ${C.borderSoft}` }}>
          {MODES.map(m => (
            <button
              key={m.key}
              onClick={() => setMode(m.key)}
              style={{
                background: mode === m.key ? C.accentSoft : 'transparent',
                color: mode === m.key ? C.accent : C.fgDim,
                border: mode === m.key ? `1px solid ${C.accentBorder}` : `1px solid ${C.border}`,
                borderRadius: 6, padding: '4px 10px', fontFamily: C.sans, fontSize: 11.5, cursor: 'pointer',
              }}
            >
              {m.label}
            </button>
          ))}
          <div style={{ flex: 1 }} />
          <span style={{ fontSize: 11, color: C.fgFaint, alignSelf: 'center' }}>↹ переключение</span>
        </div>

        {/* Suggestions */}
        {query.trim() && (
          <div style={{ padding: '6px 0', maxHeight: 380, overflowY: 'auto' }}>
            {suggestions.length > 0 && (
              <>
                <div style={{ padding: '8px 18px 4px', fontSize: 10.5, color: C.fgFaint, letterSpacing: 0.4 }}>
                  РЕКОМЕНДУЕМОЕ ДЕЙСТВИЕ
                </div>
                <TopSuggestion
                  suggestion={suggestions[0]}
                  isSelected={selected === 0}
                  onClick={() => { setSelected(0); executeSuggestion(suggestions[0]) }}
                />
                {suggestions.length > 1 && (
                  <>
                    <div style={{ padding: '8px 18px 4px', fontSize: 10.5, color: C.fgFaint, letterSpacing: 0.4 }}>
                      ДРУГИЕ ВАРИАНТЫ
                    </div>
                    {suggestions.slice(1).map((s, i) => (
                      <AltSuggestion
                        key={s.id}
                        suggestion={s}
                        isSelected={selected === i + 1}
                        onClick={() => { setSelected(i + 1); executeSuggestion(s) }}
                      />
                    ))}
                  </>
                )}
              </>
            )}
          </div>
        )}

        {/* Footer */}
        <div style={{
          padding: '10px 16px', borderTop: `1px solid ${C.borderSoft}`,
          display: 'flex', alignItems: 'center', gap: 16, fontSize: 11, color: C.fgFaint,
        }}>
          <span><Kbd>↑↓</Kbd> навигация</span>
          <span><Kbd>↵</Kbd> запуск</span>
          <span><Kbd>⇧↵</Kbd> предпросмотр</span>
          <span><Kbd>Esc</Kbd> закрыть</span>
          <div style={{ flex: 1 }} />
          <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <div style={{ width: 6, height: 6, borderRadius: 3, background: C.success }} />
            claude‑sonnet‑4
          </span>
        </div>
      </div>
    </div>
  )
}

function TopSuggestion({ suggestion, isSelected, onClick }: { suggestion: Suggestion; isSelected: boolean; onClick: () => void }) {
  return (
    <div
      onClick={onClick}
      style={{
        padding: '10px 18px', background: isSelected ? C.panelAlt : 'transparent',
        borderLeft: `2px solid ${C.accent}`, display: 'flex', alignItems: 'flex-start', gap: 12, cursor: 'pointer',
      }}
    >
      <div style={{
        width: 28, height: 28, borderRadius: 6,
        background: `linear-gradient(135deg, ${C.accent}, #b54e36)`,
        flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center',
      }}>
        <ClaudeSpark size={14} color="#fff" />
      </div>
      <div style={{ flex: 1 }}>
        <div style={{ fontSize: 13, color: C.fg, marginBottom: 4 }}>{suggestion.title}</div>
        <div style={{ fontSize: 11.5, color: C.fgDim, lineHeight: 1.5 }}>{suggestion.description}</div>
        {suggestion.meta.length > 0 && (
          <div style={{ display: 'flex', gap: 4, marginTop: 8 }}>
            {suggestion.meta.map((m, i) => (
              <span key={i} style={{ fontSize: 10.5, color: C.fgDim, background: C.panel, border: `1px solid ${C.border}`, padding: '1px 6px', borderRadius: 3, fontFamily: C.mono }}>{m}</span>
            ))}
          </div>
        )}
      </div>
      <span style={{ fontSize: 10, fontFamily: C.mono, color: C.fgFaint, padding: '4px 6px', background: C.panel, borderRadius: 4, flexShrink: 0 }}>↵</span>
    </div>
  )
}

function AltSuggestion({ suggestion, isSelected, onClick }: { suggestion: Suggestion; isSelected: boolean; onClick: () => void }) {
  return (
    <div
      onClick={onClick}
      style={{
        padding: '8px 18px', display: 'flex', alignItems: 'center', gap: 12, cursor: 'pointer',
        background: isSelected ? C.panelAlt : 'transparent',
      }}
    >
      <div style={{ width: 6, height: 6, borderRadius: 3, background: C.fgFaint, flexShrink: 0 }} />
      <div style={{ flex: 1 }}>
        <div style={{ fontSize: 12.5, color: C.fg }}>{suggestion.title}</div>
        <div style={{ fontSize: 11, color: C.fgFaint }}>{suggestion.description}</div>
      </div>
    </div>
  )
}

function Kbd({ children }: { children: React.ReactNode }) {
  return (
    <span style={{ fontFamily: C.mono, fontSize: 10, color: C.fg, background: C.panelAlt, padding: '1px 5px', borderRadius: 3, marginRight: 4 }}>
      {children}
    </span>
  )
}

function generateSuggestions(query: string, _mode: Mode): Suggestion[] {
  return [
    {
      id: '1',
      title: query,
      description: 'Выполнить запрос в контексте текущего чертежа',
      meta: ['выделение', 'слои'],
    },
    {
      id: '2',
      title: `${query} — только выделение`,
      description: 'Применить только к выделенным объектам',
      meta: ['быстро'],
    },
    {
      id: '3',
      title: `Создать LISP для: ${query}`,
      description: 'Сгенерировать AutoLISP скрипт для автоматизации',
      meta: ['LISP', 'авто'],
    },
  ]
}
