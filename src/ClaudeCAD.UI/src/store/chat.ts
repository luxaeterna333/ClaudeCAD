import { create } from 'zustand'
import { ipc, IpcMessageType } from '@/bridge/ipc'
import { useSettingsStore } from './settings'

export interface ImageAttachment {
  /** base64 без префикса data:...;base64, */
  data: string
  /** image/png, image/jpeg, image/gif, image/webp */
  mediaType: string
  /**
   * data URL ОРИГИНАЛЬНОГО изображения пользователя для отображения в UI.
   * Установлен только на ПЕРВОЙ attachment-у каждой группы видов (multi-view).
   * У остальных видов поле undefined — UI их не показывает, но они уходят в API.
   */
  preview?: string
}

/**
 * Короткий приятный бип через Web Audio. Срабатывает когда Claude закончил ответ
 * и в настройках включено `soundOnReady`. Не требует mp3-файла или autoplay-permission.
 */
function playReadyBeep() {
  try {
    const Ctor = (window.AudioContext || (window as any).webkitAudioContext)
    if (!Ctor) return
    const ctx = new Ctor()
    const now = ctx.currentTime
    // Два коротких тона — «динь-дон»
    const beep = (freq: number, start: number, dur: number) => {
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      osc.frequency.value = freq
      osc.type = 'sine'
      gain.gain.setValueAtTime(0.0001, now + start)
      gain.gain.exponentialRampToValueAtTime(0.15, now + start + 0.015)
      gain.gain.exponentialRampToValueAtTime(0.0001, now + start + dur)
      osc.connect(gain)
      gain.connect(ctx.destination)
      osc.start(now + start)
      osc.stop(now + start + dur + 0.05)
    }
    beep(880, 0, 0.12)
    beep(1320, 0.12, 0.18)
    // Закрываем context спустя секунду чтобы освободить ресурсы
    setTimeout(() => { try { ctx.close() } catch {} }, 1000)
  } catch {}
}

export interface Message {
  id: string
  role: 'user' | 'assistant'
  content: string
  thinking?: string
  createdAt: number
  isStreaming?: boolean
  diff?: DiffPayload | null
  error?: ChatError | null
  /** Прикреплённые изображения (только для user-сообщений) */
  images?: ImageAttachment[]
}

export interface ChatError {
  code: string
  title: string
  detail?: string
  hint?: string
}

export interface DiffPayload {
  additions: string[]
  deletions: string[]
  lispCode?: string
  description: string
}

export interface Thread {
  id: string
  title: string
  createdAt: number
  drawingName?: string
}

interface ChatState {
  threads: Thread[]
  activeThreadId: string | null
  messages: Record<string, Message[]>
  isStreaming: boolean
  useThinking: boolean
  /** true после первого успешного ответа — убирает «Подключение к Claude…» */
  pluginConnected: boolean
  /** Авто-режим: выполнять LISP в чертеже сразу после ответа Claude, без кнопки */
  autoApply: boolean
  /** Перепроверка: после первого ответа Claude получает свой LISP+картинку и исправляет пропуски (×2 стоимость) */
  verify: boolean

  createThread: (title?: string) => string
  setActiveThread: (id: string) => void
  sendMessage: (content: string, includeSelection?: boolean, images?: ImageAttachment[]) => void
  cancelStream: () => void
  setUseThinking: (v: boolean) => void
  setAutoApply: (v: boolean) => void
  setVerify: (v: boolean) => void
  acceptDiff: (msgId: string) => void
  rejectDiff: (msgId: string) => void
  deleteThread: (id: string) => void
}

const DEFAULT_THREAD: Thread = {
  id: 'default',
  title: 'Новый чат',
  createdAt: Date.now(),
}

const PERSIST_KEY = 'claudecad.chat.history.v1'
/** Максимум сохранённых сообщений на тред — больше переполнит localStorage */
const MAX_PERSISTED_PER_THREAD = 100

interface PersistedState {
  threads: Thread[]
  activeThreadId: string | null
  messages: Record<string, Message[]>
}

