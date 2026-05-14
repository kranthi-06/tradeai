import { create } from 'zustand'

const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now())

export const PERF_MODES = {
  ultra: {
    id: 'ultra',
    label: 'Ultra Performance',
    description: 'Minimal readout, lowest native overlay cost',
    backendProfile: 'ultra',
    wsBatchMs: 650,
    wsMinIntervalMs: 300,
    wsMaxQueue: 6,
    showProfiler: true,
    showDiagnostics: false,
    showAdvancedMetrics: false,
    ultraOverlay: true,
    lowLatencyMode: true,
    enableGlowEffects: false,
    enableParticles: false,
    enableBackgroundEffects: false,
    enableAnimations: false,
    scanCounterIntervalMs: 0,
    signalHistoryLimit: 5,
    fpsTarget: 60,
    overlayRefreshMs: 1200,
  },
  balanced: {
    id: 'balanced',
    label: 'Balanced',
    description: 'Essential signal context with guarded animation',
    backendProfile: 'balanced',
    wsBatchMs: 220,
    wsMinIntervalMs: 120,
    wsMaxQueue: 18,
    showProfiler: true,
    showDiagnostics: false,
    showAdvancedMetrics: true,
    ultraOverlay: false,
    lowLatencyMode: false,
    enableGlowEffects: false,
    enableParticles: false,
    enableBackgroundEffects: true,
    enableAnimations: true,
    scanCounterIntervalMs: 5000,
    signalHistoryLimit: 15,
    fpsTarget: 45,
    overlayRefreshMs: 300,
  },
  intelligence: {
    id: 'intelligence',
    label: 'Full Intelligence',
    description: 'Full realtime context and diagnostic intelligence',
    backendProfile: 'intelligence',
    wsBatchMs: 120,
    wsMinIntervalMs: 66,
    wsMaxQueue: 28,
    showProfiler: true,
    showDiagnostics: true,
    showAdvancedMetrics: true,
    ultraOverlay: false,
    lowLatencyMode: false,
    enableGlowEffects: true,
    enableParticles: false,
    enableBackgroundEffects: true,
    enableAnimations: true,
    scanCounterIntervalMs: 1200,
    signalHistoryLimit: 25,
    fpsTarget: 30,
    overlayRefreshMs: 120,
  },
}

const MODE_ALIASES = {
  production: 'ultra',
  safe: 'ultra',
  ultra_performance: 'ultra',
  full: 'intelligence',
  full_intelligence: 'intelligence',
}

function normalizeModeId(modeId) {
  return MODE_ALIASES[modeId] || modeId
}

const STARTUP_CONFIG = {
  wsBatchMs: 520,
  wsMinIntervalMs: 220,
  wsMaxQueue: 8,
  showProfiler: false,
  showDiagnostics: false,
  showAdvancedMetrics: false,
  enableGlowEffects: false,
  enableBackgroundEffects: false,
  enableAnimations: false,
  scanCounterIntervalMs: 0,
  overlayRefreshMs: 900,
  lowLatencyMode: true,
}

const DRAG_CONFIG = {
  wsBatchMs: 900,
  wsMinIntervalMs: 420,
  wsMaxQueue: 4,
  showProfiler: false,
  showDiagnostics: false,
  showAdvancedMetrics: false,
  enableGlowEffects: false,
  enableBackgroundEffects: false,
  enableAnimations: false,
  scanCounterIntervalMs: 0,
  overlayRefreshMs: 1600,
  lowLatencyMode: true,
}

const RECOVERY_CONFIG = {
  soft: {
    wsBatchMs: 420,
    wsMinIntervalMs: 180,
    wsMaxQueue: 10,
    showDiagnostics: false,
    enableGlowEffects: false,
    enableBackgroundEffects: false,
    enableAnimations: false,
    scanCounterIntervalMs: 0,
    overlayRefreshMs: 900,
    lowLatencyMode: true,
  },
  hard: {
    wsBatchMs: 800,
    wsMinIntervalMs: 360,
    wsMaxQueue: 5,
    showProfiler: false,
    showDiagnostics: false,
    showAdvancedMetrics: false,
    enableGlowEffects: false,
    enableParticles: false,
    enableBackgroundEffects: false,
    enableAnimations: false,
    scanCounterIntervalMs: 0,
    overlayRefreshMs: 1400,
    lowLatencyMode: true,
  },
}

