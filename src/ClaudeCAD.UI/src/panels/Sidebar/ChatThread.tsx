import { useRef, useEffect, useState, useCallback, memo } from 'react'
import { C } from '@/design-tokens'
import { ClaudeSpark } from '@/components/ClaudeSpark'
import { DiffCard } from '@/components/DiffCard'
import { AskCard, extractAsk } from '@/components/AskCard'
import { useChatStore, type Message, type ChatError } from '@/store/chat'

/**
 * Счётчик прошедшего времени с начала генерации.
 * Тикает раз в секунду пока компонент смонтирован. Помогает пользователю
 * понять что Opus 4.7 ДУМАЕТ (а не повис) на длинных запросах с фото.
 * После 60с — окрашивается в warn-цвет с подсказкой что это нормально.
 */
function ElapsedCounter({ startedAt, compact }: { startedAt: number; compact?: boolean }) {
  const [now, setNow] = useState(Date.now())
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(id)
  }, [])
  const sec = Math.max(0, Math.floor((now - startedAt) / 1000))
  const minutes = Math.floor(sec / 60)
  const remSec = sec % 60
  const text = minutes > 0 ? `${minutes}м ${remSec}с` : `${sec}с`
  const isLong = sec > 60
  const isVeryLong = sec > 180

  if (compact) {
    return (
      <span style={{ color: isLong ? C.warn : C.fgFaint, transition: 'color 0.5s' }}>
        {text}{isVeryLong ? ' — Opus думает очень глубоко, подожди' : ''}
      </span>
    )
  }
  return (
    <span style={{
      fontSize: 11, color: isLong ? C.warn : C.fgFaint, fontFamily: 'monospace',
      transition: 'color 0.5s',
    }}>
      {text}
      {isLong && !isVeryLong && <span style={{ marginLeft: 6, fontFamily: C.sans }}>· длинное размышление, это норма</span>}
      {isVeryLong && <span style={{ marginLeft: 6, fontFamily: C.sans }}>· максимальная детализация требует времени</span>}
    </span>
  )
}

/**
 * Индикатор ожидания первого токена. Логика:
 *   • До 3 секунд И pluginConnected=false → «Подключение к Claude…»
 *   • Иначе → анимированные точки + счётчик времени
 *
 * Это убирает баг «бесконечное Подключение к Claude…» когда IPC-сигналы
 * от backend задерживаются (proxy не пересылает thinking-пинги). Через 3
 * секунды флипаем в режим «думает Nс» — пользователь видит что время идёт.
 */
function WaitingIndicator({ pluginConnected, startedAt }: { pluginConnected: boolean; startedAt: number }) {
  const [showElapsed, setShowElapsed] = useState(pluginConnected)
  useEffect(() => {
    if (showElapsed) return
    if (pluginConnected) { setShowElapsed(true); return }
    // Если plugin не подключился за 3 секунды — всё равно переключаемся на счётчик
    const t = window.setTimeout(() => setShowElapsed(true), 3000)
    return () => window.clearTimeout(t)
  }, [pluginConnected, showElapsed])

  return (
    <div style={{ fontSize: 13, color: C.fgDim, display: 'flex', alignItems: 'center', gap: 8, minHeight: 20 }}>
      {showElapsed
        ? <><ThinkingDots /><ElapsedCounter startedAt={startedAt} /></>
        : <><span style={{ fontStyle: 'italic' }}>Подключение к Claude…</span><StreamingCursor /></>
      }
    </div>
  )
}

// Анимация трёх точек — показывается вместо «Подключение к Claude…» когда уже подключен
function ThinkingDots() {
  return (
    <span style={{ display: 'inline-flex', gap: 3, alignItems: 'center', height: '1em', verticalAlign: 'middle' }}>
      {[0, 1, 2].map(i => (
        <span key={i} style={{
          display: 'inline-block', width: 4, height: 4, borderRadius: '50%',
          background: C.fgDim,
          animation: `dotPulse 1.2s ease-in-out ${i * 0.2}s infinite`,
        }} />
      ))}
    </span>
  )
}

