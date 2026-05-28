import { useState } from 'react'
import { C } from '@/design-tokens'
import { ClaudeSpark } from '@/components/ClaudeSpark'
import { Icon } from '@/components/ui/Icon'
import { useDrawingStore, type Layer } from '@/store/drawing'
import { useChatStore } from '@/store/chat'

interface Props { onClose: () => void }

interface LayerGroup {
  name: string
  prefix: string
  layers: Layer[]
  expanded: boolean
}

export function LayerManager({ onClose }: Props) {
  const layers = useDrawingStore(s => s.layers)
  const filter = useDrawingStore(s => s.layerFilter)
  const setFilter = useDrawingStore(s => s.setLayerFilter)
  const refreshLayers = useDrawingStore(s => s.refreshLayers)
  const sendMessage = useChatStore(s => s.sendMessage)
  const [groups, setGroups] = useState<Record<string, boolean>>({
    'Архитектура': true, 'Аннотации': true, 'Генплан': false, 'Штриховки': false
  })

  const filtered = filter
    ? layers.filter(l => l.name.toLowerCase().includes(filter.toLowerCase()))
    : layers

  const grouped = groupLayers(filtered)

  const anomalies = layers.filter(l => !(/^[A-Z]-/.test(l.name) || l.name === '0')).length

  return (
    <div style={{ width: '100%', height: '100%', background: C.panel, color: C.fg, fontFamily: C.sans, display: 'flex', flexDirection: 'column' }}>
      {/* Header */}
      <div style={{ padding: '10px 14px', borderBottom: `1px solid ${C.borderSoft}`, display: 'flex', alignItems: 'center', gap: 10 }}>
        <div style={{ color: C.accent }}><ClaudeSpark size={16} color="currentColor" /></div>
        <span style={{ fontSize: 13, fontWeight: 600 }}>Слои</span>
        <span style={{ fontSize: 11, color: C.fgDim }}>всего {layers.length}</span>
        <div style={{ flex: 1 }} />
        <button
          onClick={() => sendMessage('Организуй структуру слоёв по стандарту A-/M-/E-', false)}
          style={{
            background: 'transparent', color: C.fgDim, border: `1px solid ${C.border}`,
            borderRadius: 6, padding: '4px 10px', fontFamily: C.sans, fontSize: 11, cursor: 'pointer',
          }}
        >+ ИИ-структура</button>
        <button onClick={refreshLayers} style={{ background: 'transparent', border: 'none', color: C.fgDim, cursor: 'pointer', padding: 4 }}>
          <Icon d="M2 8C2 4.7 4.7 2 8 2a6 6 0 0 1 4.2 1.7M14 8c0 3.3-2.7 6-6 6a6 6 0 0 1-4.2-1.7 M14 3v3.5h-3.5" size={14} />
        </button>
        <button onClick={onClose} style={{ background: 'transparent', border: 'none', color: C.fgDim, cursor: 'pointer', fontSize: 16, padding: 4 }}>×</button>
      </div>

      {/* Search */}
      <div style={{ padding: '10px 14px', borderBottom: `1px solid ${C.borderSoft}` }}>
        <div style={{
          background: C.bg, border: `1px solid ${C.border}`, borderRadius: 6,
          padding: '6px 10px', display: 'flex', alignItems: 'center', gap: 8, fontSize: 12,
        }}>
          <Icon d="M3.5 7a3.5 3.5 0 1 0 7 0 3.5 3.5 0 0 0-7 0z M9.5 9.5L13 13" size={12} color={C.fgFaint} />
          <input
            value={filter}
            onChange={e => setFilter(e.target.value)}
            placeholder='Фильтр или описание («все электрика»)…'
            style={{ background: 'transparent', border: 'none', outline: 'none', color: C.fgDim, fontSize: 12, fontFamily: C.sans, flex: 1 }}
          />
          {filter && (
            <button onClick={() => setFilter('')} style={{ background: 'transparent', border: 'none', color: C.fgFaint, cursor: 'pointer', fontSize: 14, padding: 0 }}>×</button>
          )}
        </div>
      </div>

      {/* Layer list */}
      <div style={{ flex: 1, overflowY: 'auto' }}>
        {grouped.map(g => (
          <LayerGroupRow
            key={g.name}
            group={g}
            expanded={groups[g.name] ?? true}
            onToggle={() => setGroups(s => ({ ...s, [g.name]: !(s[g.name] ?? true) }))}
          />
        ))}
        {filtered.length === 0 && (
          <div style={{ padding: 24, textAlign: 'center', color: C.fgFaint, fontSize: 12 }}>
            Слои не найдены
          </div>
        )}
      </div>

      {/* AI suggestion footer */}
      {anomalies > 0 && (
        <div style={{
          borderTop: `1px solid ${C.border}`, padding: '10px 14px',
          background: C.accentSoft, display: 'flex', alignItems: 'flex-start', gap: 10,
        }}>
          <div style={{ marginTop: 1, color: C.accent }}><ClaudeSpark size={14} color="currentColor" /></div>
          <div style={{ flex: 1 }}>
            <div style={{ fontSize: 12, color: C.fg, marginBottom: 4 }}>
              {anomalies} {anomalies === 1 ? 'слой не соответствует' : 'слоёв не соответствуют'} префиксам A-/M-/E-.
            </div>
            <div style={{ display: 'flex', gap: 4 }}>
              <button
                onClick={() => sendMessage(`Переименуй слои без стандартных префиксов по стандарту A-/M-/E-`, false)}
                style={{ background: C.accent, color: '#fff', border: 'none', borderRadius: 6, padding: '3px 10px', fontFamily: C.sans, fontSize: 11, fontWeight: 500, cursor: 'pointer' }}
              >Переименовать</button>
              <button
                onClick={() => sendMessage(`Покажи все слои без стандартных префиксов`, false)}
                style={{ background: 'transparent', color: C.fgDim, border: `1px solid ${C.border}`, borderRadius: 6, padding: '3px 10px', fontFamily: C.sans, fontSize: 11, cursor: 'pointer' }}
              >Diff</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

function LayerGroupRow({ group, expanded, onToggle }: { group: LayerGroup; expanded: boolean; onToggle: () => void }) {
  return (
    <div>
      <div
        onClick={onToggle}
        style={{
          display: 'flex', alignItems: 'center', gap: 8, padding: '8px 14px',
          background: C.bg, borderTop: `1px solid ${C.borderSoft}`,
          borderBottom: expanded ? `1px solid ${C.borderSoft}` : 'none',
          fontSize: 11, color: C.fgDim, letterSpacing: 0.3, cursor: 'pointer',
        }}
      >
        <Icon d={expanded ? 'M3 5l5 5 5-5' : 'M5 3l5 5-5 5'} size={9} sw={1.6} />
        <span style={{ textTransform: 'uppercase', fontWeight: 600 }}>{group.name}</span>
        <span style={{ color: C.fgFaint }}>· {group.layers.length}</span>
      </div>
      {expanded && group.layers.map((l, i) => (
        <LayerRow key={l.name} layer={l} highlight={i === 0} />
      ))}
    </div>
  )
}

function LayerRow({ layer, highlight }: { layer: Layer; highlight: boolean }) {
  return (
    <div style={{
      display: 'flex', alignItems: 'center', gap: 10, padding: '7px 14px',
      borderBottom: `1px solid ${C.borderSoft}`, fontSize: 12,
      background: highlight ? C.accentSoft : 'transparent',
    }}>
      <div style={{ width: 12, height: 12, background: layer.color, borderRadius: 2, flexShrink: 0 }} />
      <span style={{ flex: 1, color: C.fg, fontFamily: C.mono, fontSize: 11.5 }}>{layer.name}</span>
      <span style={{ fontSize: 10.5, color: C.fgFaint, fontFamily: C.mono, marginRight: 4 }}>{layer.objectCount}</span>
      <div style={{ display: 'flex', gap: 2 }}>
        <LayerIcon title="Видимость" active={layer.isOn} icon="◉" />
        <LayerIcon title="Заморозка" active={!layer.isFrozen} icon="❄" />
        <LayerIcon title="Блокировка" active={layer.isLocked} icon="🔒" />
      </div>
    </div>
  )
}

function LayerIcon({ title, active, icon }: { title: string; active: boolean; icon: string }) {
  return (
    <span
      title={title}
      style={{ width: 18, height: 18, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 11, color: active ? C.fg : C.fgFaint, cursor: 'pointer', borderRadius: 3 }}
    >{icon}</span>
  )
}

function groupLayers(layers: Layer[]): LayerGroup[] {
  const prefixMap: Record<string, string> = {
    'A-': 'Архитектура', 'M-': 'Механика', 'E-': 'Электрика',
    'P-': 'Сантехника', 'S-': 'Конструктив', 'DIM': 'Аннотации', 'TEXT': 'Аннотации',
  }
  const grouped: Record<string, Layer[]> = {}
  const other: Layer[] = []

  for (const l of layers) {
    const match = Object.entries(prefixMap).find(([p]) => l.name.toUpperCase().startsWith(p))
    if (match) {
      const g = match[1]
      grouped[g] = grouped[g] ?? []
      grouped[g].push(l)
    } else {
      other.push(l)
    }
  }

  const result: LayerGroup[] = Object.entries(grouped).map(([name, ls]) => ({
    name, prefix: '', layers: ls, expanded: true
  }))
  if (other.length) result.push({ name: 'Прочие', prefix: '', layers: other, expanded: true })
  return result
}
