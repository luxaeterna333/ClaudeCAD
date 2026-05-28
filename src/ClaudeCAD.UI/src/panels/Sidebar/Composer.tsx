import { useState, useRef, useCallback, useEffect } from 'react'
import { C } from '@/design-tokens'
import { Icon } from '@/components/ui/Icon'
import { useChatStore, type ImageAttachment } from '@/store/chat'
import { useT } from '@/i18n'
import { ipc, IpcMessageType } from '@/bridge/ipc'

const MAX_IMAGE_BYTES = 15 * 1024 * 1024  // до пережатия
const ACCEPT_TYPES = 'image/png,image/jpeg,image/gif,image/webp'

// 9-view multi-scale split:
//   • 1 overview — общая композиция
//   • 4 квадранта 2×2 (1-й уровень zoom)
//   • 4 угловых deep-zoom-а внутри каждого квадранта (2-й уровень zoom)
//
// Multi-scale покрытие: каждая часть изображения видна в 3 масштабах —
// в overview (общая), в квадранте (средний zoom), в deep-zoom угла (глубокий zoom).
// Этого хватает для надёжной детализации, payload компактнее чем 19-view.
const TOTAL_VIEWS_PER_PHOTO = 1 + 4 + 4  // = 9
const OPTIMAL_DIM_OVERVIEW = 2576        // overview — нативный max Opus 4.7 vision
const OPTIMAL_DIM_TILE = 1280            // квадранты и deep-zoom'ы
const TILE_OVERLAP_PCT = 0.10
const DEEP_ZOOM_RATIO = 0.55
// Качество для технических чертежей с тонкими линиями:
// Overview: PNG (lossless) — тонкие пенсильные/чертёжные линии не размазываются
// Tiles: JPEG q=0.92 — детали хорошо передаются, размер разумный
const JPEG_QUALITY_TILE = 0.92
const JPEG_QUALITY_FALLBACK = 0.82
const JPEG_QUALITY_EMERGENCY = 0.70
const MIN_DIM_FOR_SPLIT = 1200
const MAX_TOTAL_BYTES = 4.5 * 1024 * 1024

// ─── Image enhancement utilities ─────────────────────────────────────────────

/**
 * Лёгкая авто-нормализация контраста: растягивает гистограмму так чтобы
 * 1% самых тёмных пикселей был чёрным, 1% самых светлых — белым.
 * Это резко улучшает читаемость низкоконтрастных фото (плохое освещение, тени).
 */
function autoStretchContrast(ctx: CanvasRenderingContext2D, w: number, h: number) {
  const img = ctx.getImageData(0, 0, w, h)
  const d = img.data
  const hist = new Uint32Array(256)
  // строим гистограмму по яркости
  for (let i = 0; i < d.length; i += 4) {
    const lum = (d[i] * 299 + d[i + 1] * 587 + d[i + 2] * 114) / 1000
    hist[lum | 0]++
  }
  const total = (d.length / 4) | 0
  const lowCut = total * 0.005  // 0.5% теней игнорим
  const highCut = total * 0.005
  let low = 0, high = 255, acc = 0
  for (let i = 0; i < 256; i++) { acc += hist[i]; if (acc >= lowCut) { low = i; break } }
  acc = 0
  for (let i = 255; i >= 0; i--) { acc += hist[i]; if (acc >= highCut) { high = i; break } }
  if (high - low < 20) return  // изображение уже норм, не трогаем

  const range = high - low
  for (let i = 0; i < d.length; i += 4) {
    d[i] = Math.max(0, Math.min(255, ((d[i] - low) * 255 / range) | 0))
    d[i + 1] = Math.max(0, Math.min(255, ((d[i + 1] - low) * 255 / range) | 0))
    d[i + 2] = Math.max(0, Math.min(255, ((d[i + 2] - low) * 255 / range) | 0))
  }
  ctx.putImageData(img, 0, 0)
}

/**
 * Лёгкое unsharp-masking: усиливает контуры и тонкие линии. Использует встроенный
 * CSS-фильтр canvas — быстрее и качественнее самописного convolution.
 */
function applySharpening(canvas: HTMLCanvasElement, ctx: CanvasRenderingContext2D, src: CanvasImageSource, w: number, h: number) {
  ctx.filter = 'contrast(108%) saturate(105%)'
  ctx.drawImage(src, 0, 0, w, h)
  ctx.filter = 'none'
}

