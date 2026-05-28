import { useState } from 'react'
import { C } from '@/design-tokens'
import { Icon } from './ui/Icon'
import type { DiffPayload } from '@/store/chat'

interface Props {
  diff: DiffPayload
  msgId: string
  onAccept: () => void
  onReject: () => void
}

export function DiffCard({ diff, onAccept, onReject }: Props) {
  const isLisp = !!diff.lispCode
  // По умолчанию свёрнут — пользователь раскрывает при необходимости
  const [expanded, setExpanded] = useState(false)
  const lineCount = isLisp ? (diff.lispCode!.split('\n').length) : diff.additions.length

  return (
    <div style={{
      background: C.bg, border: `1px solid ${C.border}`,
      borderRadius: 8, overflow: 'hidden', marginTop: 10,
    }}>
      {/* Заголовок — кликабельный, раскрывает/сворачивает */}
      <button
        onClick={() => setExpanded(v => !v)}
        style={{
          width: '100%', padding: '7px 10px',
          display: 'flex', alignItems: 'center', gap: 8,
          background: C.panel, border: 'none',
          borderBottom: expanded ? `1px solid ${C.borderSoft}` : 'none',
          cursor: 'pointer', textAlign: 'left',
          transition: 'background 0.12s',
        }}
      >
        {isLisp
          ? <LispIcon />
          : <Icon d="M3 5l3 3-3 3 M9 5l3 3-3 3" size={11} sw={1.4} color={C.fgDim} />
        }
        <span style={{ fontFamily: C.mono, fontSize: 11, color: C.fg }}>
          {isLisp ? 'AutoLISP скрипт' : 'drawing.dwg'}
        </span>
        {isLisp
          ? (
            <span style={{
              fontSize: 10, color: C.accent, fontFamily: C.sans, fontWeight: 500,
              background: 'rgba(183,110,84,0.12)', padding: '1px 6px', borderRadius: 3,
            }}>
              {lineCount} строк
            </span>
          ) : (
            <>
              <span style={{
                color: C.success, fontSize: 10.5,
                background: 'rgba(127,191,143,0.08)', padding: '1px 5px', borderRadius: 3,
              }}>+{diff.additions.length}</span>
              {diff.deletions.length > 0 && (
                <span style={{
                  color: '#e06060', fontSize: 10.5,
                  background: 'rgba(217,90,80,0.08)', padding: '1px 5px', borderRadius: 3,
                }}>-{diff.deletions.length}</span>
              )}
            </>
          )
        }
        <div style={{ flex: 1 }} />
        <span style={{
          fontSize: 9, color: C.fgFaint, transition: 'transform 0.15s',
          transform: expanded ? 'rotate(180deg)' : 'none', display: 'inline-block',
        }}>▼</span>
      </button>

      {/* Тело — только при раскрытом */}
      {expanded && (isLisp
        ? <LispPreview code={diff.lispCode!} />
        : <DiffLines additions={diff.additions} deletions={diff.deletions} />
      )}

      {/* Кнопки — всегда видны */}
      <div style={{
        padding: '8px 10px', display: 'flex', gap: 6,
        borderTop: `1px solid ${C.borderSoft}`, background: C.panelAlt,
      }}>
        <button onClick={onAccept} style={primaryBtn}>
          {isLisp ? '▶ Выполнить в чертеже' : 'Принять все'}
        </button>
        <button onClick={onReject} style={ghostBtn}>Отклонить</button>
      </div>
    </div>
  )
}

// ─── LISP превью ─────────────────────────────────────────────────────────────

function LispPreview({ code }: { code: string }) {
  const lines = code.split('\n')
  return (
    <div style={{
      fontFamily: C.mono, fontSize: 11.5, lineHeight: 1.7,
      maxHeight: 200, overflowY: 'auto',
      padding: '8px 0', background: 'rgba(0,0,0,0.18)',
    }}>
      {lines.map((line, i) => {
        const trimmed = line.trimStart()
        const indent = line.length - trimmed.length
        return (
          <div key={i} style={{ padding: `0 12px`, display: 'flex', gap: 10 }}>
            <span style={{ color: C.fgFaint, userSelect: 'none', minWidth: 20, textAlign: 'right', fontSize: 10 }}>
              {i + 1}
            </span>
            <span style={{ whiteSpace: 'pre', color: colorLispLine(trimmed), paddingLeft: indent * 1 }}>
              {line}
            </span>
          </div>
        )
      })}
    </div>
  )
}

function colorLispLine(line: string): string {
  if (line.startsWith(';')) return C.fgFaint         // комментарий
  if (line.startsWith('(command')) return '#8ecde6'  // AutoCAD команда
  if (line.startsWith('(vl-')) return '#b5cea8'      // vl-* функции
  if (line.startsWith('(setq') || line.startsWith('(let')) return '#ce9178' // присвоение
  if (line.startsWith('(defun')) return C.accent     // определение функции
  return C.fg
}

// ─── Обычный diff ─────────────────────────────────────────────────────────────

function DiffLines({ additions, deletions }: { additions: string[]; deletions: string[] }) {
  return (
    <div style={{ fontFamily: C.mono, fontSize: 11, lineHeight: 1.7, maxHeight: 160, overflowY: 'auto' }}>
      {additions.map((line, i) => (
        <div key={`a${i}`} style={{ display: 'flex', background: C.diffAdd, padding: '0 10px' }}>
          <span style={{ width: 14, color: C.diffAddText }}>+</span>
          <span style={{ color: C.diffAddText, whiteSpace: 'pre', overflow: 'hidden', textOverflow: 'ellipsis' }}>{line}</span>
        </div>
      ))}
      {deletions.map((line, i) => (
        <div key={`d${i}`} style={{ display: 'flex', background: C.diffDel, padding: '0 10px' }}>
          <span style={{ width: 14, color: C.diffDelText }}>-</span>
          <span style={{ color: C.diffDelText, whiteSpace: 'pre' }}>{line}</span>
        </div>
      ))}
    </div>
  )
}

// ─── Иконка LISP (скобки) ─────────────────────────────────────────────────────

function LispIcon() {
  return (
    <svg width={13} height={13} viewBox="0 0 13 13" fill="none" style={{ flexShrink: 0 }}>
      <path d="M4 2 C1 4 1 9 4 11" stroke={C.accent} strokeWidth={1.4} strokeLinecap="round" fill="none" />
      <path d="M9 2 C12 4 12 9 9 11" stroke={C.accent} strokeWidth={1.4} strokeLinecap="round" fill="none" />
    </svg>
  )
}

// ─── Стили кнопок ─────────────────────────────────────────────────────────────

const primaryBtn: React.CSSProperties = {
  background: C.accent, color: '#fff', border: 'none', borderRadius: 6,
  padding: '6px 12px', fontFamily: C.sans, fontSize: 12, fontWeight: 500,
  cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 5,
}
const ghostBtn: React.CSSProperties = {
  background: 'transparent', color: C.fgDim, border: `1px solid ${C.border}`,
  borderRadius: 6, padding: '6px 12px', fontFamily: C.sans, fontSize: 12, cursor: 'pointer',
}
