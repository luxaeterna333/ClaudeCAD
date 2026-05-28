import { C } from '@/design-tokens'
import { ClaudeSpark } from '@/components/ClaudeSpark'
import { SetHead, SetGroupHeader } from '../SettingsShell'
import { ipc, IpcMessageType } from '@/bridge/ipc'
import { useSettingsStore } from '@/store/settings'

export function AboutPage() {
  const s = useSettingsStore(st => st.settings)

  return (
    <>
      <SetHead title="О программе" />

      {/* App card */}
      <div style={{
        background: C.panel, border: `1px solid ${C.border}`, borderRadius: 10, padding: 24,
        display: 'flex', alignItems: 'center', gap: 20, marginBottom: 20,
      }}>
        <div style={{
          width: 64, height: 64, borderRadius: 12, background: C.accent,
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          boxShadow: '0 8px 24px rgba(217,119,87,0.35)',
        }}>
          <ClaudeSpark size={42} color="#fff8f1" />
        </div>
        <div style={{ flex: 1 }}>
          <div style={{ fontSize: 22, fontWeight: 600, letterSpacing: -0.3 }}>ClaudeCAD</div>
          <div style={{ fontSize: 13, color: C.fgDim, marginTop: 2 }}>Расширение ИИ-ассистент для AutoCAD · 2D-черчение</div>
          <div style={{ fontFamily: C.mono, fontSize: 11.5, color: C.fgFaint, marginTop: 8, display: 'flex', gap: 14 }}>
            <span>v0.2.1 (build 248)</span>
            <span>·</span>
            <span>{s.model}</span>
          </div>
        </div>
        <button
          onClick={() => { /* check updates */ }}
          style={{ background: C.accent, color: '#fff', border: 'none', borderRadius: 6, padding: '6px 12px', fontFamily: C.sans, fontSize: 12, fontWeight: 500, cursor: 'pointer' }}
        >Проверить обновления</button>
      </div>

      <SetGroupHeader>Совместимость</SetGroupHeader>
      {([
        ['AutoCAD', '2023 – 2026'],
        ['ОС', 'Windows 10/11'],
        ['Подключение', 'требуется (api.wellflow.dev)'],
        ['.NET', '8.0+'],
      ] as [string, string][]).map(([k, v], i, arr) => (
        <div key={k} style={{ display: 'flex', padding: '8px 0', borderBottom: i < arr.length - 1 ? `1px solid ${C.borderSoft}` : 'none' }}>
          <span style={{ flex: 1, fontSize: 13, color: C.fg }}>{k}</span>
          <span style={{ fontSize: 13, color: C.fgDim, fontFamily: C.mono }}>{v}</span>
        </div>
      ))}

      <SetGroupHeader>Лицензия</SetGroupHeader>
      <LicenseSection />

      <SetGroupHeader>Ссылки</SetGroupHeader>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        {([
          ['Документация', '#'],
          ['История версий', '#'],
          ['Сообщить о баге', '#'],
        ] as [string, string][]).map(([k]) => (
          <div key={k} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '4px 0' }}>
            <span style={{ fontSize: 13, color: C.fg }}>{k}</span>
          </div>
        ))}
      </div>

      <div style={{ marginTop: 24, paddingTop: 16, borderTop: `1px solid ${C.borderSoft}`, fontSize: 11.5, color: C.fgFaint, lineHeight: 1.6 }}>
        © 2026 ClaudeCAD. AutoCAD — товарный знак Autodesk Inc.<br/>
        ClaudeCAD — независимое расширение, не разработано и не поддерживается Autodesk.
      </div>
    </>
  )
}

function LicenseSection() {
  const [key, setKey] = useState('')
  const [status, setStatus] = useState<{ isValid: boolean; plan?: string; email?: string; error?: string } | null>(null)
  const [loading, setLoading] = useState(false)

  // Listen for license validation result
  React.useEffect(() => {
    return ipc.on(IpcMessageType.LicenseStatus, (msg) => {
      if (!msg.payload) return
      try { setStatus(JSON.parse(msg.payload)) } catch { }
      setLoading(false)
    })
  }, [])

  const activate = () => {
    if (!key.trim()) return
    setLoading(true)
    ipc.send({ type: IpcMessageType.ValidateLicense, payload: key.trim() })
  }

  return (
    <div style={{ padding: '14px 0', borderBottom: `1px solid ${C.borderSoft}` }}>
      {status?.isValid ? (
        <div style={{ background: 'rgba(127,191,143,0.1)', border: `1px solid rgba(127,191,143,0.3)`, borderRadius: 8, padding: 12 }}>
          <div style={{ fontSize: 13, color: '#7fbf8f', fontWeight: 500 }}>✓ Лицензия активна</div>
          <div style={{ fontSize: 12, color: C.fgDim, marginTop: 4 }}>{status.plan} · {status.email}</div>
        </div>
      ) : (
        <div>
          <div style={{ fontSize: 12, color: C.fgDim, marginBottom: 8 }}>
            Введите лицензионный ключ (формат: CCAD-XXXX-XXXX-XXXX-XXXX)
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <input
              value={key}
              onChange={e => setKey(e.target.value.toUpperCase())}
              placeholder="CCAD-XXXX-XXXX-XXXX-XXXX"
              style={{
                flex: 1, background: C.panelAlt, border: `1px solid ${C.border}`, borderRadius: 6,
                padding: '8px 12px', fontSize: 13, color: C.fg, fontFamily: C.mono, outline: 'none',
                letterSpacing: 1,
              }}
            />
            <button onClick={activate} disabled={loading || !key.trim()}
              style={{ background: C.accent, color: '#fff', border: 'none', borderRadius: 6, padding: '8px 16px', fontFamily: C.sans, fontSize: 12, fontWeight: 500, cursor: 'pointer', opacity: loading ? 0.7 : 1 }}>
              {loading ? '…' : 'Активировать'}
            </button>
          </div>
          {status?.error && <div style={{ fontSize: 12, color: '#d97676', marginTop: 6 }}>{status.error}</div>}
        </div>
      )}
    </div>
  )
}

// Need React import for useEffect/useState in module
import { useState, useEffect } from 'react'
import React from 'react'
