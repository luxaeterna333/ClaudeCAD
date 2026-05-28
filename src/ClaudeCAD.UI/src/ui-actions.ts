import { useChatStore } from './store/chat'
import { useSettingsStore } from './store/settings'

/**
 * Парсер и исполнитель ```ui ... ``` блоков из ответов Claude.
 * Позволяет Claude напрямую управлять UI плагина — открывать настройки,
 * переключать модель/тему/язык, тогглить чипы и т.д.
 */

export interface UiAction {
  action: string
  params: Record<string, string>
}

/**
 * Извлекает ВСЕ ```ui ... ``` блоки из текста.
 * Каждый блок = одно UI-действие. Claude может выдать несколько подряд.
 */
export function extractUiActions(text: string): UiAction[] {
  const result: UiAction[] = []
  const re = /```ui\s*\n([\s\S]*?)```/gi
  let m: RegExpExecArray | null
  while ((m = re.exec(text)) !== null) {
    const body = m[1]
    const lines = body.split('\n').map(l => l.trim()).filter(l => l)
    const params: Record<string, string> = {}
    let action = ''
    for (const line of lines) {
      const kv = line.match(/^(\w+):\s*(.+)$/)
      if (!kv) continue
      const [, key, value] = kv
      if (key === 'action') action = value.trim()
      else params[key] = value.trim()
    }
    if (action) result.push({ action, params })
  }
  return result
}

/**
 * Реестр UI-действий: name → (params) → side effect.
 * Каждое действие имеет описание (для логов) и handler.
 * Защита от произвольных команд: исполняем только то что в whitelist.
 */
type ActionHandler = (params: Record<string, string>, ctx: ActionContext) => string

interface ActionContext {
  setView: (view: 'chat' | 'layers' | 'settings') => void
  setSettingsPage: (page: string) => void
  setPaletteOpen: (open: boolean) => void
}

const HANDLERS: Record<string, ActionHandler> = {
  openSettings(p, ctx) {
    ctx.setView('settings')
    if (p.page) ctx.setSettingsPage(p.page)
    return `Открыты настройки${p.page ? ' → ' + p.page : ''}`
  },

  closeSettings(_, ctx) {
    ctx.setView('chat')
    return 'Настройки закрыты'
  },

  openLayers(_, ctx) {
    ctx.setView('layers')
    return 'Открыт менеджер слоёв'
  },

  openCommandPalette(_, ctx) {
    ctx.setPaletteOpen(true)
    return 'Открыта командная палитра'
  },

  newChat() {
    const id = useChatStore.getState().createThread()
    return `Создан новый чат (${id.substring(0, 8)})`
  },

  switchModel(p) {
    if (!p.model) return 'Не указана модель'
    const allowed = ['claude-opus-4-7', 'claude-sonnet-4-6', 'claude-haiku-4-5-20251001']
    if (!allowed.includes(p.model)) return `Модель «${p.model}» недоступна`
    useSettingsStore.getState().update({ model: p.model })
    useSettingsStore.getState().save()
    return `Модель → ${p.model}`
  },

  setTheme(p) {
    if (!['dark', 'light', 'auto'].includes(p.theme)) return `Неизвестная тема: ${p.theme}`
    useSettingsStore.getState().update({ theme: p.theme as any })
    useSettingsStore.getState().save()
    return `Тема → ${p.theme}`
  },

  setLanguage(p) {
    if (!['ru', 'en'].includes(p.language)) return `Неизвестный язык: ${p.language}`
    useSettingsStore.getState().update({ language: p.language as any })
    useSettingsStore.getState().save()
    return `Язык → ${p.language}`
  },

  toggleThinking(p) {
    const v = p.value === 'true' || p.value === '1' || p.value === 'on'
    useChatStore.getState().setUseThinking(v)
    return `Размышления → ${v ? 'вкл' : 'выкл'}`
  },

  toggleAutoApply(p) {
    const v = p.value === 'true' || p.value === '1' || p.value === 'on'
    useChatStore.getState().setAutoApply(v)
    return `Авто-режим → ${v ? 'вкл' : 'выкл'}`
  },

  toggleVerify(p) {
    const v = p.value === 'true' || p.value === '1' || p.value === 'on'
    useChatStore.getState().setVerify(v)
    return `Перепроверка → ${v ? 'вкл' : 'выкл'}`
  },

  setSoundOnReady(p) {
    const v = p.value === 'true' || p.value === '1' || p.value === 'on'
    useSettingsStore.getState().update({ soundOnReady: v })
    useSettingsStore.getState().save()
    return `Звук готовности → ${v ? 'вкл' : 'выкл'}`
  },
}

/**
 * Выполняет одно UI-действие. Возвращает читаемое описание результата
 * (для отображения в чате) или null если действие неизвестно.
 */
export function executeUiAction(action: UiAction, ctx: ActionContext): string | null {
  const handler = HANDLERS[action.action]
  if (!handler) {
    console.warn(`[ui-actions] Unknown action: ${action.action}`)
    return null
  }
  try {
    return handler(action.params, ctx)
  } catch (e) {
    console.error(`[ui-actions] Failed to execute ${action.action}:`, e)
    return null
  }
}

/** Выполняет все UI-действия найденные в тексте, возвращает список описаний результатов. */
export function executeAllUiActions(text: string, ctx: ActionContext): string[] {
  const actions = extractUiActions(text)
  const results: string[] = []
  for (const a of actions) {
    const r = executeUiAction(a, ctx)
    if (r) results.push(r)
  }
  return results
}
