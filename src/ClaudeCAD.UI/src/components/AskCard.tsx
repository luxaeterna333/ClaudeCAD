import { useState } from 'react'
import { C } from '@/design-tokens'
import { Select } from '@/components/ui/Select'
import { useChatStore } from '@/store/chat'

export interface AskPayload {
  question: string
  options: string[]
}

/**
 * Парсит блок ```ask из текста ответа Claude.
 *   ```ask
 *   question: ...
 *   options:
 *     - вариант 1
 *     - вариант 2
 *   ```
 * Возвращает null если блока нет или формат сломан.
 */
export function extractAsk(text: string): AskPayload | null {
  const m = text.match(/```ask\s*\n([\s\S]*?)```/i)
  if (!m) return null
  const body = m[1]
  const qMatch = body.match(/question:\s*(.+)/i)
  if (!qMatch) return null
  const question = qMatch[1].trim()

  // options: либо после "options:" блоком "- вариант", либо отсутствуют
  const optsBlock = body.match(/options:\s*\n([\s\S]*)/i)
  const options: string[] = []
  if (optsBlock) {
    for (const line of optsBlock[1].split('\n')) {
      const o = line.match(/^\s*[-*]\s+(.+)$/)
      if (o) options.push(o[1].trim())
    }
  }
  return { question, options }
}

interface Props {
  ask: AskPayload
}

export function AskCard({ ask }: Props) {
  const [selected, setSelected] = useState<string>(ask.options[0] ?? '')
  const [customText, setCustomText] = useState('')
  const [sent, setSent] = useState(false)
  const sendMessage = useChatStore(s => s.sendMessage)

  const isCustom = /другой|other|свой|вручную/i.test(selected)
  const finalValue = isCustom ? customText.trim() : selected
  const canSend = finalValue.length > 0 && !sent

  const handleSend = () => {
    if (!canSend) return
    sendMessage(finalValue, true, [])
    setSent(true)
  }

  return (
    <div style={{
      background: C.panel,
      border: `1px solid ${C.accentBorder}`,
      borderRadius: 8, padding: '12px 14px', marginTop: 8,
      display: 'flex', flexDirection: 'column', gap: 10,
      transition: 'opacity 0.2s',
      opacity: sent ? 0.55 : 1,
    }}>
      <div style={{
        fontSize: 12, color: C.fgDim, fontFamily: C.mono,
        textTransform: 'uppercase', letterSpacing: 0.5,
      }}>
        Уточнение
      </div>
      <div style={{ fontSize: 13.5, color: C.fg, lineHeight: 1.5 }}>
        {ask.question}
      </div>

      {ask.options.length > 0 && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <Select value={selected} options={ask.options} onChange={setSelected} />
        </div>
      )}

      {isCustom && (
        <input
          type="text"
          value={customText}
          onChange={e => setCustomText(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter') handleSend() }}
          placeholder="Введи свой ответ…"
          autoFocus
          disabled={sent}
          style={{
            background: C.panelAlt, border: `1px solid ${C.border}`,
            borderRadius: 5, padding: '6px 10px', fontSize: 13,
            color: C.fg, fontFamily: C.sans, outline: 'none', width: '100%',
          }}
        />
      )}

      <button
        onClick={handleSend}
        disabled={!canSend}
        style={{
          background: canSend ? C.accent : C.panelAlt,
          color: canSend ? '#fff' : C.fgFaint,
          border: 'none', borderRadius: 6,
          padding: '6px 14px', fontSize: 12, fontWeight: 500,
          cursor: canSend ? 'pointer' : 'default',
          alignSelf: 'flex-start',
          transition: 'background 0.15s, transform 0.12s',
        }}
        onMouseEnter={e => { if (canSend) e.currentTarget.style.transform = 'translateY(-1px)' }}
        onMouseLeave={e => { e.currentTarget.style.transform = 'translateY(0)' }}
      >
        {sent ? '✓ Отправлено' : 'Ответить'}
      </button>
    </div>
  )
}