/** Рисует часть src на canvas, ресайзит до целевого размера. */
function drawCropToCanvas(
  src: HTMLImageElement,
  srcX: number, srcY: number, srcW: number, srcH: number,
  targetW: number, targetH: number,
  enhance: boolean,
): HTMLCanvasElement | null {
  const canvas = document.createElement('canvas')
  canvas.width = targetW
  canvas.height = targetH
  const ctx = canvas.getContext('2d')
  if (!ctx) return null
  ctx.imageSmoothingEnabled = true
  ctx.imageSmoothingQuality = 'high'
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, targetW, targetH)
  if (enhance) {
    applySharpening(canvas, ctx, src, targetW, targetH)
    // ImageData операции работают только над тем что нарисовано → делаем после draw
    autoStretchContrast(ctx, targetW, targetH)
  } else {
    ctx.drawImage(src, srcX, srcY, srcW, srcH, 0, 0, targetW, targetH)
  }
  return canvas
}

/** Drawing a region (crop) — отдельная функция чтобы applySharpening не путалось с регионом */
function drawRegionToCanvas(
  src: HTMLImageElement,
  srcX: number, srcY: number, srcW: number, srcH: number,
  targetW: number, targetH: number,
): HTMLCanvasElement | null {
  const canvas = document.createElement('canvas')
  canvas.width = targetW
  canvas.height = targetH
  const ctx = canvas.getContext('2d')
  if (!ctx) return null
  ctx.imageSmoothingEnabled = true
  ctx.imageSmoothingQuality = 'high'
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, targetW, targetH)
  ctx.drawImage(src, srcX, srcY, srcW, srcH, 0, 0, targetW, targetH)
  // лёгкое усиление контраста на кропе
  autoStretchContrast(ctx, targetW, targetH)
  return canvas
}

/**
 * canvas → attachment. preview ставится только на первый вид группы (overview).
 * isOverview=true даёт PNG lossless — для технических чертежей это критично:
 * тонкие линии не размазываются JPEG-сжатием.
 */
function canvasToAttachment(
  canvas: HTMLCanvasElement,
  options: { isOverview?: boolean; quality?: number; uiPreview?: string }
): ImageAttachment | null {
  const url = options.isOverview
    ? canvas.toDataURL('image/png')  // lossless для overview
    : canvas.toDataURL('image/jpeg', options.quality ?? 0.88)
  const commaIdx = url.indexOf(',')
  if (commaIdx < 0) return null
  return {
    data: url.substring(commaIdx + 1),
    mediaType: options.isOverview ? 'image/png' : 'image/jpeg',
    preview: options.uiPreview,
  }
}

/**
 * Эвристика «это технический чертёж/эскиз?»: считает гистограмму яркости.
 * Чертёж = много светлого фона + умеренное количество тёмных линий + мало midtones.
 * Фото = равномерное распределение по всем тонам.
 *
 * Если возвращает false (например фото пейзажа, скриншот UI, простой рисунок) —
 * НЕ разбиваем на 19 видов, отдаём один overview. Экономим payload, не путаем Claude.
 */
function isLikelyTechnicalDrawing(canvas: HTMLCanvasElement, w: number, h: number): boolean {
  const ctx = canvas.getContext('2d')
  if (!ctx) return false
  const img = ctx.getImageData(0, 0, w, h)
  const d = img.data
  let light = 0, dark = 0, total = 0
  // Сэмплируем каждый 8-й пиксель — достаточно для статистики, быстро
  for (let i = 0; i < d.length; i += 4 * 8) {
    const lum = (d[i] * 299 + d[i + 1] * 587 + d[i + 2] * 114) / 1000
    if (lum > 220) light++
    else if (lum < 80) dark++
    total++
  }
  if (total === 0) return false
  const lightR = light / total
  const darkR = dark / total
  const midR = 1 - lightR - darkR
  // Чертёж: фон 55%+ светлый, тёмные линии 0.5-25%, midtones мало
  return lightR > 0.55 && darkR > 0.005 && darkR < 0.30 && midR < 0.40
}

/** Оценка размера base64-данных в байтах (3 байта на каждые 4 base64-символа). */
function attachmentByteSize(att: ImageAttachment): number {
  return Math.floor(att.data.length * 3 / 4)
}

