import { C } from '@/design-tokens'
import { ClaudeSpark } from '@/components/ClaudeSpark'
import { Toggle } from '@/components/ui/Toggle'
import { Select } from '@/components/ui/Select'

export type SettingsPage =
  'general' | 'model' | 'context' | 'drafting' |
  'shortcuts' | 'lisp' | 'privacy' | 'about'

const NAV: { key: SettingsPage; label: string }[] = [
  { key: 'general',   label: 'Основные' },
  { key: 'model',     label: 'Модель и API' },
  { key: 'context',   label: 'Контекст' },
  { key: 'drafting',  label: 'Правила черчения' },
  { key: 'shortcuts', label: 'Горячие клавиши' },
  { key: 'lisp',      label: 'Библиотека LISP' },
  { key: 'privacy',   label: 'Приватность' },
  { key: 'about',     label: 'О программе' },
]

interface Props {
  active: SettingsPage
  onNav: (p: SettingsPage) => void
  children: React.ReactNode
  onClose: () => void
}

export function SettingsShell({ active, onNav, children, onClose }: Props) {
  return (
    <div style={{ width: '100%', height: '100%', background: C.bg, color: C.fg, fontFamily: C.sans, display: 'flex' }}>
      {/* Sidenav */}
      <div style={{ width: 200, background: C.panel, borderRight: `1px solid ${C.border}`, padding: '14px 0', display: 'flex', flexDirection: 'column', flexShrink: 0 }}>
        <div style={{ padding: '0 16px 14px', display: 'flex', alignItems: 'center', gap: 10 }}>
          <div style={{ color: C.accent }}><ClaudeSpark size={18} color="currentColor" /></div>
          <span style={{ fontSize: 13, fontWeight: 600 }}>Настройки</span>
        </div>
        {NAV.map(n => (
          <div
            key={n.key}
            onClick={() => onNav(n.key)}
            style={{
              padding: '7px 16px', fontSize: 12.5, cursor: 'pointer',
              color: n.key === active ? C.fg : C.fgDim,
              background: n.key === active ? C.panelAlt : 'transparent',
              borderLeft: n.key === active ? `2px solid ${C.accent}` : '2px solid transparent',
            }}
          >{n.label}</div>
        ))}
        <div style={{ flex: 1 }} />
        <div style={{ padding: '12px 16px', fontSize: 10.5, color: C.fgFaint, fontFamily: C.mono }}>
          v0.2.1 · sonnet‑4
        </div>
      </div>

      {/* Content */}
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minHeight: 0 }}>
        {/* Close button */}
        <div style={{ display: 'flex', justifyContent: 'flex-end', padding: '8px 12px', borderBottom: `1px solid ${C.borderSoft}` }}>
          <button onClick={onClose} style={{ background: 'transparent', border: 'none', color: C.fgDim, cursor: 'pointer', fontSize: 18, lineHeight: 1 }}>×</button>
        </div>
        <div style={{ flex: 1, padding: '24px 32px', overflowY: 'auto' }}>
          {children}
        </div>
      </div>
    </div>
  )
}

// ─── Shared settings widgets ────────────────────────────────

export function SetHead({ title, sub }: { title: string; sub?: string }) {
  return (
    <>
      <div style={{ fontSize: 19, fontWeight: 600, marginBottom: 4, letterSpacing: -0.2 }}>{title}</div>
      {sub && <div style={{ fontSize: 12.5, color: C.fgDim, marginBottom: 24 }}>{sub}</div>}
    </>
  )
}

export function SetRow({ title, sub, control, last }: { title: string; sub?: string; control: React.ReactNode; last?: boolean }) {
  return (
    <div style={{
      padding: '14px 0', borderBottom: last ? 'none' : `1px solid ${C.borderSoft}`,
      display: 'flex', alignItems: 'flex-start', gap: 16,
    }}>
      <div style={{ flex: 1 }}>
        <div style={{ fontSize: 13.5, color: C.fg, marginBottom: 2 }}>{title}</div>
        {sub && <div style={{ fontSize: 12, color: C.fgDim, lineHeight: 1.5 }}>{sub}</div>}
      </div>
      {control}
    </div>
  )
}

export function SetGroupHeader({ children }: { children: React.ReactNode }) {
  return (
    <div style={{ fontSize: 11, color: C.fgFaint, fontFamily: C.mono, letterSpacing: 0.5, textTransform: 'uppercase', margin: '24px 0 8px' }}>
      {children}
    </div>
  )
}

export function SetSegmented({ value, options, onChange }: { value: string; options: string[]; onChange?: (v: string) => void }) {
  return (
    <div style={{ display: 'flex', background: C.panel, border: `1px solid ${C.border}`, borderRadius: 6, padding: 2 }}>
      {options.map(o => (
        <div
          key={o} onClick={() => onChange?.(o)}
          style={{
            padding: '4px 12px', fontSize: 12, borderRadius: 4, cursor: 'pointer',
            background: o === value ? C.accent : 'transparent',
            color: o === value ? '#fff' : C.fgDim,
            fontWeight: o === value ? 500 : 400,
          }}
        >{o}</div>
      ))}
    </div>
  )
}

export { Toggle, Select }
