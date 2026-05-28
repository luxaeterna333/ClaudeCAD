import { useState } from 'react'
import { C } from '@/design-tokens'
import { ClaudeSpark } from '@/components/ClaudeSpark'
import { SetHead, SetRow, SetGroupHeader, Toggle, Select } from '../SettingsShell'
import { useSettingsStore } from '@/store/settings'

const MODEL_INFO: Record<string, { name: string; ctx: string; desc: string }> = {
  'claude-sonnet-4-6':          { name: 'Claude Sonnet 4',  ctx: '200k', desc: 'оптимально для черчения и LISP' },
  'claude-opus-4-7':            { name: 'Claude Opus 4',    ctx: '200k', desc: 'максимальное качество рассуждений' },
  'claude-haiku-4-5-20251001':  { name: 'Claude Haiku 4',   ctx: '200k', desc: 'быстрее и экономнее' },
}

function getModelInfo(model: string) {
  return MODEL_INFO[model] ?? { name: model, ctx: '200k', desc: '' }
}

export function ModelPage() {
  const s = useSettingsStore(st => st.settings)
  const update = useSettingsStore(st => st.update)
  const save = useSettingsStore(st => st.save)
  const u = (patch: Parameters<typeof update>[0]) => { update(patch); save() }

  const [showKey, setShowKey] = useState(false)
  const info = getModelInfo(s.model)

  return (
    <>
      <SetHead title="Модель и API" sub="Какой моделью пользуется ClaudeCAD и как к ней подключаться." />

      {/* Model status card */}
      <div style={{
        background: C.panel, border: `1px solid ${C.border}`, borderRadius: 8, padding: 14, marginBottom: 20,
        display: 'flex', alignItems: 'center', gap: 14,
      }}>
        <div style={{
          width: 38, height: 38, borderRadius: 8, color: C.accent,
          display: 'flex', alignItems: 'center', justifyContent: 'center', background: C.accentSoft,
        }}>
          <ClaudeSpark size={22} color="currentColor" />
        </div>
        <div style={{ flex: 1 }}>
          <div style={{ fontSize: 14, color: C.fg, fontWeight: 500 }}>{info.name}</div>
          <div style={{ fontSize: 12, color: C.fgDim, marginTop: 2 }}>{info.ctx} контекст · {info.desc}</div>
        </div>
        <span style={{ fontSize: 11, color: C.success, background: 'rgba(127,191,143,0.1)', padding: '3px 8px', borderRadius: 4, fontFamily: C.mono }}>
          ● онлайн
        </span>
      </div>

      <SetRow title="Активная модель"
        control={<Select value={s.model} options={['claude-sonnet-4-6', 'claude-opus-4-7', 'claude-haiku-4-5-20251001']} onChange={v => u({ model: v })} />} />
      <SetRow title="API Base URL" sub="По умолчанию: https://api.wellflow.dev"
        control={
          <input
            value={s.apiBase}
            onChange={e => update({ apiBase: e.target.value })}
            onBlur={save}
            style={{
              background: C.panel, border: `1px solid ${C.border}`, borderRadius: 5,
              padding: '4px 8px', fontSize: 12, color: C.fg, fontFamily: C.mono,
              width: 220, outline: 'none',
            }}
          />
        } />
      <SetRow title="API ключ"
        control={
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <input
              type={showKey ? 'text' : 'password'}
              value={s.apiKey}
              onChange={e => update({ apiKey: e.target.value })}
              onBlur={save}
              placeholder="wf_..."
              style={{
                background: C.panel, border: `1px solid ${C.border}`, borderRadius: 5,
                padding: '4px 8px', fontSize: 12, color: C.fg, fontFamily: C.mono,
                width: 200, outline: 'none',
              }}
            />
            <button onClick={() => setShowKey(v => !v)} style={{ background: 'transparent', border: 'none', color: C.fgDim, cursor: 'pointer', fontSize: 11, fontFamily: C.sans }}>
              {showKey ? 'Скрыть' : 'Показать'}
            </button>
          </div>
        } />

      <SetGroupHeader>Параметры генерации</SetGroupHeader>
      <SetRow title="Температура" sub="Выше — креативнее, ниже — детерминированнее"
        control={<TemperatureSlider value={s.temperature} onChange={v => u({ temperature: v })} />} />
      <SetRow title="Максимум токенов в ответе"
        control={<Select value={String(s.maxTokens)} options={['1024', '2048', '4096', '8192']} onChange={v => u({ maxTokens: parseInt(v) })} />} />
      <SetRow title="Кэшировать одинаковые запросы" sub="Снижает расход и ускоряет повторные действия"
        control={<Toggle on={s.cacheRequests} onChange={v => u({ cacheRequests: v })} />} />
      <SetRow title="Стриминг ответов"
        control={<Toggle on={s.streamResponses} onChange={v => u({ streamResponses: v })} />} last />
    </>
  )
}

function TemperatureSlider({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 10, width: 220 }}>
      <input
        type="range" min={0} max={1} step={0.05} value={value}
        onChange={e => onChange(parseFloat(e.target.value))}
        style={{ flex: 1, accentColor: C.accent }}
      />
      <span style={{ fontFamily: C.mono, fontSize: 12, color: C.fgDim, width: 32 }}>
        {value.toFixed(2)}
      </span>
    </div>
  )
}