/**
 * Перекодирует canvases:
 *   • Overview (canvases[0]) — PNG lossless, КРИТИЧНО для тонких линий чертежа
 *   • Тайлы (canvases[1+]) — JPEG с регулируемым качеством
 * Если суммарный payload > 4.5МБ — снижаем JPEG-качество тайлов (overview остаётся lossless).
 * Если ВСЁ ЕЩЁ много — конвертируем overview в JPEG q=0.92 как последнее средство.
 */
function fitToSizeLimit(canvases: HTMLCanvasElement[], uiPreviewDataUrl: string): ImageAttachment[] {
  const buildAt = (qTile: number, overviewAsPng: boolean): ImageAttachment[] =>
    canvases.map((c, i) => canvasToAttachment(c, {
      isOverview: i === 0 && overviewAsPng,
      quality: i === 0 ? 0.95 : qTile,
      uiPreview: i === 0 ? uiPreviewDataUrl : undefined,
    })).filter(Boolean) as ImageAttachment[]

  // Попытка 1: overview = PNG lossless, тайлы JPEG q=0.92 (высокое)
  let attachments = buildAt(JPEG_QUALITY_TILE, true)
  let total = attachments.reduce((sum, a) => sum + attachmentByteSize(a), 0)
  if (total <= MAX_TOTAL_BYTES) return attachments

  console.warn(`[Composer] Payload ${(total / 1024 / 1024).toFixed(1)}МБ — снижаю качество тайлов`)
  attachments = buildAt(JPEG_QUALITY_FALLBACK, true)
  total = attachments.reduce((sum, a) => sum + attachmentByteSize(a), 0)
  if (total <= MAX_TOTAL_BYTES) return attachments

  // Жертвуем PNG overview ради уложения
  console.warn(`[Composer] Payload ${(total / 1024 / 1024).toFixed(1)}МБ — overview → JPEG`)
  attachments = buildAt(JPEG_QUALITY_FALLBACK, false)
  total = attachments.reduce((sum, a) => sum + attachmentByteSize(a), 0)
  if (total <= MAX_TOTAL_BYTES) return attachments

  console.warn(`[Composer] Payload всё ещё ${(total / 1024 / 1024).toFixed(1)}МБ — emergency`)
  return buildAt(JPEG_QUALITY_EMERGENCY, false)
}

/**
 * MAXIMUM-DETAIL PREPROCESSING — до 19 видов одной картинки.
 *
 * Структура (если изображение достаточно крупное и распознано как чертёж):
 *   1. Overview (1920px, JPEG q=0.94) — общая композиция
 *   2-10. 3×3 GRID #1 (1024px каждый, q=0.85) — стандартная сетка тайлов
 *   11-19. 3×3 GRID #2, сдвинутая на 50% (1024px каждый, q=0.85) — ловит
 *          элементы которые в первой сетке попали на границы тайлов
 *
 * Smart detection: эвристика по гистограмме яркости — если фото похоже на
 * чертёж (много светлого фона, тёмные линии), отдаём все 19 видов. Иначе
 * (фото природы, скриншот UI, простая иллюстрация) — только overview.
 *
 * Преимущества двойной сетки: каждая точка изображения попадает минимум
 * в 2 разных тайла на разных позициях — Claude увидит её несколько раз
 * с разных «углов», и мелкие детали на границах не пропадают.
 *
 * Возвращает массив где ТОЛЬКО первый view (overview) имеет preview —
 * оригинал картинки пользователя для отображения в UI. Остальные — без
 * preview, видны только Claude'у через API.
 */
