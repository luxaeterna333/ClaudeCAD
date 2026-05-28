import { C } from '@/design-tokens'
import { SetHead, SetGroupHeader } from '../SettingsShell'

const SHORTCUTS: { group: string; rows: [string, string][] }[] = [
  { group: 'Панель', rows: [
    ['Открыть командную палитру', 'Ctrl K'],
    ['Переключить боковую панель', 'Ctrl \\'],
    ['Новый чат', 'Ctrl N'],
    ['Следующая вкладка чата', 'Ctrl Tab'],
  ]},
  { group: 'Контекст', rows: [
    ['Добавить выделение в контекст', 'Ctrl Enter'],
    ['Добавить слой текущего объекта', 'Ctrl Shift L'],
    ['Сбросить контекст', 'Ctrl Shift Del'],
  ]},
  { group: 'Действия ИИ', rows: [
    ['Принять предложение', 'Ctrl Enter'],
    ['Принять по шагам', 'Ctrl Shift Enter'],
    ['Отклонить предложение', 'Ctrl Del'],
    ['Откатить последнее действие ИИ', 'Ctrl Z'],
    ['Открыть генератор LISP', 'Ctrl L'],
    ['Запустить аудит чертежа', 'Ctrl Shift A'],
  ]},
  { group: 'Палитра', rows: [
    ['Цикл по предложениям', '↑ ↓'],
    ['Предпросмотр без применения', 'Shift Enter'],
    ['Переключить режим', 'Tab'],
    ['Закрыть', 'Esc'],
  ]},
]

export function ShortcutsPage() {
  return (
    <>
      <SetHead title="Горячие клавиши" sub="Любую комбинацию можно перенастроить. Конфликты подсвечиваются." />
      <div style={{ background: C.panel, border: `1px solid ${C.border}`, borderRadius: 6, padding: '8px 12px', display: 'flex', alignItems: 'center', gap: 10, marginBottom: 16 }}>
        <span style={{ color: C.fgFaint, fontSize: 12.5 }}>Поиск по действию или клавише…</span>
      </div>
      {SHORTCUTS.map(g => (
        <div key={g.group}>
          <SetGroupHeader>{g.group}</SetGroupHeader>
          <div>
            {g.rows.map(([label, keys], i) => (
              <div key={label} style={{
                display: 'flex', alignItems: 'center', gap: 16, padding: '8px 0',
                borderBottom: i < g.rows.length - 1 ? `1px solid ${C.borderSoft}` : 'none',
              }}>
                <span style={{ flex: 1, fontSize: 13, color: C.fg }}>{label}</span>
                <div style={{ display: 'flex', gap: 4 }}>
                  {keys.split(' ').map((k, j) => (
                    <span key={j} style={{ fontFamily: C.mono, fontSize: 11, color: C.fg, background: C.panelAlt, border: `1px solid ${C.border}`, padding: '1px 6px', borderRadius: 3 }}>{k}</span>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      ))}
    </>
  )
}