interface Props { threadId: string }

export function ChatThread({ threadId }: Props) {
  const messages = useChatStore(s => s.messages[threadId] ?? [])
  const acceptDiff = useChatStore(s => s.acceptDiff)
  const rejectDiff = useChatStore(s => s.rejectDiff)
  const pluginConnected = useChatStore(s => s.pluginConnected)
  const isStreaming = useChatStore(s => s.isStreaming)
  const bottomRef = useRef<HTMLDivElement>(null)
  const containerRef = useRef<HTMLDivElement>(null)
  const userScrolledUpRef = useRef(false)

  // Стабильные callback'и — не пересоздаются при каждом ре-рендере →
  // memo(ChatMessage) корректно работает, не теряя пропсов.
  const handleAccept = useCallback((id: string) => acceptDiff(id), [acceptDiff])
  const handleReject = useCallback((id: string) => rejectDiff(id), [rejectDiff])

  // Если пользователь проскроллил вверх — не дёргаем его обратно вниз во время стрима.
  const onScroll = () => {
    const c = containerRef.current
    if (!c) return
    const distanceFromBottom = c.scrollHeight - c.scrollTop - c.clientHeight
    userScrolledUpRef.current = distanceFromBottom > 80
  }

  // Автоскролл вниз — только когда добавилось НОВОЕ сообщение, а не на каждый чанк.
  // Это и есть главное зависание: 60 раз в секунду smooth-scroll давал лаг.
  useEffect(() => {
    if (userScrolledUpRef.current && isStreaming) return
    // 'auto' (instant) — без анимации, мгновенно. 'smooth' тормозил.
    bottomRef.current?.scrollIntoView({ behavior: 'auto' })
  }, [messages.length, isStreaming])

  return (
    <div
      ref={containerRef}
      onScroll={onScroll}
      style={{ flex: 1, overflowY: 'auto', padding: '14px 14px 4px', display: 'flex', flexDirection: 'column', gap: 14, minHeight: 0 }}
    >
      {messages.map(msg => (
        <ChatMessage
          key={msg.id}
          msg={msg}
          pluginConnected={pluginConnected}
          onAccept={handleAccept}
          onReject={handleReject}
        />
      ))}
      {messages.length === 0 && <EmptyState />}
      <div ref={bottomRef} />
    </div>
  )
}

