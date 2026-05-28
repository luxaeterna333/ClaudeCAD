import { C } from '@/design-tokens'
import { SetHead, SetRow, SetGroupHeader, Toggle, Select } from '../SettingsShell'
import { useSettingsStore } from '@/store/settings'
import { useDrawingStore } from '@/store/drawing'
import { useChatStore } from '@/store/chat'

export function ContextPage() {
  const s = useSettingsStore(st => st.settings)
  const update = useSettingsStore(st => st.update)
  const save = useSettingsStore(st => st.save)
  const u = (patch: Parameters<typeof update>[0]) => { update(patch); save() }
  const ctx = useDrawingStore(st => st.context)
  const activeId = useChatStore(st => st.activeThreadId)
  const messages = useChatStore(st => st.messages[activeId ?? ''] ?? [])

  // Rough estimate: 1 token ≈ 4 characters (standard heuristic)
  const chatChars = messages.reduce((s, m) => s + m.content.length + (m.thinking?.length ?? 0), 0)
  const ctxChars = ctx ? JSON.stringify(ctx).length : 0
  const tokenEstimate = Math.max(0, Math.round((chatChars + ctxChars) / 4))
  const tokenMax = 200000
  const pct = Math.min(100, Math.round(tokenEstimate / tokenMax * 100))

  return (
    <>
      <SetHead title="Контекст" sub="Что ClaudeCAD читает из вашего чертежа при каждом запросе." />
      <SetRow title="Передавать выделенную геометрию" sub="Координаты, слой и свойства каждого выделенного объекта."
        control={<Toggle on={s.sendSelection} onChange={v => u({ sendSelection: v })} />} />
      <SetRow title="Передавать полную таблицу слоёв" sub="Имена, цвета и состояние слоёв. ~2k токенов для обычного чертежа."
        control={<Toggle on={s.sendLayers} onChange={v => u({ sendLayers: v })} />} />
      <SetRow title="Определения блоков по запросу" sub="Разрешаются только если запрос ссылается на блок по имени."
        control={<Select value={s.sendBlocks} options={['always', 'lazy', 'never']} onChange={v => u({ sendBlocks: v as typeof s.sendBlocks })} />} />
      <SetRow title="Включать xref" sub="Разрешать и прикреплять внешние ссылки. Увеличивает контекст."
        control={<Toggle on={s.sendXrefs} onChange={v => u({ sendXrefs: v })} />} />
      <SetRow title="Передавать таблицу размерных стилей" sub="DIMSTYLE и связанные переменные DIMVARS."
        control={<Toggle on={true} onChange={() => {}} />} />
      <SetRow title="Передавать текущие лимиты чертежа" sub="LIMMIN/LIMMAX, единицы, точность."
        control={<Toggle on={true} onChange={() => {}} />} last />

      <SetGroupHeader>Лимит токенов</SetGroupHeader>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
        <div style={{ flex: 1, height: 6, background: C.panelAlt, borderRadius: 3, overflow: 'hidden' }}>
          <div style={{ width: `${pct}%`, height: '100%', background: C.accent, transition: 'width 0.3s' }} />
        </div>
        <span style={{ fontSize: 12, fontFamily: C.mono, color: C.fgDim }}>
          {tokenEstimate.toLocaleString('ru')} / {tokenMax.toLocaleString('ru')}
        </span>
      </div>

      {ctx && ctx.stats.totalObjects > 2000 && (
        <div style={{
          marginTop: 16, background: C.panel, border: `1px solid ${C.border}`, borderRadius: 8,
          padding: 14, display: 'flex', alignItems: 'center', gap: 12,
        }}>
          <div style={{
            width: 32, height: 32, borderRadius: 16, background: 'rgba(217,181,107,0.12)', color: C.warn,
            display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 16, flexShrink: 0,
          }}>!</div>
          <div style={{ flex: 1 }}>
            <div style={{ fontSize: 13, color: C.fg }}>Чертёж большой ({ctx.stats.totalObjects.toLocaleString('ru')} объектов).</div>
            <div style={{ fontSize: 12, color: C.fgDim, marginTop: 2 }}>
              ClaudeCAD автоматически свернёт невыделенные объекты, чтобы уложиться в лимит.
            </div>
          </div>
        </div>
      )}
    </>
  )
}