function buildRuntimeConfig(modeId, runtime = {}) {
  const normalizedMode = normalizeModeId(modeId)
  const preset = PERF_MODES[normalizedMode] || PERF_MODES.balanced
  let config = { ...preset }

  if (runtime.startupPhase && runtime.startupPhase !== 'ready') {
    config = { ...config, ...STARTUP_CONFIG }
  }

  if (runtime.watchdogTier >= 2) {
    config = { ...config, ...RECOVERY_CONFIG.hard }
  } else if (runtime.watchdogTier === 1) {
    config = { ...config, ...RECOVERY_CONFIG.soft }
  }

  if (runtime.dragging) {
    config = { ...config, ...DRAG_CONFIG }
  }

  return config
}

function runtimeConfigPatch(state, patch = {}, modeId = state.mode) {
  const mode = normalizeModeId(modeId)
  const runtime = { ...state, ...patch, mode }
  const config = buildRuntimeConfig(mode, runtime)
  return {
    ...patch,
    mode,
    config,
    pipelineMode: config.backendProfile,
  }
}

function setDatasetFlag(key, value) {
  if (typeof document === 'undefined') return
  if (value === null || value === undefined || value === false) {
    delete document.documentElement.dataset[key]
    return
  }
  document.documentElement.dataset[key] = String(value)
}

const INITIAL_RUNTIME = { dragging: false, startupPhase: 'cold', watchdogTier: 0 }
const INITIAL_CONFIG = buildRuntimeConfig('balanced', INITIAL_RUNTIME)

let fpsFrameCount = 0
let fpsLastTime = now()
let fpsLastFrameTime = 0
let fpsRafId = null
let fpsUpdateInterval = null
let droppedFrameAccumulator = 0

function applyModeDataset(modeId) {
  if (typeof document === 'undefined') return
  document.documentElement.dataset.perfMode = modeId
}

function startFpsMonitor(onUpdate) {
  if (fpsRafId || typeof window === 'undefined') return

  const tick = (frameNow) => {
    fpsFrameCount += 1
    if (fpsLastFrameTime > 0) {
      const delta = frameNow - fpsLastFrameTime
      if (delta > 34) {
        droppedFrameAccumulator += Math.max(1, Math.round(delta / 16.7) - 1)
      }
    }
    fpsLastFrameTime = frameNow
    fpsRafId = window.requestAnimationFrame(tick)
  }
  fpsRafId = window.requestAnimationFrame(tick)

  fpsUpdateInterval = window.setInterval(() => {
    const current = now()
    const elapsed = current - fpsLastTime
    if (elapsed > 0) {
      const fps = Math.round((fpsFrameCount * 1000) / elapsed)
      onUpdate({ fps, droppedFramesDelta: droppedFrameAccumulator })
      fpsFrameCount = 0
      droppedFrameAccumulator = 0
      fpsLastTime = current
    }
  }, 1000)
}

function stopFpsMonitor() {
  if (typeof window === 'undefined') return
  if (fpsRafId) {
    window.cancelAnimationFrame(fpsRafId)
    fpsRafId = null
  }
  if (fpsUpdateInterval) {
    window.clearInterval(fpsUpdateInterval)
    fpsUpdateInterval = null
  }
  fpsFrameCount = 0
  fpsLastFrameTime = 0
  droppedFrameAccumulator = 0
}

function rendererHeapMB() {
  if (typeof performance === 'undefined' || !performance.memory) return null
  return Math.round(performance.memory.usedJSHeapSize / 1048576)
}