async function fileToMultiView(file: File): Promise<ImageAttachment[]> {
  if (!file.type.startsWith('image/')) return []
  if (file.size > MAX_IMAGE_BYTES) {
    console.warn('[Composer] Image too large:', file.name, file.size)
    return []
  }

  const dataUrl = await new Promise<string | null>((resolve) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result as string)
    reader.onerror = () => resolve(null)
    reader.readAsDataURL(file)
  })
  if (!dataUrl) return []

  const img = await new Promise<HTMLImageElement | null>((resolve) => {
    const im = new Image()
    im.onload = () => resolve(im)
    im.onerror = () => resolve(null)
    im.src = dataUrl
  })
  if (!img || img.width === 0 || img.height === 0) return []

  const longest = Math.max(img.width, img.height)
  const canvases: HTMLCanvasElement[] = []

  // ─── ВИД 1: OVERVIEW ─────────────────────────────────────────────────
  let overW = img.width, overH = img.height
  if (longest > OPTIMAL_DIM_OVERVIEW) {
    const scale = OPTIMAL_DIM_OVERVIEW / longest
    overW = Math.round(img.width * scale)
    overH = Math.round(img.height * scale)
  } else if (longest < OPTIMAL_DIM_OVERVIEW / 2) {
    const scale = (OPTIMAL_DIM_OVERVIEW / 2) / longest
    overW = Math.round(img.width * scale)
    overH = Math.round(img.height * scale)
  }
  const overviewCanvas = drawCropToCanvas(img, 0, 0, img.width, img.height, overW, overH, true)
  if (overviewCanvas) canvases.push(overviewCanvas)

  // ─── SMART DETECTION ─────────────────────────────────────────────────
  // Разбивать имеет смысл только для крупных изображений с признаками чертежа.
  // Для фото/скриншотов/мелких картинок — оставляем только overview.
  const sizeAllowsSplit = longest >= MIN_DIM_FOR_SPLIT
  const looksLikeDrawing = overviewCanvas
    ? isLikelyTechnicalDrawing(overviewCanvas, overviewCanvas.width, overviewCanvas.height)
    : false
  const shouldSplit = sizeAllowsSplit && looksLikeDrawing

  if (!shouldSplit) {
    console.log(`[Composer] Не разбиваем (size=${sizeAllowsSplit}, drawing=${looksLikeDrawing})`)
    return fitToSizeLimit(canvases, dataUrl)
  }

  // ─── ВИДЫ 2-5: КВАДРАНТЫ 2×2 (средний zoom) ───────────────────────────
  const quadW = Math.floor(img.width / 2)
  const quadH = Math.floor(img.height / 2)
  const overlapX = Math.floor(quadW * TILE_OVERLAP_PCT)
  const overlapY = Math.floor(quadH * TILE_OVERLAP_PCT)

  // Координаты 4 квадрантов: [topLeft, topRight, bottomLeft, bottomRight]
  const quadrants: Array<[number, number, number, number]> = [
    [0,                  0,                  quadW + overlapX,                 quadH + overlapY],
    [quadW - overlapX,   0,                  img.width - quadW + overlapX,     quadH + overlapY],
    [0,                  quadH - overlapY,   quadW + overlapX,                 img.height - quadH + overlapY],
    [quadW - overlapX,   quadH - overlapY,   img.width - quadW + overlapX,     img.height - quadH + overlapY],
  ]

  for (const [sx, sy, sw, sh] of quadrants) {
    const qLongest = Math.max(sw, sh)
    const scale = OPTIMAL_DIM_TILE / qLongest
    const tw = Math.round(sw * scale)
    const th = Math.round(sh * scale)
    const c = drawRegionToCanvas(img, sx, sy, sw, sh, tw, th)
    if (c) canvases.push(c)
  }

  // ─── ВИДЫ 6-9: УГЛОВЫЕ DEEP-ZOOM-Ы (глубокий zoom) ────────────────────
  // По одному deep-zoom в каждом квадранте — центрирован на «внешнем» углу
  // (где обычно концентрируются мелкие детали: рамка чертежа, штамп,
  //  размерные засечки, обозначения позиций).
  const deepW = Math.floor(quadW * DEEP_ZOOM_RATIO)
  const deepH = Math.floor(quadH * DEEP_ZOOM_RATIO)

  const deepZooms: Array<[number, number]> = [
    [0,                  0],                   // верх-лево, угол в (0,0)
    [img.width - deepW,  0],                   // верх-право
    [0,                  img.height - deepH],  // низ-лево
    [img.width - deepW,  img.height - deepH],  // низ-право
  ]

  for (const [sx, sy] of deepZooms) {
    const sw = deepW
    const sh = deepH
    const qLongest = Math.max(sw, sh)
    const scale = OPTIMAL_DIM_TILE / qLongest
    const tw = Math.round(sw * scale)
    const th = Math.round(sh * scale)
    const c = drawRegionToCanvas(img, sx, sy, sw, sh, tw, th)
    if (c) canvases.push(c)
  }

  console.log(`[Composer] Multi-view: ${canvases.length}/${TOTAL_VIEWS_PER_PHOTO} видов сгенерировано`)
  return fitToSizeLimit(canvases, dataUrl)
}

// ─── React component ────────────────────────────────────────────────────────

const DRAFT_KEY = 'claudecad.composer.draft.v1'

