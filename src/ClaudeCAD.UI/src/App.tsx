import { useState, useEffect, useRef } from 'react'
import { C, applyTheme } from './design-tokens'
import { Sidebar } from './panels/Sidebar/Sidebar'
import { CommandPalette } from './panels/CommandPalette/CommandPalette'
import { LayerManager } from './panels/LayerManager/LayerManager'
import { SettingsPanel } from './panels/Settings'
import { useSettingsStore } from './store/settings'
import { useChatStore } from './store/chat'
import { useFontsStore } from './store/fonts'
import { ipc, IpcMessageType } from './bridge/ipc'
import { executeAllUiActions } from './ui-actions'
import type { SettingsPage } from './panels/Settings/SettingsShell'

type View = 'chat' | 'layers' | 'settings'

export function App() {
  const [view, setView] = useState<View>('chat')
  const [paletteOpen, setPaletteOpen] = useState(false)
  const [settingsPage, setSettingsPage] = useState<SettingsPage>('general')
  const loadSettings = useSettingsStore(s => s.load)
  const theme = useSettingsStore(s => s.settings.theme)

  // Применяем тему — переключение через CSS-переменные на :root.
  // Для 'auto' слушаем системную prefers-color-scheme.
  useEffect(() => {
    const cleanup = applyTheme(theme)
    return cleanup
  }, [theme])

  // Загружаем пользовательские шрифты на старте приложения
  const loadFonts = useFontsStore(s => s.load)
  useEffect(() => { loadFonts() }, [])

  // Подписываемся на AiDone — парсим ```ui блоки и исполняем UI-действия.
  // Это позволяет Claude напрямую открывать настройки, переключать модель и т.д.
  const setViewRef = useRef(setView)
  const setSettingsPageRef = useRef(setSettingsPage)
  const setPaletteOpenRef = useRef(setPaletteOpen)
  useEffect(() => { setViewRef.current = setView; setSettingsPageRef.current = setSettingsPage; setPaletteOpenRef.current = setPaletteOpen })

  useEffect(() => {
    const unsub = ipc.on(IpcMessageType.AiDone, (msg) => {
      const text = msg.payload ?? ''
      if (!text.includes('```ui')) return
      const results = executeAllUiActions(text, {
        setView: (v) => setViewRef.current(v),
        setSettingsPage: (p) => setSettingsPageRef.current(p as SettingsPage),
        setPaletteOpen: (o) => setPaletteOpenRef.current(o),
      })
      if (results.length > 0) {
        console.log('[App] UI actions:', results.join(', '))
      }
    })
    return unsub
  }, [])

  useEffect(() => {
    loadSettings()
    const handler = (e: KeyboardEvent) => {
      // Ctrl+K — командная палитра
      if ((e.ctrlKey || e.metaKey) && e.key === 'k') {
        e.preventDefault()
        setPaletteOpen(v => !v)
        return
      }
      // Ctrl+Tab — следующий чат, Ctrl+Shift+Tab — предыдущий.
      // (Win+Tab перехватывается Windows как Task View и недоступен из web/WebView2)
      if ((e.ctrlKey || e.metaKey) && e.key === 'Tab') {
        e.preventDefault()
        const state = useChatStore.getState()
        const threads = state.threads
        if (threads.length < 2) return
        const idx = threads.findIndex(t => t.id === state.activeThreadId)
        const nextIdx = e.shiftKey
          ? (idx - 1 + threads.length) % threads.length
          : (idx + 1) % threads.length
        state.setActiveThread(threads[nextIdx].id)
      }
    }
    document.addEventListener('keydown', handler)
    return () => document.removeEventListener('keydown', handler)
  }, [])

  return (
    <div style={{
      width: '100vw', height: '100vh',
      background: C.bg, color: C.fg, fontFamily: C.sans,
      display: 'flex', flexDirection: 'column', overflow: 'hidden',
    }}>
      <div style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' }}>
        {view === 'chat' && (
          <Sidebar
            onOpenSettings={() => setView('settings')}
            onOpenLayers={() => setView('layers')}
            onOpenPalette={() => setPaletteOpen(true)}
          />
        )}
        {view === 'layers' && <LayerManager onClose={() => setView('chat')} />}
        {view === 'settings' && (
          <SettingsPanel
            key={settingsPage}  // ремаунт при смене страницы через UI-action
            onClose={() => setView('chat')}
            initialPage={settingsPage}
          />
        )}
      </div>
      {paletteOpen && <CommandPalette onClose={() => setPaletteOpen(false)} />}
    </div>
  )
}
