import { create } from 'zustand'

const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now())

export const PERF_MODES = {
  production: {
    id: 'production',
    label: 'Production Overlay',
    description: 'Minimal readout, lowest renderer cost',
    backendProfile: 'production',
    wsBatchMs: 500,
    wsMinIntervalMs: 250,
    wsMaxQueue: 8,
    showProfiler: true,
    showDiagnostics: false,
    showAdvancedMetrics: false,
    productionOverlay: true,
    performanceSafeMode: true,
    enableGlowEffects: false,
    enableParticles: false,
    enableBackgroundEffects: false,
    enableAnimations: false,
    scanCounterIntervalMs: 0,
    signalHistoryLimit: 5,
    fpsTarget: 60,
    overlayRefreshMs: 1000,
  },
  safe: {
    id: 'safe',
    label: 'Performance Safe',
    description: 'Diagnostics, simulations, and expensive effects disabled',
    backendProfile: 'safe',
    wsBatchMs: 350,
    wsMinIntervalMs: 180,
    wsMaxQueue: 10,
    showProfiler: true,
    showDiagnostics: false,
    showAdvancedMetrics: false,
    productionOverlay: false,
    performanceSafeMode: true,
    enableGlowEffects: false,
    enableParticles: false,
    enableBackgroundEffects: false,
    enableAnimations: false,
    scanCounterIntervalMs: 0,
    signalHistoryLimit: 8,
    fpsTarget: 55,
    overlayRefreshMs: 700,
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
    productionOverlay: false,
    performanceSafeMode: false,
    enableGlowEffects: false,
    enableParticles: false,
    enableBackgroundEffects: true,
    enableAnimations: true,
    scanCounterIntervalMs: 5000,
    signalHistoryLimit: 15,
    fpsTarget: 45,
    overlayRefreshMs: 300,
  },
  full: {
    id: 'full',
    label: 'Full Diagnostics',
    description: 'Profiler plus deep diagnostic sections',
    backendProfile: 'full',
    wsBatchMs: 120,
    wsMinIntervalMs: 66,
    wsMaxQueue: 28,
    showProfiler: true,
    showDiagnostics: true,
    showAdvancedMetrics: true,
    productionOverlay: false,
    performanceSafeMode: false,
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
  config: { ...PERF_MODES.balanced },
  adaptiveEnabled: true,
  monitoring: false,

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

  setMode: (modeId) => {
    const preset = PERF_MODES[modeId]
    if (!preset) return
    set({ mode: modeId, config: { ...preset }, pipelineMode: preset.backendProfile })
    applyModeDataset(modeId)
  },

  setProfilerVisible: (visible) => {
    set((state) => ({ config: { ...state.config, showProfiler: Boolean(visible) } }))
  },

  setAdaptive: (enabled) => set({ adaptiveEnabled: Boolean(enabled) }),

  updateFps: ({ fps, droppedFramesDelta = 0 }) => {
    const state = get()
    set((current) => ({
      fps,
      droppedFrames: current.droppedFrames + droppedFramesDelta,
      lastProfilerUpdateAt: Date.now(),
    }))

    if (!state.adaptiveEnabled) return
    if (fps < 22 && state.mode !== 'production') {
      get().setMode('safe')
    } else if (fps < 30 && state.mode === 'full') {
      get().setMode('balanced')
    }
  },

  updateMemory: async () => {
    const heap = rendererHeapMB()
    let electronSnapshot = null
    try {
      electronSnapshot = await window.neuroTrade?.getPerformanceSnapshot?.()
    } catch {
      electronSnapshot = null
    }
    set({
      memoryMB: heap ?? electronSnapshot?.rendererMemoryMB ?? null,
      rendererMemoryMB: electronSnapshot?.rendererMemoryMB ?? heap ?? null,
      mainMemoryMB: electronSnapshot?.mainMemoryMB ?? null,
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
      lastProfilerUpdateAt: Date.now(),
    })
  },

  recordWsStats: (stats = {}) => {
    set((state) => ({
      wsQueueDepth: Number.isFinite(stats.queueDepth) ? stats.queueDepth : state.wsQueueDepth,
      wsDroppedMessages: Number.isFinite(stats.dropped) ? stats.dropped : state.wsDroppedMessages,
      wsMessagesReceived: Number.isFinite(stats.received) ? stats.received : state.wsMessagesReceived,
      websocketLatencyMs: Number.isFinite(stats.latencyMs) ? stats.latencyMs : state.websocketLatencyMs,
      lastProfilerUpdateAt: Date.now(),
    }))
  },

  startMonitoring: () => {
    if (get().monitoring) return
    set({ monitoring: true })
    applyModeDataset(get().mode)
    startFpsMonitor((metrics) => get().updateFps(metrics))
    get().updateMemory()
    const memInterval = window.setInterval(() => get().updateMemory(), 5000)
    set({ _memInterval: memInterval })
  },

  stopMonitoring: () => {
    stopFpsMonitor()
    const state = get()
    if (state._memInterval) window.clearInterval(state._memInterval)
    set({ monitoring: false, _memInterval: null })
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
}))
export const usePerfFps = () => usePerformanceStore((s) => s.fps)
export const usePerfMemory = () => usePerformanceStore((s) => s.memoryMB)