export function Composer() {
  // Восстанавливаем текст черновика после Alt+Tab/сворачивания/перезагрузки плагина.
  // WebView2 иногда теряет focus или DOM-state при сворачивании AutoCAD,
  // localStorage переживает это всё.
  const [value, setValue] = useState(() => {
    try { return localStorage.getItem(DRAFT_KEY) ?? '' } catch { return '' }
  })
  const [includeSelection, setIncludeSelection] = useState(true)
  const [images, setImages] = useState<ImageAttachment[]>([])
  const [processing, setProcessing] = useState(false)

  // Дебаунсенный персист — раз в 300мс пишем в localStorage чтобы не дёргать
  // каждое нажатие клавиши.
  useEffect(() => {
    const t = window.setTimeout(() => {
      try {
        if (value) localStorage.setItem(DRAFT_KEY, value)
        else localStorage.removeItem(DRAFT_KEY)
      } catch {}
    }, 300)
    return () => window.clearTimeout(t)
  }, [value])
  const sendMessage = useChatStore(s => s.sendMessage)
  const cancelStream = useChatStore(s => s.cancelStream)
  const isStreaming = useChatStore(s => s.isStreaming)
  const useThinking = useChatStore(s => s.useThinking)
  const setUseThinking = useChatStore(s => s.setUseThinking)
  const autoApply = useChatStore(s => s.autoApply)
  const setAutoApply = useChatStore(s => s.setAutoApply)
  const verify = useChatStore(s => s.verify)
  const setVerify = useChatStore(s => s.setVerify)
  const t = useT()
  const textRef = useRef<HTMLTextAreaElement>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  const canSend = (value.trim().length > 0 || images.length > 0) && !isStreaming && !processing

  const submit = useCallback(() => {
    if (!canSend) return
    sendMessage(value.trim(), includeSelection, images)
    setValue('')
    setImages([])
    try { localStorage.removeItem(DRAFT_KEY) } catch {}
    if (textRef.current) textRef.current.style.height = 'auto'
  }, [value, includeSelection, images, canSend, sendMessage])

  const onKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    // Enter — отправить, Shift+Enter — перенос строки (стандарт чатов).
    if (e.key === 'Enter' && !e.shiftKey && !e.ctrlKey && !e.metaKey && !e.altKey) {
      e.preventDefault()
      submit()
    }
  }

  const onInput = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    setValue(e.target.value)
    e.target.style.height = 'auto'
    e.target.style.height = Math.min(e.target.scrollHeight, 120) + 'px'
  }

  const addImages = useCallback(async (files: File[]) => {
    if (files.length === 0) return
    setProcessing(true)
    try {
      const allViews: ImageAttachment[] = []
      for (const f of files) {
        const views = await fileToMultiView(f)
        allViews.push(...views)
      }
      if (allViews.length > 0) {
        setImages(prev => [...prev, ...allViews])
      }
    } finally {
      setProcessing(false)
    }
  }, [])

  /**
   * ГЛОБАЛЬНЫЙ paste-обработчик (на document, не на textarea).
   * Работает для:
   *   • Обычного Ctrl+V в textarea
   *   • Win+V (Windows Clipboard History) — выбор картинки из истории буфера.
   *     После закрытия Win+V меню фокус может НЕ вернуться в textarea, поэтому
   *     локальный onPaste не срабатывал. Document-level handler ловит всегда.
   *   • Любой другой источник paste-события в WebView2.
   */
  useEffect(() => {
    const onGlobalPaste = async (e: ClipboardEvent) => {
      const items = e.clipboardData?.items
      if (!items) return
      const files: File[] = []
      for (let i = 0; i < items.length; i++) {
        if (items[i].type.startsWith('image/')) {
          const f = items[i].getAsFile()
          if (f) files.push(f)
        }
      }
      if (files.length === 0) return  // не картинка — не наша забота
      e.preventDefault()  // блокируем дефолтную вставку картинки куда-либо
      await addImages(files)
    }
    document.addEventListener('paste', onGlobalPaste)
    return () => document.removeEventListener('paste', onGlobalPaste)
  }, [addImages])

  const onPickFiles = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? [])
    await addImages(files)
    if (fileRef.current) fileRef.current.value = ''
  }

  /**
   * В UI показываем только attachment-ы с заполненным `preview` (оригиналы).
   * Каждое прикреплённое пользователем фото = 10 видов в API + 1 thumbnail в UI.
   * Скрытые 9 тайлов уходят к Claude'у, но не загромождают композер.
   */
  const previewImages = images.filter(img => !!img.preview)
  const totalGroups = previewImages.length

  /** Удаляет всю группу (preview + следующие 9 тайлов без preview). */
  const removeImage = (previewIdx: number) => {
    setImages(prev => {
      // Находим индекс N-го preview-attachment'а и удаляем подряд до следующего preview
      let seen = -1
      let startIdx = -1
      for (let i = 0; i < prev.length; i++) {
        if (prev[i].preview) {
          seen++
          if (seen === previewIdx) { startIdx = i; break }
        }
      }
      if (startIdx < 0) return prev
      let endIdx = prev.length
      for (let i = startIdx + 1; i < prev.length; i++) {
        if (prev[i].preview) { endIdx = i; break }
      }
      return prev.filter((_, i) => i < startIdx || i >= endIdx)
    })
  }

  return (
    <div style={{
      // Адаптивные паддинги: clamp(минимум, базовый, максимум) от ширины вьюпорта
      padding: 'clamp(6px, 1.2vw, 12px)',
      borderTop: `1px solid ${C.borderSoft}`,
    }}>
      <div style={{
        background: C.panelAlt, border: `1px solid ${C.border}`,
        borderRadius: 10,
        padding: 'clamp(7px, 1.3vw, 12px)',
      }}>
        {/* Прикреплённые фото — только оригиналы, без визуального шума */}
        {previewImages.length > 0 && (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 8 }}>
            {previewImages.map((img, i) => (
              <div key={i} style={{ position: 'relative' }}>
                <img
                  src={img.preview}
                  alt=""
                  style={{
                    width: 64, height: 64, objectFit: 'cover',
                    borderRadius: 6, border: `1px solid ${C.border}`,
                    display: 'block',
                    transition: 'transform 0.2s cubic-bezier(0.4, 0, 0.2, 1), box-shadow 0.2s',
                  }}
                  onMouseEnter={e => {
                    (e.currentTarget as HTMLImageElement).style.transform = 'scale(1.05)';
                    (e.currentTarget as HTMLImageElement).style.boxShadow = `0 4px 12px rgba(0,0,0,0.3)`
                  }}
                  onMouseLeave={e => {
                    (e.currentTarget as HTMLImageElement).style.transform = 'scale(1)';
                    (e.currentTarget as HTMLImageElement).style.boxShadow = 'none'
                  }}
                />
                <button
                  onClick={() => removeImage(i)}
                  style={{
                    position: 'absolute', top: -5, right: -5,
                    width: 18, height: 18, borderRadius: '50%',
                    background: C.panelAlt, border: `1px solid ${C.border}`,
                    cursor: 'pointer', display: 'flex',
                    alignItems: 'center', justifyContent: 'center',
                    fontSize: 11, color: C.fg, padding: 0, lineHeight: 1,
                    transition: 'background 0.15s, transform 0.15s',
                  }}
                  onMouseEnter={e => { e.currentTarget.style.background = '#e06060'; e.currentTarget.style.transform = 'scale(1.15)' }}
                  onMouseLeave={e => { e.currentTarget.style.background = C.panelAlt; e.currentTarget.style.transform = 'scale(1)' }}
                  title={t.remove}
                >×</button>
              </div>
            ))}
          </div>
        )}

        {processing && (
          <div style={{
            fontSize: 11, color: C.accent, marginBottom: 6,
            display: 'flex', alignItems: 'center', gap: 6,
          }}>
            <span style={{
              width: 6, height: 6, borderRadius: '50%', background: C.accent,
              animation: 'pulse 1s ease-in-out infinite',
            }} />
            {t.processingPhoto}
          </div>
        )}

        <textarea
          ref={textRef}
          value={value}
          onChange={onInput}
          onKeyDown={onKeyDown}
          placeholder={images.length > 0 ? t.describeImage : t.askAnything}
          rows={1}
          style={{
            width: '100%', background: 'transparent', border: 'none', outline: 'none',
            resize: 'none', color: value ? C.fg : C.fgFaint, fontSize: 13,
            fontFamily: C.sans, lineHeight: 1.5, minHeight: 32,
            overflow: 'hidden',
          }}
        />

        <input
          ref={fileRef}
          type="file"
          multiple
          accept={ACCEPT_TYPES}
          onChange={onPickFiles}
          style={{ display: 'none' }}
        />

        <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 6, flexWrap: 'wrap' }}>
          <ChipButton
            active={includeSelection}
            onClick={() => setIncludeSelection(v => !v)}
            icon="M3 3h10v10H3z"
            label={t.selection}
            title={t.selection}
          />
          <ChipButton
            active={useThinking}
            onClick={() => setUseThinking(!useThinking)}
            icon="M6.5 2a4.5 4.5 0 0 1 3 7.94V11h-6V9.94A4.5 4.5 0 0 1 6.5 2zM4.5 12h4 M5.5 13.5h2"
            label={t.thinking}
            title={t.thinking}
          />
          <ChipButton
            active={autoApply}
            onClick={() => setAutoApply(!autoApply)}
            icon="M2 8l3 3 7-7"
            label={t.autoMode}
            title={t.autoMode}
          />
          <ChipButton
            active={verify}
            onClick={() => setVerify(!verify)}
            icon="M2 8l3 3 7-7 M2 13l3 3 7-7"
            label={t.verify}
            title={t.verify}
          />
          <button
            onClick={() => fileRef.current?.click()}
            disabled={processing}
            title={t.attachImage}
            style={{
              background: images.length > 0 ? C.accentSoft : C.panel,
              color: images.length > 0 ? C.accent : C.fgDim,
              border: images.length > 0 ? `1px solid ${C.accentBorder}` : `1px solid ${C.border}`,
              borderRadius: 5, padding: '3px 7px', fontFamily: C.sans, fontSize: 11,
              cursor: processing ? 'wait' : 'pointer',
              display: 'flex', alignItems: 'center', gap: 5,
              transition: 'all 0.12s',
              opacity: processing ? 0.6 : 1,
            }}
          >
            <PaperclipIcon />
            {images.length > 0 ? `${previewImages.length}` : 'Фото'}
          </button>
          <div style={{ flex: 1 }} />
          <span
            style={{ fontSize: 10, fontFamily: C.mono, color: C.fgFaint }}
            title={t.enterHint}
          >↵</span>
          {isStreaming ? (
            <button
              onClick={cancelStream}
              style={{
                background: 'rgba(217,90,80,0.15)', color: '#e06060',
                border: '1px solid rgba(217,90,80,0.3)', borderRadius: 6, width: 26, height: 26,
                cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center',
                transition: 'all 0.15s', flexShrink: 0,
              }}
              title={t.stop}
            >
              <StopIcon />
            </button>
          ) : (
            <button
              onClick={submit}
              disabled={!canSend}
              title={t.send}
              style={{
                background: canSend ? C.accent : C.panelAlt,
                color: canSend ? '#fff' : C.fgFaint,
                border: 'none', borderRadius: 6, width: 26, height: 26,
                cursor: canSend ? 'pointer' : 'default',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                transition: 'background 0.15s', flexShrink: 0,
              }}
            >
              <Icon d="M8 13V3 M3 8l5-5 5 5" size={12} sw={1.7} color={canSend ? '#fff' : C.fgFaint} />
            </button>
          )}
        </div>
      </div>
    </div>
  )
}