const ChatMessage = memo(function ChatMessage({
  msg, pluginConnected, onAccept, onReject,
}: {
  msg: Message
  pluginConnected: boolean
  onAccept: (id: string) => void
  onReject: (id: string) => void
}) {
  const isUser = msg.role === 'user'
  const waitingForFirstToken = !msg.content && msg.isStreaming && !msg.thinking

  return (
    <div style={{ display: 'flex', gap: 10 }}>
      <Avatar isUser={isUser} />
      <div style={{ flex: 1, paddingTop: 2, minWidth: 0 }}>
        {msg.images && msg.images.some(i => !!i.preview) && (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 6 }}>
            {/* В multi-view группе preview есть только у overview-вида (первый из 19).
                Остальные tiles идут только в API, в UI скрыты. */}
            {msg.images.filter(img => !!img.preview).map((img, i) => (
              <img
                key={i}
                src={img.preview}
                alt=""
                style={{
                  maxWidth: 200, maxHeight: 200,
                  borderRadius: 6, border: `1px solid ${C.border}`,
                  display: 'block',
                  cursor: 'pointer',
                  transition: 'transform 0.2s cubic-bezier(0.4, 0, 0.2, 1)',
                }}
                onMouseEnter={e => { (e.currentTarget as HTMLImageElement).style.transform = 'scale(1.03)' }}
                onMouseLeave={e => { (e.currentTarget as HTMLImageElement).style.transform = 'scale(1)' }}
                onClick={() => {
                  // Открываем в новом окне для полноразмерного просмотра
                  const win = window.open()
                  if (win) win.document.write(`<img src="${img.preview}" style="max-width:100%;max-height:100vh;display:block;margin:0 auto;background:#000" />`)
                }}
                title="Кликни для полного размера"
              />
            ))}
          </div>
        )}
        {msg.thinking && (
          <ThinkingBlock text={msg.thinking} isStreaming={msg.isStreaming && !msg.content} />
        )}
        {msg.content && (
          <div style={{ fontSize: 13, lineHeight: 1.55, color: C.fg, whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>
            <MarkdownContent content={msg.content} isStreaming={msg.isStreaming} />
            {msg.isStreaming && <StreamingCursor />}
          </div>
        )}
        {waitingForFirstToken && (
          <WaitingIndicator
            pluginConnected={pluginConnected}
            startedAt={msg.createdAt}
          />
        )}
        {/* Elapsed-таймер показываем и пока генерируется content: даёт визуальное
            подтверждение что не зависло. Прячется когда стрим завершён. */}
        {msg.isStreaming && (msg.content || msg.thinking) && !waitingForFirstToken && (
          <div style={{ fontSize: 10.5, color: C.fgFaint, marginTop: 2, fontFamily: C.mono }}>
            <ElapsedCounter startedAt={msg.createdAt} compact />
          </div>
        )}
        {msg.error && <ErrorCard err={msg.error} />}
        {/* Уточняющий вопрос Claude'а с выпадающим списком вариантов */}
        {!msg.isStreaming && msg.content && (() => {
          const ask = extractAsk(msg.content)
          return ask ? <AskCard ask={ask} /> : null
        })()}
        {msg.diff && !msg.isStreaming && (
          <DiffCard diff={msg.diff} msgId={msg.id} onAccept={() => onAccept(msg.id)} onReject={() => onReject(msg.id)} />
        )}
      </div>
    </div>
  )
})

function ThinkingBlock({ text, isStreaming }: { text: string; isStreaming?: boolean }) {
  const [open, setOpen] = useState(false)

  return (
    <div style={{ marginBottom: 8 }}>
      <button
        onClick={() => setOpen(v => !v)}
        style={{
          display: 'flex', alignItems: 'center', gap: 6,
          background: 'transparent', border: 'none', cursor: 'pointer',
          padding: '3px 0', color: C.fgDim, fontSize: 11.5, fontFamily: C.sans,
        }}
      >
        <ThinkingIcon spinning={isStreaming} />
        <span style={{ fontStyle: 'italic' }}>
          {isStreaming ? 'Думает…' : 'Показать размышления'}
        </span>
        <span style={{ transition: 'transform 0.15s', display: 'inline-block', transform: open ? 'rotate(180deg)' : 'none', fontSize: 9 }}>▼</span>
      </button>
      {open && (
        <div style={{
          marginTop: 4, padding: '8px 10px',
          background: C.panelAlt, border: `1px solid ${C.borderSoft}`,
          borderRadius: 6, fontSize: 11.5, color: C.fgDim,
          lineHeight: 1.6, whiteSpace: 'pre-wrap', wordBreak: 'break-word',
          fontFamily: C.mono, maxHeight: 200, overflowY: 'auto',
        }}>
          {text}
          {isStreaming && <StreamingCursor />}
        </div>
      )}
    </div>
  )
}

function ThinkingIcon({ spinning }: { spinning?: boolean }) {
  return (
    <svg width={13} height={13} viewBox="0 0 13 13" fill="none" style={{ flexShrink: 0 }}>
      <circle cx={6.5} cy={6.5} r={5.5} stroke="currentColor" strokeWidth={1.2}
        strokeDasharray={spinning ? '8 4' : undefined}
        style={spinning ? { animation: 'spin 1s linear infinite', transformOrigin: '6.5px 6.5px' } : undefined}
      />
      <circle cx={6.5} cy={6.5} r={1.5} fill="currentColor" />
    </svg>
  )
}

