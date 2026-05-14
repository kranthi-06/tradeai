const tauri = typeof window !== 'undefined' ? window.__TAURI__ : null
const invoke = tauri?.core?.invoke || tauri?.invoke
const listen = tauri?.event?.listen
const DRAG_SETTLE_MS = 180
let dragSettleTimer = null

function invokeCommand(command, args) {
  if (!invoke) {
    return Promise.reject(new Error('Tauri runtime is not available'))
  }
  return invoke(command, args)
}

function dispatchRuntimeEvent(name, detail) {
  window.dispatchEvent(new CustomEvent(name, { detail }))
}

function setNativeDragState(active, source = 'frontend') {
  window.clearTimeout(dragSettleTimer)
  document.documentElement.dataset.nativeDragging = active ? 'true' : 'false'
  dispatchRuntimeEvent('neurotrade:native-drag-state', { active, source, at: Date.now() })
}

function settleNativeDrag(source = 'frontend') {
  window.clearTimeout(dragSettleTimer)
  dragSettleTimer = window.setTimeout(() => {
    setNativeDragState(false, source)
  }, DRAG_SETTLE_MS)
}

function installNativeDragHandler() {
  if (window.__neuroTradeNativeDragInstalled) return
  window.__neuroTradeNativeDragInstalled = true

  window.addEventListener('pointerdown', (event) => {
    if (event.button !== 0) return
    if (event.target?.closest?.('.overlay-no-drag, button, input, select, textarea, a, [role="button"]')) {
      return
    }
    if (!event.target?.closest?.('.overlay-drag, [data-tauri-drag-region]')) {
      return
    }

    setNativeDragState(true, 'pointer')
    window.neuroTrade?.startNativeDrag?.()
      .catch(() => {})
      .finally(() => settleNativeDrag('pointer'))
  }, { capture: true })

  window.addEventListener('pointerup', () => settleNativeDrag('pointer'), { capture: true })
  window.addEventListener('blur', () => settleNativeDrag('blur'))
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible') settleNativeDrag('visibility')
  })
}

function installRuntimeEventForwarders() {
  if (!listen || window.__neuroTradeRuntimeForwardersInstalled) return
  window.__neuroTradeRuntimeForwardersInstalled = true

  listen('window:drag-state', (event) => {
    setNativeDragState(Boolean(event.payload?.active), 'tauri')
  }).catch(() => {})

  listen('runtime:startup-phase', (event) => {
    dispatchRuntimeEvent('neurotrade:startup-phase', event.payload || {})
  }).catch(() => {})

  listen('runtime:recovery', (event) => {
    dispatchRuntimeEvent('neurotrade:runtime-recovery', event.payload || {})
  }).catch(() => {})
}

function installTauriBridge() {
  if (!invoke || window.neuroTrade) return

  window.neuroTrade = {
    runtime: 'tauri',
    minimize: () => invokeCommand('window_minimize'),
    close: () => invokeCommand('window_close'),
    openOverlay: () => invokeCommand('window_open_overlay'),
    toggleAlwaysOnTop: () => invokeCommand('window_toggle_always_on_top'),
    setClickThrough: (enabled) => invokeCommand('window_set_click_through', { enabled: Boolean(enabled) }),
    setOverlayCompact: (compact) => invokeCommand('window_set_overlay_compact', { compact: Boolean(compact) }),
    getRuntimeStatus: () => invokeCommand('window_get_runtime_status'),
    getPerformanceSnapshot: () => invokeCommand('performance_get_snapshot'),
    startNativeDrag: () => invokeCommand('window_start_drag'),
    startLiveReading: () => invokeCommand('vision_start_live_reading'),
    stopLiveReading: () => invokeCommand('vision_stop_live_reading'),
    onNativeDragState: (callback) => {
      if (typeof callback !== 'function') return () => {}
      const handler = (event) => callback(event.detail)
      window.addEventListener('neurotrade:native-drag-state', handler)
      return () => window.removeEventListener('neurotrade:native-drag-state', handler)
    },
    onStartupPhase: (callback) => {
      if (typeof callback !== 'function') return () => {}
      const handler = (event) => callback(event.detail)
      window.addEventListener('neurotrade:startup-phase', handler)
      return () => window.removeEventListener('neurotrade:startup-phase', handler)
    },
    onRuntimeRecovery: (callback) => {
      if (typeof callback !== 'function') return () => {}
      const handler = (event) => callback(event.detail)
      window.addEventListener('neurotrade:runtime-recovery', handler)
      return () => window.removeEventListener('neurotrade:runtime-recovery', handler)
    },
    onLiveReadingState: (callback) => {
      if (typeof callback !== 'function' || !listen) return () => {}

      let disposed = false
      let unlisten = null
      listen('vision:reading-state', (event) => callback(event.payload))
        .then((unsubscribe) => {
          if (disposed) {
            unsubscribe()
            return
          }
          unlisten = unsubscribe
        })
        .catch(() => {})

      return () => {
        disposed = true
        unlisten?.()
      }
    },
  }

  installNativeDragHandler()
  installRuntimeEventForwarders()
}

installTauriBridge()
