import { create } from 'zustand'

/**
 * Хранилище пользовательских шрифтов. Загружает .ttf/.otf/.woff/.woff2 через FontFace API,
 * сохраняет в localStorage как base64 (выдерживает перезагрузки), и применяет к UI
 * через CSS-переменную `--c-sans-custom` на :root.
 */

export interface UserFont {
  id: string
  family: string
  /** data URL шрифта (data:font/...;base64,...) — переживает перезагрузку */
  dataUrl: string
}

const STORAGE_KEY = 'claudecad.userFonts.v1'
const ACTIVE_KEY = 'claudecad.activeFont.v1'

interface FontsState {
  fonts: UserFont[]
  /** id активного шрифта или null = системный по умолчанию */
  activeId: string | null
  load: () => Promise<void>
  add: (file: File) => Promise<UserFont | null>
  remove: (id: string) => void
  setActive: (id: string | null) => void
}

function loadFromStorage(): UserFont[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    return raw ? JSON.parse(raw) : []
  } catch { return [] }
}

function saveToStorage(fonts: UserFont[]) {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(fonts)) } catch {}
}

/** Регистрирует шрифт через FontFace API → доступен в CSS. */
async function registerFont(font: UserFont): Promise<boolean> {
  try {
    const ff = new FontFace(font.family, `url(${font.dataUrl})`)
    await ff.load()
    ;(document as any).fonts.add(ff)
    return true
  } catch (e) {
    console.error('[fonts] не удалось загрузить:', font.family, e)
    return false
  }
}

/** Применяет шрифт к UI через CSS-переменную. */
function applyActiveFont(family: string | null) {
  const root = document.documentElement
  if (family) {
    root.style.setProperty(
      '--c-sans-custom',
      `"${family}", Inter, ui-sans-serif, system-ui, sans-serif`,
    )
  } else {
    root.style.removeProperty('--c-sans-custom')
  }
}

export const useFontsStore = create<FontsState>((set, get) => ({
  fonts: [],
  activeId: null,

  async load() {
    const fonts = loadFromStorage()
    const activeId = localStorage.getItem(ACTIVE_KEY)
    set({ fonts, activeId })
    // Регистрируем все ранее загруженные шрифты в браузере
    for (const f of fonts) await registerFont(f)
    // Применяем активный
    const active = fonts.find(f => f.id === activeId)
    applyActiveFont(active?.family ?? null)
  },

  async add(file) {
    if (!/\.(ttf|otf|woff2?)$/i.test(file.name)) {
      console.warn('[fonts] неподдерживаемый формат:', file.name)
      return null
    }
    if (file.size > 5 * 1024 * 1024) {
      console.warn('[fonts] файл больше 5МБ, не сохраняем')
      return null
    }

    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader()
      reader.onload = () => resolve(reader.result as string)
      reader.onerror = () => reject(reader.error)
      reader.readAsDataURL(file)
    })

    // Имя семейства = имя файла без расширения
    const family = file.name.replace(/\.(ttf|otf|woff2?)$/i, '').replace(/[^\w-]/g, '_')
    const font: UserFont = { id: crypto.randomUUID(), family, dataUrl }
    const ok = await registerFont(font)
    if (!ok) return null

    set(state => {
      const fonts = [...state.fonts, font]
      saveToStorage(fonts)
      return { fonts }
    })
    return font
  },

  remove(id) {
    set(state => {
      const fonts = state.fonts.filter(f => f.id !== id)
      saveToStorage(fonts)
      // если удалили активный → сбрасываем
      let activeId = state.activeId
      if (activeId === id) {
        activeId = null
        localStorage.removeItem(ACTIVE_KEY)
        applyActiveFont(null)
      }
      return { fonts, activeId }
    })
  },

  setActive(id) {
    const state = get()
    if (id === null) {
      localStorage.removeItem(ACTIVE_KEY)
      applyActiveFont(null)
    } else {
      const font = state.fonts.find(f => f.id === id)
      if (!font) return
      localStorage.setItem(ACTIVE_KEY, id)
      applyActiveFont(font.family)
    }
    set({ activeId: id })
  },
}))
