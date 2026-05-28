import { C } from '@/design-tokens'
import { ClaudeSpark } from '@/components/ClaudeSpark'
import { SetHead, SetRow, SetGroupHeader, SetSegmented, Toggle } from '../SettingsShell'
import { useSettingsStore } from '@/store/settings'

export function PrivacyPage() {
  const s = useSettingsStore(st => st.settings)
  const update = useSettingsStore(st => st.update)
  const save = useSettingsStore(st => st.save)
  const u = (patch: Parameters<typeof update>[0]) => { update(patch); save() }

  return (
    <>
      <SetHead title="Приватность" sub="Что покидает ваш компьютер и как долго хранится история." />

      <div style={{
        background: C.panel, border: `1px solid ${C.border}`, borderRadius: 8, padding: 14, marginBottom: 20,
        display: 'flex', alignItems: 'flex-start', gap: 12,
      }}>
        <div style={{
          width: 32, height: 32, borderRadius: 16, background: C.accentSoft, color: C.accent,
          display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
        }}>
          <ClaudeSpark size={16} color="currentColor" />
        </div>
        <div style={{ flex: 1 }}>
          <div style={{ fontSize: 13, color: C.fg, fontWeight: 500, marginBottom: 4 }}>Чертёж никогда не отправляется целиком.</div>
          <div style={{ fontSize: 12.5, color: C.fgDim, lineHeight: 1.5 }}>
            ClaudeCAD отправляет только тот срез данных, который вы выбрали ниже. Точки, имена слоёв и блоков — да; растровые подложки, привязки к серверу и личные комментарии — нет.
          </div>
        </div>
      </div>

      <SetGroupHeader>Что отправляется</SetGroupHeader>
      <SetRow title="Текст вашего запроса" control={<Toggle on={true} onChange={() => {}} />} />
      <SetRow title="Геометрия выделения" sub="Координаты, длины, углы"
        control={<Toggle on={s.sendSelection} onChange={v => u({ sendSelection: v })} />} />
      <SetRow title="Имена и состояние слоёв"
        control={<Toggle on={s.sendLayers} onChange={v => u({ sendLayers: v })} />} />
      <SetRow title="Определения блоков" sub="Только если запрос ссылается на блок"
        control={<Toggle on={s.sendBlocks !== 'never'} onChange={v => u({ sendBlocks: v ? 'lazy' : 'never' })} />} />
      <SetRow title="Имя файла .dwg" control={<Toggle on={false} onChange={() => {}} />} />
      <SetRow title="Пути к xref" control={<Toggle on={s.sendXrefs} onChange={v => u({ sendXrefs: v })} />} />
      <SetRow title="Растровые подложки" sub="Никогда — отключено принудительно"
        control={<div style={{ fontSize: 11, color: C.fgFaint, fontFamily: C.mono }}>заблокировано</div>} last />

      <SetGroupHeader>История</SetGroupHeader>
      <SetRow title="Хранить историю чатов локально" sub="Чаты доступны только на этом компьютере, не синхронизируются"
        control={<Toggle on={true} onChange={() => {}} />} />
      <SetRow title="Срок хранения" sub="По истечении чаты удаляются автоматически"
        control={<SetSegmented value={`${s.historyDays} дней`} options={['7 дней', '30 дней', '90 дней', 'бессрочно']} onChange={v => u({ historyDays: v === 'бессрочно' ? 99999 : parseInt(v) })} />} />
      <SetRow title="Анонимная диагностика" sub="Помогает находить баги. Не содержит содержимое запросов."
        control={<Toggle on={s.sendTelemetry} onChange={v => u({ sendTelemetry: v })} />} last />

      <div style={{ display: 'flex', gap: 8, marginTop: 24 }}>
        <button style={{ background: 'transparent', color: C.fgDim, border: `1px solid ${C.border}`, borderRadius: 6, padding: '6px 12px', fontFamily: C.sans, fontSize: 12, cursor: 'pointer' }}>
          Экспортировать историю
        </button>
        <button style={{ background: 'transparent', color: '#d97676', border: '1px solid rgba(217,118,118,0.4)', borderRadius: 6, padding: '6px 12px', fontFamily: C.sans, fontSize: 12, cursor: 'pointer' }}>
          Очистить все локальные данные
        </button>
      </div>
    </>
  )
}