function StreamingCursor() {
  return (
    <span style={{
      display: 'inline-block', width: 2, height: '1em', verticalAlign: 'text-bottom',
      background: C.accent, marginLeft: 1, borderRadius: 1,
      animation: 'blink 0.9s step-end infinite',
    }} />
  )
}

function Avatar({ isUser }: { isUser: boolean }) {
  if (isUser) {
    return (
      <div style={{
        width: 22, height: 22, borderRadius: 11, background: C.panelAlt,
        border: `1px solid ${C.border}`, flexShrink: 0,
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        fontSize: 10, color: C.fgDim, fontWeight: 600,
      }}>
        U
      </div>
    )
  }
  return (
    <div style={{
      width: 22, height: 22, borderRadius: 11, flexShrink: 0,
      background: '#D47456',  // solid цвет фона референса Claude-иконки
      display: 'flex', alignItems: 'center', justifyContent: 'center',
    }}>
      <ClaudeSpark size={11} color="#fff" />
    </div>
  )
}

function MarkdownContent({ content, isStreaming }: { content: string; isStreaming?: boolean }) {
  // Скрываем lisp-блок (он в DiffCard) и ask-блок (он в AskCard).
  let cleaned = content
  let hadLisp = false

  // 1) ask-блок — всегда вырезаем из видимого текста, рендерится отдельной картой
  cleaned = cleaned.replace(/```ask[\s\S]*?```/gi, '').trim()
  // 2) ui-блок — вырезаем (выполняется автоматически, замена на бейдж в UI)
  cleaned = cleaned.replace(/```ui[\s\S]*?```/gi, '__UI_PLACEHOLDER__').trim()
  // Незакрытые блоки во время стрима — режем от открывающих
  if (isStreaming) {
    const askOpen = cleaned.search(/```ask/i)
    if (askOpen >= 0) cleaned = cleaned.substring(0, askOpen).trimEnd()
    const uiOpen = cleaned.search(/```ui/i)
    if (uiOpen >= 0) cleaned = cleaned.substring(0, uiOpen).trimEnd()
  }

  // 2) lisp-блок — поведение зависит от того идёт ли ещё стрим
  if (isStreaming) {
    const openIdx = cleaned.search(/```(?:lisp|autolisp|lsp)/i)
    if (openIdx >= 0) {
      hadLisp = true
      const tail = cleaned.substring(openIdx)
      const closed = /```(?:lisp|autolisp|lsp)[\s\S]*?```/i.test(tail)
      cleaned = closed
        ? cleaned.replace(/```(?:lisp|autolisp|lsp)[\s\S]*?```/gi, '').trim()
        : cleaned.substring(0, openIdx).trimEnd()
    }
  } else {
    hadLisp = /```(?:lisp|autolisp|lsp)[\s\S]*?```/i.test(cleaned)
    cleaned = cleaned.replace(/```(?:lisp|autolisp|lsp)[\s\S]*?```/gi, '').trim()
  }

  if (hadLisp && !isStreaming) {
    // Плейсхолдер показываем только когда блок уже готов (стрим закончился)
    cleaned += (cleaned ? '\n\n' : '') + '__LISP_PLACEHOLDER__'
  }

  const parts = cleaned.split(/(`[^`]+`|\*\*[^*]+\*\*|__LISP_PLACEHOLDER__|__UI_PLACEHOLDER__)/)
  return (
    <>
      {parts.map((part, i) => {
        if (part === '__LISP_PLACEHOLDER__') {
          return (
            <span key={i} style={{
              display: 'inline-flex', alignItems: 'center', gap: 5,
              fontSize: 11, color: C.fgFaint, fontStyle: 'italic',
              marginTop: 2,
            }}>
              ↓ AutoLISP скрипт ниже
            </span>
          )
        }
        if (part === '__UI_PLACEHOLDER__') {
          // UI-действие выполнено автоматически — показываем зелёный бейдж
          return (
            <span key={i} style={{
              display: 'inline-flex', alignItems: 'center', gap: 5,
              fontSize: 11, color: C.success,
              background: 'rgba(127, 191, 143, 0.12)',
              border: `1px solid rgba(127, 191, 143, 0.3)`,
              padding: '2px 7px', borderRadius: 4,
              fontFamily: C.mono, fontWeight: 500,
              margin: '2px 0',
            }}>
              ⚙ UI-действие выполнено
            </span>
          )
        }
        if (part.startsWith('`') && part.endsWith('`')) {
          return (
            <code key={i} style={{
              background: C.panelAlt, padding: '1px 5px', borderRadius: 3,
              fontFamily: C.mono, fontSize: 11.5, color: C.accent,
            }}>
              {part.slice(1, -1)}
            </code>
          )
        }
        if (part.startsWith('**') && part.endsWith('**')) {
          return <strong key={i}>{part.slice(2, -2)}</strong>
        }
        return <span key={i}>{part}</span>
      })}
    </>
  )
}

const ERROR_ICONS: Record<string, string> = {
  NoApiKey:           '🔑',
  InvalidApiBase:     '🌐',
  NetworkUnreachable: '📡',
  Timeout:            '⏱',
  StreamStalled:      '⏸',
  Unauthorized:       '🔒',
  Forbidden:          '🚫',
  NotFound:           '❓',
  RateLimit:          '🚦',
  BadRequest:         '⚠',
  ServerError:        '💥',
  Unknown:            '❌',
}

function ErrorCard({ err }: { err: ChatError }) {
  const icon = ERROR_ICONS[err.code] ?? '❌'
  return (
    <div style={{
      marginTop: 4,
      background: 'rgba(217,90,80,0.08)',
      border: '1px solid rgba(217,90,80,0.25)',
      borderRadius: 8, padding: '10px 12px',
      display: 'flex', gap: 10, alignItems: 'flex-start',
    }}>
      <div style={{ fontSize: 18, lineHeight: 1, flexShrink: 0, marginTop: 1 }}>{icon}</div>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontSize: 13, color: '#e58074', fontWeight: 500, marginBottom: 2 }}>
          {err.title}
          <span style={{ marginLeft: 6, fontSize: 10, color: C.fgFaint, fontFamily: C.mono, fontWeight: 400 }}>
            [{err.code}]
          </span>
        </div>
        {err.detail && (
          <div style={{
            fontSize: 11.5, color: C.fgDim, fontFamily: C.mono,
            marginTop: 4, padding: '6px 8px',
            background: 'rgba(0,0,0,0.2)', borderRadius: 4,
            whiteSpace: 'pre-wrap', wordBreak: 'break-word',
            maxHeight: 120, overflowY: 'auto',
          }}>
            {err.detail}
          </div>
        )}
        {err.hint && (
          <div style={{ fontSize: 12, color: C.fgDim, marginTop: 6, lineHeight: 1.45 }}>
            <span style={{ color: C.accent, fontWeight: 500 }}>💡 Что делать: </span>
            {err.hint}
          </div>
        )}
      </div>
    </div>
  )
}

function EmptyState() {
  return (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 12, opacity: 0.5, padding: '40px 0' }}>
      <ClaudeSpark size={32} color={C.accent} />
      <div style={{ fontSize: 13, color: C.fgDim, textAlign: 'center', lineHeight: 1.5 }}>
        Спросите что угодно о чертеже.<br />
        Используйте <code style={{ fontFamily: C.mono, fontSize: 12 }}>@selection</code> для работы с выделением.
      </div>
    </div>
  )
}
