/**
 * Design tokens. Все цвета — CSS-переменные, которые применяются на
 * document.documentElement в зависимости от темы (см. applyTheme в App.tsx).
 * Это даёт мгновенное переключение тем без ре-рендера всех компонентов.
 */
export const C = {
  bg:          'var(--c-bg)',
  panel:       'var(--c-panel)',
  panelAlt:    'var(--c-panel-alt)',
  panelTab:    'var(--c-panel-tab)',
  border:      'var(--c-border)',
  borderSoft:  'var(--c-border-soft)',
  fg:          'var(--c-fg)',
  fgDim:       'var(--c-fg-dim)',
  fgFaint:     'var(--c-fg-faint)',
  accent:      'var(--c-accent)',
  accentSoft:  'var(--c-accent-soft)',
  accentBorder:'var(--c-accent-border)',
  diffAdd:     'var(--c-diff-add)',
  diffAddText: 'var(--c-diff-add-text)',
  diffDel:     'var(--c-diff-del)',
  diffDelText: 'var(--c-diff-del-text)',
  success:     'var(--c-success)',
  warn:        'var(--c-warn)',
  // Можно переопределить через --c-sans-custom (user-uploaded font). Fallback — Inter.
  sans:        'var(--c-sans-custom, Inter, ui-sans-serif, system-ui, sans-serif)',
  mono:        '"JetBrains Mono", ui-monospace, monospace',
} as const

/** Палитра тёмной темы — изначальный дизайн. */
const DARK = {
  '--c-bg':            '#0d0f12',
  '--c-panel':         '#16181d',
  '--c-panel-alt':     '#1c1f25',
  '--c-panel-tab':     '#202329',
  '--c-border':        '#262a32',
  '--c-border-soft':   '#1f2228',
  '--c-fg':            '#e7eaf0',
  '--c-fg-dim':        '#9aa1ad',
  '--c-fg-faint':      '#6a7280',
  '--c-accent':        '#D97757',
  '--c-accent-soft':   'rgba(217, 119, 87, 0.14)',
  '--c-accent-border': 'rgba(217, 119, 87, 0.42)',
  '--c-diff-add':      'rgba(120, 200, 140, 0.12)',
  '--c-diff-add-text': '#a3d8b3',
  '--c-diff-del':      'rgba(220, 110, 120, 0.10)',
  '--c-diff-del-text': '#d8a3a8',
  '--c-success':       '#7fbf8f',
  '--c-warn':          '#d9b56b',
}

/** Палитра светлой темы — инверсия с тёплым фоном (как в Claude-веб). */
const LIGHT = {
  '--c-bg':            '#fafaf7',
  '--c-panel':         '#ffffff',
  '--c-panel-alt':     '#f3f3ee',
  '--c-panel-tab':     '#ebebe5',
  '--c-border':        '#d8d8d2',
  '--c-border-soft':   '#e6e6e0',
  '--c-fg':            '#1a1c20',
  '--c-fg-dim':        '#54575e',
  '--c-fg-faint':      '#8a8d94',
  '--c-accent':        '#C45A35',
  '--c-accent-soft':   'rgba(196, 90, 53, 0.10)',
  '--c-accent-border': 'rgba(196, 90, 53, 0.40)',
  '--c-diff-add':      'rgba(50, 160, 80, 0.10)',
  '--c-diff-add-text': '#2a7a3e',
  '--c-diff-del':      'rgba(200, 70, 80, 0.10)',
  '--c-diff-del-text': '#a83040',
  '--c-success':       '#3a9050',
  '--c-warn':          '#b88930',
}

export type Theme = 'dark' | 'light' | 'auto'

/**
 * Применяет тему к document.documentElement через CSS-переменные.
 * Auto-режим следит за системным prefers-color-scheme и переключается.
 * Возвращает функцию-cleanup которая снимает MQ-listener.
 */
export function applyTheme(theme: Theme): () => void {
  const root = document.documentElement
  const set = (palette: Record<string, string>) => {
    for (const [k, v] of Object.entries(palette)) root.style.setProperty(k, v)
    // body background-color сразу — чтобы не было «вспышки» панели при переключении
    document.body.style.background = palette['--c-bg']
    document.body.style.color = palette['--c-fg']
  }

  if (theme === 'dark') {
    set(DARK)
    return () => {}
  }
  if (theme === 'light') {
    set(LIGHT)
    return () => {}
  }
  // auto — следим за системной темой
  const mq = window.matchMedia('(prefers-color-scheme: light)')
  const update = () => set(mq.matches ? LIGHT : DARK)
  update()
  mq.addEventListener('change', update)
  return () => mq.removeEventListener('change', update)
}
