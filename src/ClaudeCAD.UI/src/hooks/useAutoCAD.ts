import { useEffect, useState, useCallback } from 'react'
import { ipc } from '../services/ipc'
import type { DrawingContext, SelectionPayload, CommandResult } from '../types'

export function useDrawingContext() {
  const [context, setContext] = useState<DrawingContext | null>(null)

  useEffect(() => {
    const unsub = ipc.on('DRAWING_CONTEXT_UPDATE', msg => {
      setContext(msg.payload as DrawingContext)
    })

    // Request immediately on mount
    ipc.send('GET_DRAWING_CONTEXT')

    return unsub
  }, [])

  const refresh = useCallback(() => ipc.send('GET_DRAWING_CONTEXT'), [])

  return { context, refresh }
}

export function useSelection() {
  const [selection, setSelection] = useState<SelectionPayload>({ objects: [] })

  useEffect(() => {
    const unsub = ipc.on('SELECTION_CHANGED', msg => {
      setSelection(msg.payload as SelectionPayload)
    })
    ipc.send('GET_SELECTION')
    return unsub
  }, [])

  return selection
}

export function useCommandExecutor() {
  const execute = useCallback(async (command: string, args?: string): Promise<CommandResult> => {
    const id = ipc.send('EXECUTE_COMMAND', { command, args: args ?? '' })
    const response = await ipc.once('COMMAND_RESULT', id)
    return response.payload as CommandResult
  }, [])

  return { execute }
}
