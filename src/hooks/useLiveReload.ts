import { useEffect } from 'react'
import { listen } from '@tauri-apps/api/event'
import { useAppStore } from '@/state/store'
import { loadProjectFromDisk } from '@/project/loader'

/** Event the Rust watcher emits; payload is the changed relative paths. */
const PROJECT_CHANGED_EVENT = 'prezl://project-changed'

/**
 * Reload the open project when its files change on disk, keeping the
 * presenter on the same screen. The Rust side watches the folder, filters
 * out build output and dotfiles, and debounces; this hook re-reads the
 * project and swaps it in via `reloadProject`.
 *
 * A broken edit (half-typed YAML, an unbalanced directive) shows the usual
 * load-error overlay and leaves the last good copy on screen; the next good
 * save clears it.
 *
 * Off when `preferences.liveReload` is false, so a presenter can rule out a
 * background sync touching a live talk.
 */
export function useLiveReload() {
  useEffect(() => {
    let disposed = false
    let running = false
    let again = false

    const reload = async () => {
      if (running) {
        again = true
        return
      }
      running = true
      try {
        do {
          again = false
          const { project, preferences } = useAppStore.getState()
          const root = project?.rootPath
          if (!root || !preferences.liveReload) return
          const result = await loadProjectFromDisk(root)
          if (disposed) return
          // The project may have been closed or swapped while we read.
          if (useAppStore.getState().project?.rootPath !== root) return
          if ('error' in result) {
            useAppStore.getState().setLoadError(result.error)
          } else {
            useAppStore
              .getState()
              .reloadProject(result.project, result.rawFiles, result.binaryFiles)
            useAppStore.getState().setStatusMessage('Reloaded')
          }
        } while (again && !disposed)
      } finally {
        running = false
      }
    }

    const unlisten = listen<string[]>(PROJECT_CHANGED_EVENT, () => {
      void reload()
    })
    return () => {
      disposed = true
      void unlisten.then((off) => off())
    }
  }, [])
}
