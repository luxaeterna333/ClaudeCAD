import { useState } from 'react'
import { C } from '@/design-tokens'
import { ClaudeSpark } from '@/components/ClaudeSpark'
import { Icon } from '@/components/ui/Icon'
import { ChatThread } from './ChatThread'
import { Composer } from './Composer'
import { useChatStore } from '@/store/chat'
import { useSettingsStore } from '@/store/settings'
import { useT } from '@/i18n'

interface Props {
  onOpenSettings: () => void
  onOpenLayers: () => void
  onOpenPalette: () => void
}

function modelBadge(model: string): string {
  if (model.includes('opus'))   return 'opus‑4'
  if (model.includes('haiku'))  return 'haiku‑4'
  return 'sonnet‑4'
}

export function Sidebar({ onOpenSettings, onOpenLayers, onOpenPalette }: Props) {
  const threads = useChatStore(s => s.threads)
  const activeId = useChatStore(s => s.activeThreadId)
  const setActive = useChatStore(s => s.setActiveThread)
  const createThread = useChatStore(s => s.createThread)
  const deleteThread = useChatStore(s => s.deleteThread)
  const model = useSettingsStore(s => s.settings.model)
  const t = useT()

  return (
    <div style={{
      width: '100%', height: '100%', background: C.panel,
      display: 'flex', flexDirection: 'column',
      fontFamily: C.sans, color: C.fg,
      // Адаптивный font-size: clamp снижает на узких панелях, поднимает на широких
      fontSize: 'clamp(12px, 1.1vw, 14px)',
    }}>
      {/* Title bar — адаптивные паддинги, gap */}
      <div style={{
        padding: 'clamp(8px, 1.2vw, 12px) clamp(10px, 1.4vw, 16px)',
        borderBottom: `1px solid ${C.borderSoft}`,
        display: 'flex', alignItems: 'center',
        gap: 'clamp(6px, 0.8vw, 10px)',
        flexWrap: 'wrap',
      }}>
        <div style={{ color: C.accent, display: 'inline-flex' }}>
          <ClaudeSpark size={20} color="currentColor" />
        </div>
        <span style={{ fontSize: 13, fontWeight: 600 }}>{t.appName}</span>
        <span style={{
          fontSize: 10, color: C.fgDim, fontFamily: C.mono,
          background: C.panelAlt, padding: '2px 6px', borderRadius: 3,
        }}>{modelBadge(model)}</span>
        <div style={{ flex: 1 }} />
        <IconButton title={t.commandPalette} icon="M8 3a5 5 0 1 0 0 10 M13 13l-3-3" onClick={onOpenPalette} />
        <IconButton title={t.layerManager} icon="M3 4h10 M3 8h10 M3 12h10" onClick={onOpenLayers} />
        <GearButton title={t.settings} onClick={onOpenSettings} />
      </div>

      {/* Thread tabs — ВСЕ треды, скроллящиеся горизонтально */}
      <div style={{
        display: 'flex', borderBottom: `1px solid ${C.borderSoft}`,
        background: C.bg, fontSize: 12, flexShrink: 0,
        overflowX: 'auto', overflowY: 'hidden',
        scrollbarWidth: 'thin',
      }}>
        {threads.map(thread => (
          <ThreadTab
            key={thread.id}
            label={thread.title}
            active={thread.id === activeId}
            onClick={() => setActive(thread.id)}
            onClose={() => deleteThread(thread.id)}
          />
        ))}
        <button
          onClick={() => createThread()}
          style={{
            padding: '8px 14px', background: 'transparent', border: 'none',
            cursor: 'pointer', color: C.fgDim, fontSize: 16, flexShrink: 0,
            transition: 'color 0.15s, background 0.15s',
          }}
          onMouseEnter={e => { e.currentTarget.style.background = C.panelAlt; e.currentTarget.style.color = C.fg }}
          onMouseLeave={e => { e.currentTarget.style.background = 'transparent'; e.currentTarget.style.color = C.fgDim }}
          title={t.newChat}
        >+</button>
      </div>

      {/* Chat messages */}
      {activeId && <ChatThread key={activeId} threadId={activeId} />}

      {/* Composer */}
      <Composer />
    </div>
  )
}

