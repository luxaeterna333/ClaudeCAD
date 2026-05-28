import { useState } from 'react'
import { C } from '@/design-tokens'
import { SetHead } from '../SettingsShell'
import { ipc, IpcMessageType } from '@/bridge/ipc'
import { useChatStore } from '@/store/chat'

interface LispScript {
  id: string; name: string; description: string
  code: string; runCount: number; updatedAt: string
}

const MOCK_SCRIPTS: LispScript[] = [
  { id: '1', name: 'dim-to-layer.lsp', description: 'Переносит все размеры на DIM-01', code: '(command "_.LAYER" "_S" "DIM-01" "")', runCount: 42, updatedAt: 'сегодня · 14:24' },
  { id: '2', name: 'room-renumber.lsp', description: 'Перенумеровывает теги помещений слева-направо', code: '(princ "room-renumber")', runCount: 18, updatedAt: 'вчера' },
  { id: '3', name: 'overkill-walls.lsp', description: 'Убирает дубликаты LINE на A-WALL', code: '(command "OVERKILL")', runCount: 7, updatedAt: '2 дня назад' },
  { id: '4', name: 'door-pattern.lsp', description: 'Вставляет блок DOOR-900 по списку точек', code: '(command "INSERT" "DOOR-900")', runCount: 22, updatedAt: 'неделю назад' },
  { id: '5', name: 'audit-titleblock.lsp', description: 'Проверяет заполненность всех атрибутов основной надписи', code: '(princ "audit-tb")', runCount: 5, updatedAt: '12 апр.' },
]

export function LispPage() {
  const [scripts, setScripts] = useState(MOCK_SCRIPTS)
  const [search, setSearch] = useState('')
  const sendMessage = useChatStore(s => s.sendMessage)

  const filtered = search ? scripts.filter(s => s.name.includes(search) || s.description.includes(search)) : scripts

  const runScript = (s: LispScript) => {
    ipc.send({ type: IpcMessageType.ExecuteLisp, payload: s.code })
    setScripts(prev => prev.map(sc => sc.id === s.id ? { ...sc, runCount: sc.runCount + 1 } : sc))
  }

  return (
    <>
      <SetHead title="Библиотека LISP" sub="Сохранённые и сгенерированные ИИ скрипты. Запускаются прямо из панели." />

      <div style={{ display: 'flex', gap: 8, marginBottom: 16 }}>
        <button
          onClick={() => sendMessage('Сгенерируй новый AutoLISP скрипт для AutoCAD', false)}
          style={{ background: C.accent, color: '#fff', border: 'none', borderRadius: 6, padding: '6px 12px', fontFamily: C.sans, fontSize: 12, fontWeight: 500, cursor: 'pointer' }}
        >+ Сгенерировать новый</button>
        <button style={{ background: 'transparent', color: C.fgDim, border: `1px solid ${C.border}`, borderRadius: 6, padding: '6px 12px', fontFamily: C.sans, fontSize: 12, cursor: 'pointer' }}>
          Импортировать .lsp
        </button>
        <div style={{ flex: 1 }} />
        <div style={{ background: C.panel, border: `1px solid ${C.border}`, borderRadius: 6, padding: '4px 10px', display: 'flex', alignItems: 'center', gap: 8 }}>
          <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Поиск" style={{ background: 'transparent', border: 'none', outline: 'none', color: C.fgDim, fontSize: 12, fontFamily: C.sans, width: 100 }} />
        </div>
      </div>

      <div style={{ border: `1px solid ${C.border}`, borderRadius: 8, overflow: 'hidden' }}>
        <div style={{
          display: 'grid', gridTemplateColumns: '1.4fr 2fr 1fr 0.5fr 110px',
          gap: 12, padding: '8px 14px', background: C.panel,
          fontSize: 10.5, color: C.fgFaint, fontFamily: C.mono, letterSpacing: 0.4, textTransform: 'uppercase',
        }}>
          <span>Имя файла</span><span>Описание</span><span>Обновлено</span><span style={{ textAlign: 'right' }}>Запусков</span><span></span>
        </div>
        {filtered.map((s, i) => (
          <div key={s.id} style={{
            display: 'grid', gridTemplateColumns: '1.4fr 2fr 1fr 0.5fr 110px',
            gap: 12, padding: '10px 14px', alignItems: 'center',
            borderTop: `1px solid ${C.borderSoft}`,
            background: i === 0 ? C.accentSoft : 'transparent',
          }}>
            <span style={{ fontFamily: C.mono, fontSize: 12, color: C.fg }}>{s.name}</span>
            <span style={{ fontSize: 12, color: C.fgDim }}>{s.description}</span>
            <span style={{ fontSize: 12, color: C.fgFaint, fontFamily: C.mono }}>{s.updatedAt}</span>
            <span style={{ fontSize: 12, color: C.fgDim, fontFamily: C.mono, textAlign: 'right' }}>{s.runCount}</span>
            <div style={{ display: 'flex', gap: 4, justifyContent: 'flex-end' }}>
              <button onClick={() => runScript(s)} style={{ background: C.accent, color: '#fff', border: 'none', borderRadius: 6, padding: '3px 10px', fontFamily: C.sans, fontSize: 11, fontWeight: 500, cursor: 'pointer' }}>Запуск</button>
              <button style={{ background: 'transparent', color: C.fgDim, border: `1px solid ${C.border}`, borderRadius: 6, padding: '3px 8px', fontFamily: C.sans, fontSize: 11, cursor: 'pointer' }}>⋯</button>
            </div>
          </div>
        ))}
      </div>

      <div style={{ marginTop: 16, fontSize: 12, color: C.fgFaint }}>
        Скрипты хранятся локально в{' '}
        <code style={{ fontFamily: C.mono, color: C.fgDim, background: C.panelAlt, padding: '1px 5px', borderRadius: 3 }}>
          %APPDATA%\ClaudeCAD\lisp\
        </code>
      </div>
    </>
  )
}
