const { contextBridge, ipcRenderer } = require('electron')

const CHANNELS = new Set([
  'window:minimize',
  'window:close',
  'window:open-overlay',
  'window:toggle-always-on-top',
  'window:set-click-through',
  'window:set-overlay-compact',
  'window:get-runtime-status',
  'performance:get-snapshot',
  'vision:start-live-reading',
  'vision:stop-live-reading',
])

function invoke(channel, ...args) {
  if (!CHANNELS.has(channel)) {
    return Promise.reject(new Error(`Blocked IPC channel: ${channel}`))
  }
  return ipcRenderer.invoke(channel, ...args)
}

contextBridge.exposeInMainWorld('neuroTrade', {
  minimize: () => invoke('window:minimize'),
  close: () => invoke('window:close'),
  openOverlay: () => invoke('window:open-overlay'),
  toggleAlwaysOnTop: () => invoke('window:toggle-always-on-top'),
  setClickThrough: (enabled) => invoke('window:set-click-through', Boolean(enabled)),
  setOverlayCompact: (compact) => invoke('window:set-overlay-compact', Boolean(compact)),
  getRuntimeStatus: () => invoke('window:get-runtime-status'),
  getPerformanceSnapshot: () => invoke('performance:get-snapshot'),
  startLiveReading: () => invoke('vision:start-live-reading'),
  stopLiveReading: () => invoke('vision:stop-live-reading'),
  onLiveReadingState: (callback) => {
    if (typeof callback !== 'function') return () => {}
    const listener = (_event, payload) => callback(payload)
    ipcRenderer.on('vision:reading-state', listener)
    return () => ipcRenderer.removeListener('vision:reading-state', listener)
  },
})
