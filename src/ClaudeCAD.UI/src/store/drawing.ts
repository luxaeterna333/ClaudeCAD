import { create } from 'zustand'
import { ipc, IpcMessageType } from '@/bridge/ipc'

export interface Layer {
  name: string
  color: string
  isOn: boolean
  isFrozen: boolean
  isLocked: boolean
  objectCount: number
  lineType?: string
  lineWeight?: string
}

export interface DrawingContext {
  fileName: string
  units: string
  layers: Layer[]
  currentLayer: string
  stats: { totalObjects: number; layerCount: number; blockCount: number }
  limits: { minX: number; minY: number; maxX: number; maxY: number }
}

interface DrawingState {
  context: DrawingContext | null
  layers: Layer[]
  layerFilter: string
  isPluginConnected: boolean
  setLayerFilter: (v: string) => void
  refreshLayers: () => void
  refreshContext: () => void
}

export const useDrawingStore = create<DrawingState>((set) => {
  ipc.on(IpcMessageType.PluginReady, () => set({ isPluginConnected: true }))

  ipc.on(IpcMessageType.DrawingContext, (msg) => {
    if (!msg.payload) return
    try {
      const ctx: DrawingContext = JSON.parse(msg.payload)
      set({ context: ctx, layers: ctx.layers })
    } catch { /* ignore */ }
  })

  ipc.on(IpcMessageType.LayerList, (msg) => {
    if (!msg.payload) return
    try {
      const layers: Layer[] = JSON.parse(msg.payload)
      set({ layers })
    } catch { /* ignore */ }
  })

  // Ping plugin on mount
  ipc.send({ type: IpcMessageType.Ping })
  ipc.send({ type: IpcMessageType.GetLayers })

  return {
    context: null,
    layers: [],
    layerFilter: '',
    isPluginConnected: false,
    setLayerFilter: (v) => set({ layerFilter: v }),
    refreshLayers: () => ipc.send({ type: IpcMessageType.GetLayers }),
    refreshContext: () => ipc.send({ type: IpcMessageType.GetContext }),
  }
})
