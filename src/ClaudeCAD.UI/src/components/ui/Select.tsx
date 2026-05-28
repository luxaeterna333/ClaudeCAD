import { useState, useRef, useEffect } from 'react'
import { C } from '@/design-tokens'
import { Icon } from './Icon'

interface Props {
  value: string
  options: string[]
  onChange?: (v: string) => void
  /** Опциональные читаемые подписи для опций. Ключ = value, значение = подпись */
  labels?: Record<string, string>
}

/**
 * Кастомный dropdown — не использует нативный <select>, потому что в WebView2
 * внутри AutoCAD PaletteSet нативный popup может вылетать за границы палитры,
 * терять фокус при наведении на опции, и вообще странно себя ведёт.
 *
 * Открывается по клику, остаётся открытым пока курсор на триггере или меню.
 * Закрывается: клик снаружи, выбор опции, Escape.
 */
export function Select({ value, options, onChange, labels }: Props) {
  const [open, setOpen] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)

  // Клик снаружи или Escape — закрываем
  useEffect(() => {
    if (!open) return

    function onPointerDown(e: PointerEvent) {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false)
      }
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') setOpen(false)
    }

    document.addEventListener('pointerdown', onPointerDown, true)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown, true)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  const displayValue = labels?.[value] ?? value

  return (
    <div
      ref={rootRef}
      style={{ position: 'relative', display: 'inline-block' }}
    >
      {/* Триггер */}
      <button
        type="button"
        onClick={() => setOpen(v => !v)}
        style={{
          background: C.panel,
          border: `1px solid ${open ? C.accent : C.border}`,
          borderRadius: 5,
          padding: '4px 28px 4px 8px',
          fontSize: 12,
          color: C.fg,
          fontFamily: C.mono,
          cursor: 'pointer',
          outline: 'none',
          minWidth: 100,
          textAlign: 'left',
          position: 'relative',
          transition: 'border-color 0.12s',
        }}
      >
        {displayValue}
        <span style={{
          position: 'absolute', right: 8, top: '50%', transform: 'translateY(-50%)',
          color: C.fgDim, display: 'inline-flex',
          transition: 'transform 0.15s',
          ...(open ? { transform: 'translateY(-50%) rotate(180deg)' } : {}),
        }}>
          <Icon d="M3 6l3 3 3-3" size={9} sw={1.6} />
        </span>
      </button>

      {/* Меню — позиционируется абсолютно, поверх всего */}
      {open && (
        <div
          ref={menuRef}
          style={{
            position: 'absolute',
            top: 'calc(100% + 4px)',
            right: 0,
            minWidth: '100%',
            background: C.panel,
            border: `1px solid ${C.border}`,
            borderRadius: 6,
            boxShadow: '0 6px 20px rgba(0,0,0,0.4)',
            zIndex: 1000,
            overflow: 'hidden',
            maxHeight: 240,
            overflowY: 'auto',
          }}
        >
          {options.map(o => {
            const isActive = o === value
            const optLabel = labels?.[o] ?? o
            return (
              <div
                key={o}
                onClick={() => {
                  onChange?.(o)
                  setOpen(false)
                }}
                onMouseEnter={e => {
                  if (!isActive) {
                    (e.currentTarget as HTMLDivElement).style.background = C.panelAlt
                  }
                }}
                onMouseLeave={e => {
                  if (!isActive) {
                    (e.currentTarget as HTMLDivElement).style.background = 'transparent'
                  }
                }}
                style={{
                  padding: '6px 12px',
                  fontSize: 12,
                  fontFamily: C.mono,
                  color: isActive ? C.accent : C.fg,
                  background: isActive ? C.accentSoft : 'transparent',
                  cursor: 'pointer',
                  whiteSpace: 'nowrap',
                  userSelect: 'none',
                  transition: 'background 0.08s',
                  display: 'flex', alignItems: 'center', gap: 6,
                }}
              >
                {isActive && (
                  <Icon d="M2 6l3 3 5-6" size={10} sw={1.8} color={C.accent} />
                )}
                <span style={{ paddingLeft: isActive ? 0 : 16 }}>{optLabel}</span>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