function ThreadTab({ label, active, onClick, onClose }: { label: string; active: boolean; onClick: () => void; onClose: () => void }) {
  return (
    <div
      onClick={onClick}
      style={{
        padding: '8px 10px 7px', maxWidth: 120,
        background: active ? C.panel : 'transparent',
        color: active ? C.fg : C.fgDim,
        borderTop: active ? `2px solid ${C.accent}` : '2px solid transparent',
        borderRight: `1px solid ${C.borderSoft}`,
        cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6,
        marginTop: -1, overflow: 'hidden',
        transition: 'background 0.18s cubic-bezier(0.4, 0, 0.2, 1), color 0.18s cubic-bezier(0.4, 0, 0.2, 1)',
      }}
      onMouseEnter={e => { if (!active) e.currentTarget.style.background = C.panelAlt }}
      onMouseLeave={e => { if (!active) e.currentTarget.style.background = 'transparent' }}
    >
      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontSize: 12 }}>{label}</span>
      <span
        onClick={e => { e.stopPropagation(); onClose() }}
        style={{
          fontSize: 11, color: C.fgFaint, flexShrink: 0, cursor: 'pointer',
          transition: 'color 0.15s', padding: '0 2px',
        }}
        onMouseEnter={e => { e.currentTarget.style.color = '#e06060' }}
        onMouseLeave={e => { e.currentTarget.style.color = C.fgFaint }}
      >×</span>
    </div>
  )
}

function IconButton({ icon, title, onClick }: { icon: string; title: string; onClick: () => void }) {
  return (
    <button
      title={title}
      onClick={onClick}
      style={{
        background: 'transparent', border: 'none', color: C.fgDim,
        width: 26, height: 26, borderRadius: 5, cursor: 'pointer',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        transition: 'all 0.12s',
      }}
      onMouseEnter={e => { e.currentTarget.style.background = C.panelAlt; e.currentTarget.style.color = C.fg }}
      onMouseLeave={e => { e.currentTarget.style.background = 'transparent'; e.currentTarget.style.color = C.fgDim }}
    >
      <Icon d={icon} size={14} />
    </button>
  )
}

/**
 * Шестерёнка — построена математически из синусов/косинусов.
 * Идеально симметричная, 8 зубцов, плавная анимация поворота при наведении.
 */
function buildGearPath(cx: number, cy: number, outerR: number, innerR: number, teeth: number = 8): string {
  // Каждый зубец = 360/teeth градусов. Половина — зуб, половина — впадина.
  const stepDeg = 360 / teeth
  const halfToothDeg = stepDeg * 0.42  // ширина зуба ~42% от шага
  let path = ''
  for (let i = 0; i < teeth; i++) {
    const cAng = i * stepDeg - 90  // начинаем сверху
    // 4 угла: внешний-старт, внешний-конец, дно-впадины-старт, дно-впадины-конец
    const a1 = (cAng - halfToothDeg) * Math.PI / 180
    const a2 = (cAng + halfToothDeg) * Math.PI / 180
    const a3 = (cAng + stepDeg / 2 - halfToothDeg) * Math.PI / 180
    const a4 = (cAng + stepDeg / 2 + halfToothDeg) * Math.PI / 180
    const p = (r: number, a: number) =>
      `${(cx + r * Math.cos(a)).toFixed(2)},${(cy + r * Math.sin(a)).toFixed(2)}`
    path += (i === 0 ? 'M' : 'L') + p(outerR, a1) + ' '
    path += 'L' + p(outerR, a2) + ' '
    path += 'L' + p(innerR, a3) + ' '
    path += 'L' + p(innerR, a4) + ' '
  }
  return path + 'Z'
}

const GEAR_PATH = buildGearPath(12, 12, 10.5, 8.2, 8)

function GearButton({ title, onClick }: { title: string; onClick: () => void }) {
  return (
    <button
      title={title}
      onClick={onClick}
      style={{
        background: 'transparent', border: 'none', color: C.fgDim,
        width: 26, height: 26, borderRadius: 5, cursor: 'pointer',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        transition: 'background 0.12s, color 0.12s',
      }}
      onMouseEnter={e => {
        e.currentTarget.style.background = C.panelAlt
        e.currentTarget.style.color = C.fg
        const svg = e.currentTarget.querySelector('svg')
        if (svg) (svg as SVGElement).style.transform = 'rotate(60deg)'
      }}
      onMouseLeave={e => {
        e.currentTarget.style.background = 'transparent'
        e.currentTarget.style.color = C.fgDim
        const svg = e.currentTarget.querySelector('svg')
        if (svg) (svg as SVGElement).style.transform = 'rotate(0deg)'
      }}
    >
      <svg
        width={16} height={16} viewBox="0 0 24 24"
        style={{ transition: 'transform 0.4s cubic-bezier(0.4, 0, 0.2, 1)', display: 'block' }}
      >
        {/* Идеально-симметричная 8-зубцовая шестерёнка */}
        <path d={GEAR_PATH} fill="currentColor" />
        {/* Центральное отверстие — вырезаем кругом цвета фона */}
        <circle cx={12} cy={12} r={3.4} fill={C.panel} />
      </svg>
    </button>
  )
}
