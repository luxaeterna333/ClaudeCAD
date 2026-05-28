import { create } from 'zustand'
import { ipc, IpcMessageType } from '@/bridge/ipc'

export interface Settings {
  apiKey: string
  apiBase: string
  model: string
  temperature: number
  language: 'ru' | 'en'
  theme: 'dark' | 'light' | 'auto'
  panelSide: 'left' | 'right'
  density: 'compact' | 'normal' | 'spacious'
  fontSize: number
  autoShowOnOpen: boolean
  showSelectionPopup: boolean
  soundOnReady: boolean
  collapseAfterApply: boolean
  sendSelection: boolean
  sendLayers: boolean
  sendBlocks: 'always' | 'lazy' | 'never'
  sendXrefs: boolean
  maxTokens: number
  streamResponses: boolean
  cacheRequests: boolean
  historyDays: number
  sendTelemetry: boolean
  // Drafting
  units: 'mm' | 'cm' | 'm' | 'in' | 'ft'
  precision: '0' | '0.0' | '0.00' | '0.000'
  standard: string
  layerPrefixes: boolean
  noLayer0Drawing: boolean
  defaultLayer: string
  dimStyle: string
  textStyle: string
  lineType: string
  lineWeight: string
}

const DEFAULTS: Settings = {
  apiKey: '',
  apiBase: 'https://api.wellflow.dev',
  model: 'claude-sonnet-4-6',
  temperature: 0.25,
  language: 'ru',
  theme: 'dark',
  panelSide: 'right',
  density: 'normal',
  fontSize: 13,
  autoShowOnOpen: true,
  showSelectionPopup: true,
  soundOnReady: false,
  collapseAfterApply: false,
  sendSelection: true,
  sendLayers: true,
  sendBlocks: 'lazy',
  sendXrefs: false,
  maxTokens: 4096,
  streamResponses: true,
  cacheRequests: true,
  historyDays: 30,
  sendTelemetry: false,
  units: 'mm',
  precision: '0.0',
  standard: 'ГОСТ 2.307',
  layerPrefixes: true,
  noLayer0Drawing: true,
  defaultLayer: 'A-WALL',
  dimStyle: 'ARCH-DIM',
  textStyle: 'TXT-02',
  lineType: 'CONTINUOUS',
  lineWeight: '0.25 мм',
}

interface SettingsState {
  settings: Settings
  loaded: boolean
  update: (patch: Partial<Settings>) => void
  save: () => void
  load: () => void
}

export const useSettingsStore = create<SettingsState>((set, get) => {
  ipc.on(IpcMessageType.SaveSettings, (msg) => {
    if (!msg.payload) return
    try {
      const raw: Record<string, string> = JSON.parse(msg.payload)
      // Map flat DB keys → Settings object
      set(state => ({
        loaded: true,
        settings: {
          ...state.settings,
          apiKey: raw.api_key ?? state.settings.apiKey,
          apiBase: raw.api_base ?? state.settings.apiBase,
          model: raw.model ?? state.settings.model,
          temperature: raw.temperature ? parseFloat(raw.temperature) : state.settings.temperature,
          maxTokens: raw.max_tokens ? parseInt(raw.max_tokens) : state.settings.maxTokens,
          language: (raw.language as Settings['language']) ?? state.settings.language,
          theme: (raw.theme as Settings['theme']) ?? state.settings.theme,
          panelSide: (raw.panel_side as Settings['panelSide']) ?? state.settings.panelSide,
          density: (raw.density as Settings['density']) ?? state.settings.density,
          fontSize: raw.font_size ? parseInt(raw.font_size) : state.settings.fontSize,
          historyDays: raw.history_days ? parseInt(raw.history_days) : state.settings.historyDays,
          sendTelemetry: raw.send_telemetry === 'true',
          streamResponses: raw.stream_responses !== 'false',
          cacheRequests: raw.cache_requests !== 'false',
          sendSelection: raw.send_selection !== 'false',
          sendLayers: raw.send_layers !== 'false',
          sendXrefs: raw.send_xrefs === 'true',
          units: (raw.units as Settings['units']) ?? state.settings.units,
          precision: (raw.precision as Settings['precision']) ?? state.settings.precision,
          standard: raw.standard ?? state.settings.standard,
          layerPrefixes: raw.layer_prefixes !== 'false',
          noLayer0Drawing: raw.no_layer0_drawing !== 'false',
          defaultLayer: raw.default_layer ?? state.settings.defaultLayer,
          dimStyle: raw.dim_style ?? state.settings.dimStyle,
        }
      }))
    } catch { /* ignore */ }
  })

  return {
    settings: DEFAULTS,
    loaded: false,

    update(patch) {
      set(state => ({ settings: { ...state.settings, ...patch } }))
    },

    save() {
      const s = get().settings
      const raw: Record<string, string> = {
        api_key: s.apiKey,
        api_base: s.apiBase,
        model: s.model,
        temperature: String(s.temperature),
        max_tokens: String(s.maxTokens),
        language: s.language,
        theme: s.theme,
        panel_side: s.panelSide,
        density: s.density,
        font_size: String(s.fontSize),
        history_days: String(s.historyDays),
        send_telemetry: String(s.sendTelemetry),
        stream_responses: String(s.streamResponses),
        cache_requests: String(s.cacheRequests),
        send_selection: String(s.sendSelection),
        send_layers: String(s.sendLayers),
        send_xrefs: String(s.sendXrefs),
        units: s.units,
        precision: s.precision,
        standard: s.standard,
        layer_prefixes: String(s.layerPrefixes),
        no_layer0_drawing: String(s.noLayer0Drawing),
        default_layer: s.defaultLayer,
        dim_style: s.dimStyle,
      }
      ipc.send({ type: IpcMessageType.SaveSettings, payload: JSON.stringify(raw) })
    },

    load() {
      ipc.send({ type: IpcMessageType.GetSettings })
    }
  }
})
