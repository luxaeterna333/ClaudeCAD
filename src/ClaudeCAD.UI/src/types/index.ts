// ── IPC message types ────────────────────────────────────────────────────────

export interface IpcMessage<T = unknown> {
  type: string
  id:   string
  payload?: T
}

// ── Drawing context ──────────────────────────────────────────────────────────

export interface LayerInfo {
  name:    string
  color:   string
  visible: boolean
  frozen:  boolean
  locked:  boolean
}

export interface DrawingContext {
  fileName:      string
  layers:        LayerInfo[]
  objectCount:   number
  selectedCount: number
  currentLayer:  string
  currentSpace:  string
  units:         string
}

// ── Selection ────────────────────────────────────────────────────────────────

export interface SelectedObject {
  handle:     string
  type:       string
  layer:      string
  properties: Record<string, string>
}

export interface SelectionPayload {
  objects: SelectedObject[]
}

// ── Chat ─────────────────────────────────────────────────────────────────────

export type MessageRole = 'user' | 'assistant' | 'system'

export interface ChatMessage {
  id:        string
  role:      MessageRole
  content:   string
  timestamp: number
  pending?:  boolean
  toolCalls?: ToolCall[]
}

export interface ToolCall {
  tool:    string
  input:   Record<string, unknown>
  success?: boolean
  message?: string
}

// ── Command result ────────────────────────────────────────────────────────────

export interface CommandResult {
  commandId: string
  success:   boolean
  message:   string
}

// ── Notification ──────────────────────────────────────────────────────────────

export type NotificationLevel = 'info' | 'warn' | 'error'

export interface Notification {
  id:      string
  level:   NotificationLevel
  message: string
}
