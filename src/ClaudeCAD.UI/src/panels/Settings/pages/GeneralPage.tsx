import { useRef } from 'react'
import { SetHead, SetRow, SetGroupHeader, SetSegmented, Toggle, Select } from '../SettingsShell'
import { useSettingsStore } from '@/store/settings'
import { useFontsStore } from '@/store/fonts'
import { C } from '@/design-tokens'

export function GeneralPage() {
  const s = useSettingsStore(st => st.settings)
  const update = useSettingsStore(st => st.update)
  const save = useSettingsStore(st => st.save)
  const u = (patch: Parameters<typeof update>[0]) => { update(patch); save() }

  return (
    <>
      <SetHead title="Основные" sub="Внешний вид, расположение и поведение панели." />
      <SetRow title="Язык интерфейса" sub="Применяется ко всем меню и сообщениям ИИ"
        control={<Select value={s.language === 'ru' ? 'Русский' : 'English'} options={['Русский', 'English']} onChange={v => u({ language: v === 'Русский' ? 'ru' : 'en' })} />} />
      <SetRow title="Тема"
        control={<SetSegmented value={{ dark: 'Тёмная', light: 'Светлая', auto: 'Авто' }[s.theme]} options={['Тёмная', 'Светлая', 'Авто']} onChange={v => u({ theme: { 'Тёмная': 'dark', 'Светлая': 'light', 'Авто': 'auto' }[v] as typeof s.theme })} />} />
      <SetRow title="Плотность"
        control={<SetSegmented value={{ compact: 'Компактная', normal: 'Обычная', spacious: 'Просторная' }[s.density]} options={['Компактная', 'Обычная', 'Просторная']} onChange={v => u({ density: { 'Компактная': 'compact', 'Обычная': 'normal', 'Просторная': 'spacious' }[v] as typeof s.density })} />} />
      <SetRow title="Размер шрифта" sub="Базовый размер тела сообщений в чате"
        control={<Select value={`${s.fontSize} px`} options={['12 px', '13 px', '14 px', '15 px']} onChange={v => u({ fontSize: parseInt(v) })} />} />

      <SetGroupHeader>Пользовательские шрифты</SetGroupHeader>
      <FontUploadSection />

      <SetGroupHeader>Поведение</SetGroupHeader>
      <SetRow title="Запускать ClaudeCAD при открытии чертежа" sub="Автоматически загружать расширение для каждого .dwg"
        control={<Toggle on={s.autoShowOnOpen} onChange={v => u({ autoShowOnOpen: v })} />} />
      <SetRow title="Показывать всплывающие подсказки на выделении" sub="Маленькая плавающая панель появляется над выделенными объектами"
        control={<Toggle on={s.showSelectionPopup} onChange={v => u({ showSelectionPopup: v })} />} />
      <SetRow title="Звуковые уведомления при готовности ответа"
        control={<Toggle on={s.soundOnReady} onChange={v => u({ soundOnReady: v })} />} />
      <SetRow title="Сворачивать панель после применения изменений"
        control={<Toggle on={s.collapseAfterApply} onChange={v => u({ collapseAfterApply: v })} />} last />
    </>
  )
}

function FontUploadSection() {
  const fonts = useFontsStore(s => s.fonts)
  const activeId = useFontsStore(s => s.activeId)
  const add = useFontsStore(s => s.add)
  const remove = useFontsStore(s => s.remove)
  const setActive = useFontsStore(s => s.setActive)
  const inputRef = useRef<HTMLInputElement>(null)

  const onPick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? [])
    for (const f of files) await add(f)
    if (inputRef.current) inputRef.current.value = ''
  }

  return (
    <div style={{ padding: '14px 0', borderBottom: `1px solid ${C.borderSoft}` }}>
      <div style={{ fontSize: 13.5, color: C.fg, marginBottom: 8 }}>
        Загрузите .ttf / .otf / .woff / .woff2 — применится к интерфейсу
      </div>

      {/* Список загруженных */}
      {fonts.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4, marginBottom: 8 }}>
          <label
            style={{
              display: 'flex', alignItems: 'center', gap: 8, padding: '6px 8px',
              borderRadius: 5, cursor: 'pointer', background: activeId === null ? C.panelAlt : 'transparent',
              transition: 'background 0.12s',
            }}
          >
            <input
              type="radio"
              checked={activeId === null}
              onChange={() => setActive(null)}
              style={{ accentColor: C.accent }}
            />
            <span style={{ fontSize: 12.5, color: C.fg }}>Системный по умолчанию (Inter)</span>
          </label>
          {fonts.map(f => (
            <label
              key={f.id}
              style={{
                display: 'flex', alignItems: 'center', gap: 8, padding: '6px 8px',
                borderRadius: 5, cursor: 'pointer', background: activeId === f.id ? C.panelAlt : 'transparent',
                transition: 'background 0.12s',
              }}
            >
              <input
                type="radio"
                checked={activeId === f.id}
                onChange={() => setActive(f.id)}
                style={{ accentColor: C.accent }}
              />
              <span style={{
                fontSize: 12.5, color: C.fg, flex: 1,
                fontFamily: `"${f.family}", ${C.sans}`,  // preview в самом шрифте
              }}>
                {f.family}
              </span>
              <button
                onClick={(e) => { e.preventDefault(); remove(f.id) }}
                style={{
                  background: 'transparent', border: 'none', color: C.fgFaint,
                  cursor: 'pointer', fontSize: 12, padding: '2px 6px', borderRadius: 3,
                  transition: 'color 0.12s',
                }}
                onMouseEnter={e => { e.currentTarget.style.color = '#e06060' }}
                onMouseLeave={e => { e.currentTarget.style.color = C.fgFaint }}
                title="Удалить шрифт"
              >×</button>
            </label>
          ))}
        </div>
      )}

      {/* Кнопка загрузки */}
      <input
        ref={inputRef}
        type="file"
        accept=".ttf,.otf,.woff,.woff2"
        multiple
        onChange={onPick}
        style={{ display: 'none' }}
      />
      <button
        onClick={() => inputRef.current?.click()}
        style={{
          background: C.accent, color: '#fff', border: 'none', borderRadius: 6,
          padding: '6px 14px', fontSize: 12, fontFamily: C.sans, fontWeight: 500,
          cursor: 'pointer', transition: 'transform 0.12s, box-shadow 0.12s',
        }}
        onMouseEnter={e => {
          e.currentTarget.style.transform = 'translateY(-1px)'
          e.currentTarget.style.boxShadow = '0 2px 8px rgba(217,119,87,0.4)'
        }}
        onMouseLeave={e => {
          e.currentTarget.style.transform = 'translateY(0)'
          e.currentTarget.style.boxShadow = 'none'
        }}
      >
        + Загрузить шрифт
      </button>

      <div style={{ fontSize: 11, color: C.fgFaint, marginTop: 6, lineHeight: 1.5 }}>
        Шрифт хранится в браузере, до 5МБ. Сохраняется между запусками.
      </div>
    </div>
  )
}
