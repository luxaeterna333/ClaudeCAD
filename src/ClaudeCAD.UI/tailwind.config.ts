import type { Config } from 'tailwindcss'

export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        bg:           '#0d0f12',
        panel:        '#16181d',
        'panel-alt':  '#1c1f25',
        border:       '#262a32',
        'border-soft':'#1f2228',
        fg:           '#e7eaf0',
        'fg-dim':     '#9aa1ad',
        'fg-faint':   '#6a7280',
        accent:       '#D97757',
        success:      '#7fbf8f',
        warn:         '#d9b56b',
      },
      fontFamily: {
        sans: ['Inter', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'monospace'],
      },
    },
  },
  plugins: [],
} satisfies Config