/**
 * Сохраняет threads/messages в localStorage с урезанием:
 *   • Картинки НЕ сохраняем (большой объём данных, не влезают в 5МБ-лимит localStorage)
 *   • Diff'ы тоже не сохраняем — после перезагрузки исполнять не имеет смысла
 *   • Только последние N сообщений на тред
 *   • Stripped contents = только role + content + thinking (без data URLs)
 */
function persistChatState(threads: Thread[], activeThreadId: string | null, messages: Record<string, Message[]>) {
  try {
    const stripped: Record<string, Message[]> = {}
    for (const [tid, msgs] of Object.entries(messages)) {
      stripped[tid] = msgs.slice(-MAX_PERSISTED_PER_THREAD).map(m => ({
        id: m.id,
        role: m.role,
        content: m.content,
        thinking: m.thinking,
        createdAt: m.createdAt,
        // НЕ сохраняем: isStreaming, diff, error, images (большие data URLs)
      }))
    }
    const state: PersistedState = { threads, activeThreadId, messages: stripped }
    localStorage.setItem(PERSIST_KEY, JSON.stringify(state))
  } catch (e) {
    // localStorage может быть переполнен — игнорируем, не критично
    console.warn('[chat] persist failed:', e)
  }
}

function loadPersistedState(): PersistedState | null {
  try {
    const raw = localStorage.getItem(PERSIST_KEY)
    if (!raw) return null
    const state = JSON.parse(raw) as PersistedState
    // Sanity-check структуру
    if (!Array.isArray(state.threads) || typeof state.messages !== 'object') return null
    return state
  } catch { return null }
}

// ─── Парсинг LISP из ответа Claude ───────────────────────────────────────────

/**
 * Превращает первое сообщение пользователя в краткое название чата.
 * Берёт первые 35 символов, обрезает по границе слова, добавляет … если обрезано.
 * Имитирует поведение Claude.ai/ChatGPT — заголовки коротко передают суть.
 */
function smartTitleFromMessage(content: string): string {
  const cleaned = content.trim().replace(/\s+/g, ' ')
  if (cleaned.length <= 35) return cleaned
  const cut = cleaned.substring(0, 35)
  const lastSpace = cut.lastIndexOf(' ')
  // Обрезаем по слову если оно близко к концу, иначе режем жёстко
  const trimmed = lastSpace > 18 ? cut.substring(0, lastSpace) : cut.trimEnd()
  return trimmed + '…'
}

function extractLisp(text: string): string | null {
  // ищем ```lisp, ```autolisp или просто ```lsp блок
  const m = text.match(/```(?:lisp|autolisp|lsp)\s*\n([\s\S]*?)```/i)
  return m ? m[1].trim() : null
}

function buildDiffPayload(lispCode: string): DiffPayload {
  const lines = lispCode
    .split('\n')
    .map(l => l.trimEnd())
    .filter(l => l.length > 0)
  return {
    additions: lines,
    deletions: [],
    lispCode,
    description: 'AutoLISP скрипт',
  }
}

// ─── Store ────────────────────────────────────────────────────────────────────

