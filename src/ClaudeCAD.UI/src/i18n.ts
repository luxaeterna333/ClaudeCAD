import { useSettingsStore } from './store/settings'

type Lang = 'ru' | 'en'

/**
 * Простой словарь переводов для UI-надписей.
 * Использование: `const t = useT(); <button>{t.send}</button>`.
 */
const STRINGS = {
  ru: {
    // Sidebar
    appName: 'ClaudeCAD',
    commandPalette: 'Командная палитра (Ctrl+K)',
    layerManager: 'Менеджер слоёв',
    settings: 'Настройки',
    newChat: 'Новый чат',
    newChatTitle: 'Новый чат',

    // Composer
    askAnything: 'Спросите что угодно…',
    describeImage: 'Опишите что распознать…',
    attachImage: 'Прикрепить изображение',
    selection: 'Выделение',
    thinking: 'Размышления',
    autoMode: 'Авто-режим',
    verify: 'Перепроверка',
    stop: 'Остановить генерацию',
    send: 'Отправить (Enter)',
    processingPhoto: 'Обрабатываю фото…',
    remove: 'Удалить',
    enterHint: 'Enter — отправить, Shift+Enter — новая строка',

    // Chat
    connectingToClaude: 'Подключение к Claude…',
    thinkingShort: 'Думает…',
    showThinking: 'Показать размышления',
    emptyState1: 'Спросите что угодно о чертеже.',
    emptyState2Prefix: 'Используйте ',
    emptyState2Suffix: ' для работы с выделением.',

    // DiffCard
    lispScript: 'AutoLISP скрипт',
    linesLabel: 'строк',
    previewOnly: 'только предпросмотр',
    execute: '▶ Выполнить в чертеже',
    acceptAll: 'Принять все',
    reject: 'Отклонить',
    lispBelow: '↓ AutoLISP скрипт ниже',
    whatToDo: '💡 Что делать: ',

    // Errors
    unknownError: 'Неизвестная ошибка',
  },
  en: {
    appName: 'ClaudeCAD',
    commandPalette: 'Command palette (Ctrl+K)',
    layerManager: 'Layer manager',
    settings: 'Settings',
    newChat: 'New chat',
    newChatTitle: 'New chat',

    askAnything: 'Ask anything…',
    describeImage: 'Describe what to recognize…',
    attachImage: 'Attach image',
    selection: 'Selection',
    thinking: 'Thinking',
    autoMode: 'Auto-mode',
    verify: 'Double-check',
    stop: 'Stop generation',
    send: 'Send (Enter)',
    processingPhoto: 'Processing photo…',
    remove: 'Remove',
    enterHint: 'Enter — send, Shift+Enter — newline',

    connectingToClaude: 'Connecting to Claude…',
    thinkingShort: 'Thinking…',
    showThinking: 'Show reasoning',
    emptyState1: 'Ask anything about the drawing.',
    emptyState2Prefix: 'Use ',
    emptyState2Suffix: ' to work with the selection.',

    lispScript: 'AutoLISP script',
    linesLabel: 'lines',
    previewOnly: 'preview only',
    execute: '▶ Execute in drawing',
    acceptAll: 'Accept all',
    reject: 'Reject',
    lispBelow: '↓ AutoLISP script below',
    whatToDo: '💡 What to do: ',

    unknownError: 'Unknown error',
  },
}

export type Strings = typeof STRINGS['ru']

/** Хук: возвращает строки текущего языка. Реактивно обновляется при смене языка. */
export function useT(): Strings {
  const lang = useSettingsStore(s => s.settings.language)
  return STRINGS[lang as Lang] ?? STRINGS.ru
}

/** Не-реактивная функция — для использования вне React-компонентов. */
export function getT(): Strings {
  const lang = useSettingsStore.getState().settings.language
  return STRINGS[lang as Lang] ?? STRINGS.ru
}