export const usePerformanceStore = create((set, get) => ({
  mode: 'balanced',
  config: INITIAL_CONFIG,
  adaptiveEnabled: true,
  monitoring: false,
  dragging: false,
  startupPhase: 'cold',
  watchdogTier: 0,
  recoveryReason: null,
  preRecoveryMode: null,
  lastRecoveryAt: null,

  fps: null,
  renderTimeMs: null,
  renderBaseTimeMs: null,
  renderCount: 0,
  droppedFrames: 0,
  memoryMB: null,
  rendererMemoryMB: null,
  mainMemoryMB: null,

  captureFps: null,
  captureLatencyMs: null,
  inferenceLatencyMs: null,
  processingLatencyMs: null,
  ocrLatencyMs: null,
  websocketLatencyMs: null,
  wsQueueDepth: 0,
  wsDroppedMessages: 0,
  wsMessagesReceived: 0,
  skippedFrames: 0,
  inactiveFrames: 0,
  backendDroppedFrames: 0,
  adaptiveIntervalMs: null,
  idleMode: false,
  pipelineMode: 'balanced',
  lastProfilerUpdateAt: null,
  lastWsStatsAt: null,
  lastSignalAt: null,

  setMode: (modeId) => {
    const normalizedMode = normalizeModeId(modeId)
    const preset = PERF_MODES[normalizedMode]
    if (!preset) return
    set((state) => runtimeConfigPatch(state, {}, normalizedMode))
    applyModeDataset(normalizedMode)
  },

  setProfilerVisible: (visible) => {
    set((state) => ({ config: { ...state.config, showProfiler: Boolean(visible) } }))
  },

  setAdaptive: (enabled) => set({ adaptiveEnabled: Boolean(enabled) }),

  setDragging: (dragging) => {
    const active = Boolean(dragging)
    setDatasetFlag('nativeDragging', active ? 'true' : false)
    set((state) => runtimeConfigPatch(state, { dragging: active }))
  },

  setStartupPhase: (startupPhase) => {
    setDatasetFlag('startupPhase', startupPhase || false)
    set((state) => runtimeConfigPatch(state, { startupPhase: startupPhase || 'ready' }))
  },

  recordRuntimeRecovery: (reason, tier = 1) => {
    const normalizedTier = Math.max(1, Math.min(2, Number(tier) || 1))
    const nowMs = Date.now()
    let appliedMode = null
    setDatasetFlag('watchdogTier', normalizedTier)
    set((state) => {
      const nextMode = normalizedTier >= 2
        ? 'ultra'
        : state.mode === 'intelligence'
          ? 'balanced'
          : state.mode
      appliedMode = nextMode
      return runtimeConfigPatch(
        state,
        {
          watchdogTier: Math.max(state.watchdogTier || 0, normalizedTier),
          recoveryReason: reason,
          preRecoveryMode: state.preRecoveryMode || state.mode,
          lastRecoveryAt: nowMs,
        },
        nextMode
      )
    })
    if (appliedMode) applyModeDataset(appliedMode)
  },

  clearRuntimeRecovery: () => {
    setDatasetFlag('watchdogTier', false)
    let restoredMode = null
    set((state) => {
      restoredMode = state.preRecoveryMode || state.mode
      return runtimeConfigPatch(
        state,
        { watchdogTier: 0, recoveryReason: null, preRecoveryMode: null },
        restoredMode
      )
    })
    if (restoredMode) applyModeDataset(restoredMode)
  },

  updateFps: ({ fps, droppedFramesDelta = 0 }) => {
    const state = get()
    set((current) => ({
      fps,
      droppedFrames: current.droppedFrames + droppedFramesDelta,
      lastProfilerUpdateAt: Date.now(),
    }))

    if (!state.adaptiveEnabled || state.dragging) return
    if (fps > 0 && fps < 18) {
      get().recordRuntimeRecovery('fps-collapse', 2)
      return
    }
    if (fps < 22 && state.mode !== 'ultra') {
      get().setMode('ultra')
    } else if (fps < 30 && state.mode === 'intelligence') {
      get().setMode('balanced')
    }
  },

  updateMemory: async () => {
    const heap = rendererHeapMB()
    let nativeSnapshot = null
    try {
      nativeSnapshot = await window.neuroTrade?.getPerformanceSnapshot?.()
    } catch {
      nativeSnapshot = null
    }
    set({
      memoryMB: heap ?? nativeSnapshot?.rendererMemoryMB ?? null,
      rendererMemoryMB: nativeSnapshot?.rendererMemoryMB ?? heap ?? null,
      mainMemoryMB: nativeSnapshot?.mainMemoryMB ?? null,
    })
  },

  recordRender: ({ actualDuration, baseDuration }) => {
    const actual = Number(actualDuration)
    const base = Number(baseDuration)
    set((state) => ({
      renderTimeMs: Number.isFinite(actual)
        ? Math.round(((state.renderTimeMs ?? actual) * 0.75 + actual * 0.25) * 10) / 10
        : state.renderTimeMs,
      renderBaseTimeMs: Number.isFinite(base) ? Math.round(base * 10) / 10 : state.renderBaseTimeMs,
      renderCount: state.renderCount + 1,
      lastProfilerUpdateAt: Date.now(),
    }))
  },

  recordSignalMetrics: (signal = {}) => {
    set({
      captureFps: signal.captureFps ?? null,
      captureLatencyMs: signal.captureLatencyMs ?? null,
      inferenceLatencyMs: signal.inferenceLatencyMs ?? null,
      processingLatencyMs: signal.processingLatencyMs ?? null,
      ocrLatencyMs: signal.ocrLatencyMs ?? null,
      websocketLatencyMs: signal.websocketLatencyMs ?? null,
      skippedFrames: signal.skippedFrameCount ?? get().skippedFrames,
      inactiveFrames: signal.inactiveFrameCount ?? get().inactiveFrames,
      backendDroppedFrames: signal.droppedFrameCount ?? get().backendDroppedFrames,
      adaptiveIntervalMs: signal.adaptiveIntervalMs ?? null,
      idleMode: Boolean(signal.idleMode),
      pipelineMode: signal.performanceMode || get().pipelineMode,
      lastSignalAt: Date.now(),
      lastProfilerUpdateAt: Date.now(),
    })
  },

  recordWsStats: (stats = {}) => {
    const nowMs = Date.now()
    set((state) => ({
      wsQueueDepth: Number.isFinite(stats.queueDepth) ? stats.queueDepth : state.wsQueueDepth,
      wsDroppedMessages: Number.isFinite(stats.dropped) ? stats.dropped : state.wsDroppedMessages,
      wsMessagesReceived: Number.isFinite(stats.received) ? stats.received : state.wsMessagesReceived,
      websocketLatencyMs: Number.isFinite(stats.latencyMs) ? stats.latencyMs : state.websocketLatencyMs,
      lastWsStatsAt: nowMs,
      lastProfilerUpdateAt: Date.now(),
    }))
  },

  runWatchdog: () => {
    const state = get()
    if (state.dragging) return

    const nowMs = Date.now()
    const memory = state.rendererMemoryMB ?? state.memoryMB
    if (state.fps > 0 && state.fps < 18) {
      get().recordRuntimeRecovery('fps-collapse', 2)
      return
    }
    if (Number.isFinite(memory) && memory > 850) {
      get().recordRuntimeRecovery('memory-spike', memory > 1150 ? 2 : 1)
      return
    }
    if (state.wsMessagesReceived > 0 && state.lastWsStatsAt && nowMs - state.lastWsStatsAt > 45000) {
      get().recordRuntimeRecovery('websocket-stall', 1)
      return
    }
    if (state.lastSignalAt && nowMs - state.lastSignalAt > 65000 && state.wsMessagesReceived > 0) {
      get().recordRuntimeRecovery('signal-stall', 1)
      return
    }
    if (state.watchdogTier > 0 && state.lastRecoveryAt && nowMs - state.lastRecoveryAt > 30000) {
      get().clearRuntimeRecovery()
    }
  },

  startMonitoring: () => {
    if (get().monitoring) return
    set({ monitoring: true })
    applyModeDataset(get().mode)
    startFpsMonitor((metrics) => get().updateFps(metrics))
    get().updateMemory()
    const memInterval = window.setInterval(() => get().updateMemory(), 5000)
    const watchdogInterval = window.setInterval(() => get().runWatchdog(), 5000)
    set({ _memInterval: memInterval, _watchdogInterval: watchdogInterval })
  },

  stopMonitoring: () => {
    stopFpsMonitor()
    const state = get()
    if (state._memInterval) window.clearInterval(state._memInterval)
    if (state._watchdogInterval) window.clearInterval(state._watchdogInterval)
    set({ monitoring: false, _memInterval: null, _watchdogInterval: null })
  },
}))

