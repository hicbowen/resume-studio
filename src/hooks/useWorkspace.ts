import { useCallback, useEffect, useRef, useState } from 'react'
import { cloneResumeData, createBlankResume, type ResumeData, type ResumeWorkspace } from '../resume/model'
import { loadWorkspace, parseWorkspaceRaw, saveWorkspace, STORAGE_KEY } from '../resume/storage'

type WorkspaceState = {
  workspace: ResumeWorkspace
  past: ResumeData[]
  future: ResumeData[]
}

const MAX_HISTORY = 50
const COALESCE_MS = 650

export function useWorkspace(onNotice: (message: string) => void) {
  const [state, setState] = useState<WorkspaceState>(() => ({
    workspace: loadWorkspace(),
    past: [],
    future: [],
  }))
  const workspaceRef = useRef(state.workspace)
  const dirtyRef = useRef(false)
  const lastEditTimeRef = useRef(0)
  const hasHydratedRef = useRef(false)

  useEffect(() => {
    workspaceRef.current = state.workspace
  }, [state.workspace])

  const workspace = state.workspace
  const activeDocument = workspace.documents.find((document) => document.id === workspace.activeId) ?? workspace.documents[0]
  const data = activeDocument?.data ?? createBlankResume()

  const flushSave = useCallback(() => {
    if (!dirtyRef.current) return
    try {
      saveWorkspace(workspaceRef.current)
      dirtyRef.current = false
    } catch {
      onNotice('浏览器本地存储空间不足或不可用，请先导出 JSON 备份。')
    }
  }, [onNotice])

  useEffect(() => {
    if (!hasHydratedRef.current) {
      hasHydratedRef.current = true
      return
    }
    dirtyRef.current = true
    const timeout = window.setTimeout(flushSave, 350)
    return () => window.clearTimeout(timeout)
  }, [workspace, flushSave])

  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') flushSave()
    }
    window.addEventListener('pagehide', flushSave)
    document.addEventListener('visibilitychange', handleVisibilityChange)
    return () => {
      window.removeEventListener('pagehide', flushSave)
      document.removeEventListener('visibilitychange', handleVisibilityChange)
    }
  }, [flushSave])

  useEffect(() => {
    const handleStorage = (event: StorageEvent) => {
      if (event.key !== STORAGE_KEY || !event.newValue) return
      try {
        const synced = parseWorkspaceRaw(event.newValue)
        if (!synced) return
        dirtyRef.current = false
        lastEditTimeRef.current = 0
        setState({ workspace: synced, past: [], future: [] })
        onNotice('已同步其他标签页中的简历更改。')
      } catch {
        // Ignore malformed external updates.
      }
    }
    window.addEventListener('storage', handleStorage)
    return () => window.removeEventListener('storage', handleStorage)
  }, [onNotice])

  const setWorkspace = useCallback((updater: ResumeWorkspace | ((current: ResumeWorkspace) => ResumeWorkspace)) => {
    lastEditTimeRef.current = 0
    setState((current) => {
      const nextWorkspace = typeof updater === 'function' ? updater(current.workspace) : updater
      const switched = nextWorkspace.activeId !== current.workspace.activeId
      return {
        workspace: nextWorkspace,
        past: switched ? [] : current.past,
        future: switched ? [] : current.future,
      }
    })
  }, [])

  const updateData = useCallback((updater: (current: ResumeData) => ResumeData, options?: { discrete?: boolean }) => {
    const now = Date.now()
    const shouldCoalesce = !options?.discrete && now - lastEditTimeRef.current < COALESCE_MS
    lastEditTimeRef.current = options?.discrete ? 0 : now

    setState((current) => {
      const target = current.workspace.documents.find((document) => document.id === current.workspace.activeId)
      if (!target) return current
      const nextData = updater(target.data)
      if (nextData === target.data) return current
      const snapshot = cloneResumeData(target.data)
      const nextPast = shouldCoalesce && current.past.length > 0
        ? current.past
        : [...current.past, snapshot].slice(-MAX_HISTORY)

      return {
        workspace: {
          ...current.workspace,
          documents: current.workspace.documents.map((document) => document.id === target.id
            ? { ...document, data: nextData, updatedAt: new Date().toISOString() }
            : document),
        },
        past: nextPast,
        future: [],
      }
    })
  }, [])

  const canUndo = state.past.length > 0
  const canRedo = state.future.length > 0

  const undo = useCallback(() => {
    lastEditTimeRef.current = 0
    setState((current) => {
      if (current.past.length === 0) return current
      const target = current.workspace.documents.find((document) => document.id === current.workspace.activeId)
      if (!target) return current
      const previousData = current.past[current.past.length - 1]
      const currentSnapshot = cloneResumeData(target.data)
      return {
        workspace: {
          ...current.workspace,
          documents: current.workspace.documents.map((document) => document.id === target.id
            ? { ...document, data: previousData, updatedAt: new Date().toISOString() }
            : document),
        },
        past: current.past.slice(0, -1),
        future: [currentSnapshot, ...current.future].slice(0, MAX_HISTORY),
      }
    })
  }, [])

  const redo = useCallback(() => {
    lastEditTimeRef.current = 0
    setState((current) => {
      if (current.future.length === 0) return current
      const target = current.workspace.documents.find((document) => document.id === current.workspace.activeId)
      if (!target) return current
      const nextData = current.future[0]
      const currentSnapshot = cloneResumeData(target.data)
      return {
        workspace: {
          ...current.workspace,
          documents: current.workspace.documents.map((document) => document.id === target.id
            ? { ...document, data: nextData, updatedAt: new Date().toISOString() }
            : document),
        },
        past: [...current.past, currentSnapshot].slice(-MAX_HISTORY),
        future: current.future.slice(1),
      }
    })
  }, [])

  return {
    workspace,
    setWorkspace,
    activeDocument,
    data,
    updateData,
    canUndo,
    canRedo,
    undo,
    redo,
    flushSave,
  }
}