function ChipButton({ active, onClick, icon, label, title }: {
  active: boolean
  onClick: () => void
  icon: string
  label: string
  title?: string
}) {
  return (
    <button
      onClick={onClick}
      title={title}
      style={{
        background: active ? C.accentSoft : C.panel,
        color: active ? C.accent : C.fgDim,
        border: active ? `1px solid ${C.accentBorder}` : `1px solid ${C.border}`,
        borderRadius: 5, padding: '3px 7px', fontFamily: C.sans, fontSize: 11,
        cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 5,
        transition: 'all 0.12s',
      }}
    >
      <Icon d={icon} size={11} />
      {label}
    </button>
  )
}

function PaperclipIcon() {
  return (
    <svg width={11} height={11} viewBox="0 0 14 14" fill="none" stroke="currentColor"
         strokeWidth={1.4} strokeLinecap="round" strokeLinejoin="round">
      <path d="M10 5L5.5 9.5a1.6 1.6 0 0 0 2.3 2.3l5-5a3 3 0 0 0-4.3-4.3l-5.6 5.6a4.4 4.4 0 1 0 6.3 6.3L13 9.5" />
    </svg>
  )
}

function StopIcon() {
  return (
    <svg width={10} height={10} viewBox="0 0 10 10" fill="currentColor">
      <rect x={1} y={1} width={8} height={8} rx={1} />
    </svg>
  )
}
