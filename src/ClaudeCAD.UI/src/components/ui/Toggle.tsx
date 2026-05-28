import { C } from '@/design-tokens'

interface Props { on: boolean; onChange?: (v: boolean) => void }

export function Toggle({ on, onChange }: Props) {
  return (
    <div
      role="switch" aria-checked={on}
      tabIndex={0}
      onClick={() => onChange?.(!on)}
      onKeyDown={e => { if (e.key === ' ' || e.key === 'Enter') onChange?.(!on) }}
      style={{
        width: 36, height: 20, borderRadius: 10,
        background: on ? C.accent : C.panelAlt,
        border: `1px solid ${on ? C.accent : C.border}`,
        position: 'relative', cursor: 'pointer', flexShrink: 0,
        transition: 'background 0.15s, border-color 0.15s',
        outline: 'none',
      }}
    >
      <div style={{
        position: 'absolute', top: 1, left: on ? 17 : 1,
        width: 16, height: 16, borderRadius: 8,
        background: '#fff',
        transition: 'left 0.15s',
        boxShadow: '0 1px 3px rgba(0,0,0,0.2)',
      }} />
    </div>
  )
}
