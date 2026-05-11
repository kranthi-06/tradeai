const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('neuroTrade', {
  minimize: () => ipcRenderer.invoke('window:minimize'),
  close: () => ipcRenderer.invoke('window:close'),
  openOverlay: () => ipcRenderer.invoke('window:open-overlay'),
  toggleAlwaysOnTop: () => ipcRenderer.invoke('window:toggle-always-on-top'),
  setClickThrough: (enabled) => ipcRenderer.invoke('window:set-click-through', enabled),
  setOverlayCompact: (compact) => ipcRenderer.invoke('window:set-overlay-compact', compact),
  getRuntimeStatus: () => ipcRenderer.invoke('window:get-runtime-status'),
  startLiveReading: () => ipcRenderer.invoke('vision:start-live-reading'),
  stopLiveReading: () => ipcRenderer.invoke('vision:stop-live-reading'),
  onLiveReadingState: (callback) => {
    const listener = (_event, payload) => callback(payload)
    ipcRenderer.on('vision:reading-state', listener)
    return () => ipcRenderer.removeListener('vision:reading-state', listener)
  },
})
