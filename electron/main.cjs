const { app, BrowserWindow, ipcMain, screen } = require('electron')
const path = require('path')

const isDev = !app.isPackaged
let mainWindow
let overlayWindow

function rendererUrl(search = '') {
  const query = search ? `?${search}` : ''
  const baseUrl = (process.env.VITE_DEV_SERVER_URL || 'http://localhost:3000').replace(/\/$/, '')
  return `${baseUrl}/${query}`
}

function loadRenderer(window, search = '') {
  if (isDev) {
    window.loadURL(rendererUrl(search))
  } else {
    window.loadFile(path.join(__dirname, '..', 'dist', 'index.html'), search ? { search } : {})
  }
}

function createMainWindow() {
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 920,
    minWidth: 1120,
    minHeight: 720,
    title: 'NeuroTrade AI',
    backgroundColor: '#020617',
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  })

  mainWindow.once('ready-to-show', () => mainWindow?.show())
  mainWindow.on('closed', () => {
    mainWindow = null
  })

  loadRenderer(mainWindow)
  return mainWindow
}

function createOverlayWindow() {
  if (overlayWindow && !overlayWindow.isDestroyed()) {
    overlayWindow.show()
    overlayWindow.focus()
    return overlayWindow
  }

  const primaryDisplay = screen.getPrimaryDisplay()
  const { width } = primaryDisplay.workAreaSize

  overlayWindow = new BrowserWindow({
    width: 410,
    height: 720,
    x: Math.max(24, width - 440),
    y: 40,
    minWidth: 360,
    minHeight: 480,
    maxWidth: 460,
    frame: false,
    transparent: true,
    resizable: true,
    alwaysOnTop: true,
    skipTaskbar: false,
    hasShadow: false,
    title: 'Ghost Vision AI - Trading Overlay',
    backgroundColor: '#00000000',
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  })

  overlayWindow.setAlwaysOnTop(true, 'screen-saver')
  overlayWindow.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true })
  overlayWindow.on('closed', () => {
    overlayWindow = null
  })

  loadRenderer(overlayWindow, 'overlay=1')
  return overlayWindow
}

function broadcastReadingState(isReading, status = null) {
  const payload = { isReading, status }
  overlayWindow?.webContents.send('vision:reading-state', payload)
  mainWindow?.webContents.send('vision:reading-state', payload)
}

app.whenReady().then(() => {
  createMainWindow()

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createMainWindow()
    }
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit()
  }
})

ipcMain.handle('window:minimize', () => overlayWindow?.minimize())
ipcMain.handle('window:close', () => overlayWindow?.close())
ipcMain.handle('window:open-overlay', () => {
  createOverlayWindow()
  return true
})
ipcMain.handle('window:toggle-always-on-top', () => {
  if (!overlayWindow) return false
  const nextValue = !overlayWindow.isAlwaysOnTop()
  overlayWindow.setAlwaysOnTop(nextValue, 'screen-saver')
  return nextValue
})

ipcMain.handle('vision:start-live-reading', async () => {
  createOverlayWindow()
  const status = await backendRequest('/api/v1/vision/start', {
    method: 'POST',
    body: JSON.stringify({ mode: 'screen', monitor: 1 }),
  })
  broadcastReadingState(true, status)
  return status
})

ipcMain.handle('vision:stop-live-reading', async () => {
  const status = await backendRequest('/api/v1/vision/stop', { method: 'POST' })
  broadcastReadingState(false, status)
  return status
})

async function backendRequest(pathname, options = {}) {
  const baseUrl = process.env.NEUROTRADE_API_URL || 'http://localhost:8000'
  const response = await fetch(`${baseUrl}${pathname}`, {
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
    ...options,
  })

  if (!response.ok) {
    throw new Error(`Backend request failed: ${response.status}`)
  }

  return response.json()
}