export const useChatStore = create<ChatState>((set, get) => {
  let streamingMsgId: string | null = null
  let streamingThreadId: string | null = null

  // Watchdog: если за 6 минут не пришло НИ ОДНОГО чанка/события — стрим точно мёртв.
  // Это последний рубеж защиты от «UI завис»: бэкенд может тихо умереть из-за
  // proxy/network проблем, и без watchdog мы остались бы с isStreaming=true навсегда.
  const WATCHDOG_MS = 6 * 60 * 1000
  let watchdogTimer: number | null = null
  let watchdogLastActivity = 0
  function bumpWatchdog() {
    watchdogLastActivity = Date.now()
    if (watchdogTimer !== null) window.clearTimeout(watchdogTimer)
    watchdogTimer = window.setTimeout(() => {
      // Если за всё это время ничего не пришло — отменяем
      if (streamingMsgId === null) return  // уже завершилось — ОК
      const idle = Date.now() - watchdogLastActivity
      if (idle < WATCHDOG_MS) return  // активность была — переставим
      // Стрим мёртв → отменяем + показываем ошибку
      console.warn('[chat] watchdog: 6 минут без активности, отменяю стрим')
      const tid = streamingThreadId
      const mid = streamingMsgId
      streamingMsgId = null
      streamingThreadId = null
      charBuffer = ''
      try { ipc.send({ type: IpcMessageType.CancelStream }) } catch {}
      if (tid && mid) {
        useChatStore.setState(state => ({
          isStreaming: false,
          messages: {
            ...state.messages,
            [tid]: (state.messages[tid] ?? []).map(m =>
              m.id === mid
                ? { ...m, isStreaming: false, error: {
                    code: 'StreamStalled',
                    title: 'Слишком долго без ответа',
                    detail: 'За 6 минут не пришло ни одного фрагмента ответа.',
                    hint: 'Прокси/сеть скорее всего разорвали соединение. Попробуй снова.',
                  } }
                : m
            ),
          },
        }))
      }
    }, WATCHDOG_MS)
  }
  function stopWatchdog() {
    if (watchdogTimer !== null) {
      window.clearTimeout(watchdogTimer)
      watchdogTimer = null
    }
  }

  // ─── Плавная анимация печати ───────────────────────────────────────────────
  // Чанки от Claude приходят неровно. Накапливаем в буфер и выдаём в стор
  // фиксированными порциями раз в 33мс ≈ 30fps. По 10 символов за тик
  // = тоже ~300 симв/сек как раньше, но в 2× меньше re-render'ов React.
  // Это убирает фриз UI во время длинного стрима.
  let charBuffer = ''
  let typewriterTimer: number | null = null

  function tickTypewriter() {
    if (charBuffer.length === 0) {
      // Буфер пуст — если стрим завершён, останавливаемся
      if (!streamingMsgId) {
        typewriterTimer = null
        return
      }
      // Иначе ждём ещё чанков
      typewriterTimer = window.setTimeout(tickTypewriter, 33)
      return
    }

    // 10 симв × 30fps = 300 симв/сек — та же скорость, в 2× меньше нагрузки.
    // При большом буфере (пришёл большой чанк целиком) выдаём больше за тик.
    const chunkSize = Math.min(charBuffer.length, Math.max(10, Math.floor(charBuffer.length / 5)))
    const piece = charBuffer.slice(0, chunkSize)
    charBuffer = charBuffer.slice(chunkSize)

    const tid = streamingThreadId
    const mid = streamingMsgId
    if (tid && mid) {
      set(state => ({
        pluginConnected: true,
        messages: {
          ...state.messages,
          [tid]: (state.messages[tid] ?? []).map(m =>
            m.id === mid ? { ...m, content: m.content + piece } : m
          ),
        },
      }))
    }

    typewriterTimer = window.setTimeout(tickTypewriter, 33)
  }

  function flushBufferInstantly() {
    if (charBuffer.length === 0 || !streamingThreadId || !streamingMsgId) return
    const remaining = charBuffer
    charBuffer = ''
    const tid = streamingThreadId
    const mid = streamingMsgId
    set(state => ({
      messages: {
        ...state.messages,
        [tid]: (state.messages[tid] ?? []).map(m =>
          m.id === mid ? { ...m, content: m.content + remaining } : m
        ),
      },
    }))
  }

  ipc.on(IpcMessageType.AiChunk, (msg) => {
    if (!streamingMsgId || !streamingThreadId) return
    bumpWatchdog()
    // Любой входящий сигнал от backend → плагин точно «подключен».
    // Это убирает «Подключение к Claude…» сразу как пришёл первый чанк, даже
    // если он пустой (Claude иногда шлёт пустые ping-чанки во время thinking).
    if (!get().pluginConnected) set({ pluginConnected: true })
    charBuffer += (msg.payload ?? '')
    if (typewriterTimer === null) tickTypewriter()
  })

  ipc.on(IpcMessageType.AiThinkingChunk, (msg) => {
    if (!streamingMsgId || !streamingThreadId) return
    bumpWatchdog()
    // ВАЖНО: thinking события тоже сигнал что плагин жив. Без этой строки
    // на Opus 4.7 с adaptive thinking «Подключение к Claude…» висело пока
    // Claude не выдал первый видимый текст (могло быть 60-90 секунд).
    const payload = msg.payload ?? ''
    set(state => ({
      pluginConnected: true,
      messages: {
        ...state.messages,
        [streamingThreadId!]: (state.messages[streamingThreadId!] ?? []).map(m =>
          m.id === streamingMsgId
            // Только если payload не пуст — добавляем в thinking-блок.
            // Пустые thinking-чанки используем только для «keep-alive» сигнала.
            ? (payload ? { ...m, thinking: (m.thinking ?? '') + payload } : m)
            : m
        ),
      },
    }))
  })

  ipc.on(IpcMessageType.AiDone, (msg) => {
    if (!streamingMsgId || !streamingThreadId) return

    // Допечатываем остаток буфера мгновенно — не заставляем пользователя ждать
    flushBufferInstantly()

    const fullText = msg.payload ?? ''
    const lispCode = extractLisp(fullText)
    const finishedMsgId = streamingMsgId
    const finishedThreadId = streamingThreadId

    set(state => ({
      isStreaming: false,
      pluginConnected: true,
      messages: {
        ...state.messages,
        [finishedThreadId]: (state.messages[finishedThreadId] ?? []).map(m =>
          m.id === finishedMsgId
            ? {
                ...m,
                isStreaming: false,
                diff: lispCode ? buildDiffPayload(lispCode) : null,
              }
            : m
        ),
      },
    }))

    // Авто-режим: если включён и есть LISP — сразу выполняем без подтверждения.
    const { autoApply, acceptDiff } = get()
    if (autoApply && lispCode) {
      // Микро-задержка чтобы UI успел отрисовать DiffCard перед его удалением
      setTimeout(() => acceptDiff(finishedMsgId), 250)
    }

    // Звуковое уведомление готовности — если включено в настройках
    if (useSettingsStore.getState().settings.soundOnReady) {
      playReadyBeep()
    }

    streamingMsgId = null
    streamingThreadId = null
    stopWatchdog()
  })

  ipc.on(IpcMessageType.AiError, (msg) => {
    if (!streamingMsgId || !streamingThreadId) return
    stopWatchdog()

    let err: ChatError
    try {
      const parsed = JSON.parse(msg.payload ?? '{}')
      err = {
        code: parsed.code ?? 'Unknown',
        title: parsed.title ?? 'Неизвестная ошибка',
        detail: parsed.detail,
        hint: parsed.hint,
      }
    } catch {
      err = { code: 'Unknown', title: msg.payload ?? 'Неизвестная ошибка' }
    }

    set(state => ({
      isStreaming: false,
      messages: {
        ...state.messages,
        [streamingThreadId!]: (state.messages[streamingThreadId!] ?? []).map(m =>
          m.id === streamingMsgId
            ? { ...m, isStreaming: false, error: err }
            : m
        ),
      },
    }))
    streamingMsgId = null
    streamingThreadId = null
  })

  // Восстанавливаем threads/messages из localStorage (текст без картинок)
  const persisted = loadPersistedState()

  return {
    threads: persisted?.threads ?? [DEFAULT_THREAD],
    activeThreadId: persisted?.activeThreadId ?? 'default',
    messages: persisted?.messages ?? { default: [] },
    isStreaming: false,
    useThinking: false,
    pluginConnected: false,
    autoApply: false,
    verify: false,

    createThread(title = 'Новый чат') {
      const id = crypto.randomUUID()
      set(state => ({
        threads: [{ id, title, createdAt: Date.now() }, ...state.threads],
        messages: { ...state.messages, [id]: [] },
        activeThreadId: id,
      }))
      return id
    },

    setActiveThread(id) {
      set({ activeThreadId: id })
    },

    cancelStream() {
      if (!streamingMsgId || !streamingThreadId) return
      ipc.send({ type: IpcMessageType.CancelStream })
      stopWatchdog()
      // Очищаем буфер печати — продолжать анимацию незачем
      charBuffer = ''
      const tid = streamingThreadId
      const mid = streamingMsgId
      streamingMsgId = null
      streamingThreadId = null
      set(state => ({
        isStreaming: false,
        messages: {
          ...state.messages,
          [tid]: (state.messages[tid] ?? []).map(m =>
            m.id === mid ? { ...m, isStreaming: false } : m
          ),
        },
      }))
    },

    setUseThinking(v) {
      set({ useThinking: v })
    },

    setAutoApply(v) {
      set({ autoApply: v })
    },

    setVerify(v) {
      set({ verify: v })
    },

    sendMessage(content, includeSelection = true, images = []) {
      const state = get()

      // Валидируем активный тред: после удаления он может быть null или указывать
      // на несуществующий. Без этой проверки сообщение уходит в орфан-ключ
      // и теряется → отсюда баг «первое сообщение не отвечает».
      let threadId = state.activeThreadId
      const threadExists = threadId && state.threads.some(t => t.id === threadId)
      if (!threadId || !threadExists) {
        // Берём первый существующий или создаём новый default
        threadId = state.threads[0]?.id ?? 'default'
        set(s => ({
          activeThreadId: threadId!,
          // Гарантируем что messages для этого треда существует
          messages: s.messages[threadId!] ? s.messages : { ...s.messages, [threadId!]: [] },
          // Если threads пустой — создаём default
          threads: s.threads.length > 0 ? s.threads : [{ id: 'default', title: 'Новый чат', createdAt: Date.now() }],
        }))
      }

      // Если уже идёт стрим — отменяем перед отправкой нового (иначе ответы перепутаются)
      if (streamingMsgId !== null && streamingThreadId !== null) {
        try { ipc.send({ type: IpcMessageType.CancelStream }) } catch {}
        streamingMsgId = null
        streamingThreadId = null
        charBuffer = ''
      }

      const userMsg: Message = {
        id: crypto.randomUUID(),
        role: 'user',
        content,
        createdAt: Date.now(),
        images: images.length > 0 ? images : undefined,
      }
      const aiMsgId = crypto.randomUUID()
      const aiMsg: Message = {
        id: aiMsgId,
        role: 'assistant',
        content: '',
        createdAt: Date.now(),
        isStreaming: true,
      }

      streamingMsgId = aiMsgId
      streamingThreadId = threadId
      bumpWatchdog()  // запуск watchdog таймера

      // Авто-название чата: если в треде это ПЕРВОЕ сообщение и название по умолчанию
      // («Новый чат»), берём краткую суть из текста пользователя.
      // Если есть только картинка без текста — называем «Анализ изображения».
      const existing = get().messages[threadId] ?? []
      const isFirstUserMessage = existing.length === 0 ||
        existing.every(m => m.role === 'assistant')
      const currentThread = get().threads.find(t => t.id === threadId)
      const isDefaultTitle = currentThread?.title === 'Новый чат' || currentThread?.title === 'New chat'

      let newTitle: string | null = null
      if (isFirstUserMessage && isDefaultTitle) {
        if (content.trim()) {
          newTitle = smartTitleFromMessage(content)
        } else if (images.length > 0) {
          newTitle = 'Анализ изображения'
        }
      }

      set(state => ({
        isStreaming: true,
        messages: {
          ...state.messages,
          [threadId]: [...(state.messages[threadId] ?? []), userMsg, aiMsg],
        },
        threads: newTitle
          ? state.threads.map(t => t.id === threadId ? { ...t, title: newTitle! } : t)
          : state.threads,
      }))

      // Отправляем последние 200 сообщений как историю. В историю включаем превью
      // картинок (overview, i.e. первое из 5 для каждой группы multi-view) для
      // ПОСЛЕДНИХ N user-ходов с фото — Claude помнит что показывали раньше.
      // Все 5 видов из истории слать слишком дорого (5 × 5 × N МБ → 413).
      const MAX_IMAGE_TURNS_IN_HISTORY = 5

      const recent = (get().messages[threadId] ?? [])
        .filter(m => !m.isStreaming && m.id !== aiMsgId && m.id !== userMsg.id)
        .slice(-200)

      // Отбираем индексы последних N user-сообщений с картинками
      const imageHistoryIdxs = new Set<number>()
      for (let i = recent.length - 1; i >= 0 && imageHistoryIdxs.size < MAX_IMAGE_TURNS_IN_HISTORY; i--) {
        if (recent[i].role === 'user' && recent[i].images && recent[i].images!.length > 0) {
          imageHistoryIdxs.add(i)
        }
      }

      const history = recent.map((m, i) => {
        const base = { role: m.role, content: m.content }
        if (!imageHistoryIdxs.has(i)) return base
        // Только overview (каждое 5-е, начиная с 0) — структуру Claude увидит,
        // детали он уже описал в своём предыдущем ответе.
        const overviews = (m.images ?? []).filter((_, idx) => idx % 5 === 0)
        if (overviews.length === 0) return base
        return {
          ...base,
          images: overviews.map(({ data, mediaType }) => ({ data, mediaType })),
        }
      })

      ipc.send({
        type: IpcMessageType.ChatMessage,
        payload: JSON.stringify({
          threadId,
          content,
          includeSelection,
          useThinking: state.useThinking,
          verify: state.verify,
          history,
          // Backend ждёт массив { data, mediaType } — preview оставляем в UI
          images: images.map(({ data, mediaType }) => ({ data, mediaType })),
        }),
      })
    },

    acceptDiff(msgId) {
      const state = get()
      const threadId = state.activeThreadId
      if (!threadId) return
      const msg = state.messages[threadId]?.find(m => m.id === msgId)
      if (!msg?.diff) return
      ipc.send({ type: IpcMessageType.AcceptDiff, payload: JSON.stringify(msg.diff) })
      // убираем карточку после отправки
      set(state => ({
        messages: {
          ...state.messages,
          [threadId]: state.messages[threadId].map(m =>
            m.id === msgId ? { ...m, diff: null } : m
          ),
        },
      }))
    },

    rejectDiff(msgId) {
      const state = get()
      const threadId = state.activeThreadId
      if (!threadId) return
      ipc.send({ type: IpcMessageType.RejectDiff, correlationId: msgId })
      set(state => ({
        messages: {
          ...state.messages,
          [threadId]: state.messages[threadId].map(m =>
            m.id === msgId ? { ...m, diff: null } : m
          ),
        },
      }))
    },

    deleteThread(id) {
      // Если удаляем тред в котором идёт стрим — отменяем его и чистим
      // module-level флаги, иначе следующее сообщение в новом чате не получит
      // ответ (handlers будут пытаться записать в удалённый тред).
      if (streamingThreadId === id) {
        try { ipc.send({ type: IpcMessageType.CancelStream }) } catch {}
        streamingMsgId = null
        streamingThreadId = null
        charBuffer = ''
        if (typewriterTimer !== null) {
          window.clearTimeout(typewriterTimer)
          typewriterTimer = null
        }
      }

      set(state => {
        const threads = state.threads.filter(t => t.id !== id)
        const messages = { ...state.messages }
        delete messages[id]

        // Гарантируем что ВСЕГДА есть хотя бы один тред — иначе UI ломается,
        // sendMessage отправляет в орфан-ключ "default" и сообщение теряется.
        if (threads.length === 0) {
          const newDefault: Thread = {
            id: 'default', title: 'Новый чат', createdAt: Date.now(),
          }
          return {
            threads: [newDefault],
            messages: { default: [] },
            activeThreadId: 'default',
            isStreaming: false,  // на всякий случай сбрасываем
          }
        }

        const activeThreadId =
          state.activeThreadId === id ? threads[0].id : state.activeThreadId
        return {
          threads, messages, activeThreadId,
          // Если удалили активный streaming-тред — сбрасываем флаг
          isStreaming: streamingThreadId === id ? false : state.isStreaming,
        }
      })
    },
  }
})

// ─── Дебаунсенный персист в localStorage ───────────────────────────────────────
// Подписываемся на изменения threads/messages/activeThreadId и пишем в localStorage.
// Дебаунс 500мс — не дёргаем диск на каждый символ во время стрима.
let _persistTimer: number | null = null
useChatStore.subscribe((state) => {
  if (_persistTimer !== null) window.clearTimeout(_persistTimer)
  _persistTimer = window.setTimeout(() => {
    persistChatState(state.threads, state.activeThreadId, state.messages)
    _persistTimer = null
  }, 500)
})