export const usePerfConfig = () => usePerformanceStore((s) => s.config)
export const usePerfMode = () => usePerformanceStore((s) => s.mode)
export const usePerfStats = () => usePerformanceStore((s) => ({
  fps: s.fps,
  renderTimeMs: s.renderTimeMs,
  droppedFrames: s.droppedFrames,
  memoryMB: s.memoryMB,
  rendererMemoryMB: s.rendererMemoryMB,
  mainMemoryMB: s.mainMemoryMB,
  captureFps: s.captureFps,
  captureLatencyMs: s.captureLatencyMs,
  inferenceLatencyMs: s.inferenceLatencyMs,
  processingLatencyMs: s.processingLatencyMs,
  ocrLatencyMs: s.ocrLatencyMs,
  websocketLatencyMs: s.websocketLatencyMs,
  wsQueueDepth: s.wsQueueDepth,
  wsDroppedMessages: s.wsDroppedMessages,
  skippedFrames: s.skippedFrames,
  inactiveFrames: s.inactiveFrames,
  backendDroppedFrames: s.backendDroppedFrames,
  adaptiveIntervalMs: s.adaptiveIntervalMs,
  idleMode: s.idleMode,
  pipelineMode: s.pipelineMode,
  dragging: s.dragging,
  startupPhase: s.startupPhase,
  watchdogTier: s.watchdogTier,
  recoveryReason: s.recoveryReason,
}))
export const usePerfFps = () => usePerformanceStore((s) => s.fps)
export const usePerfMemory = () => usePerformanceStore((s) => s.memoryMB)
