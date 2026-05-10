const { app, BrowserWindow, ipcMain, screen } = require('electron')
const { spawn } = require('child_process')
const fs = require('fs')
const path = require('path')

const isDev = !app.isPackaged && process.env.ELECTRON_RENDERER !== 'file'
let mainWindow
let overlayWindow
let backendProcess
let clickThrough = false

const backendUrl = process.env.NEUROTRADE_API_URL || 'http://127.0.0.1:8000'
process.env.NEUROTRADE_API_URL = backendUrl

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
  overlayWindow.setFullScreenable(false)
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
  startVisionBackend()
  createMainWindow()
  createOverlayWindow()
  autoStartVision()

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createMainWindow()
    }
  })
})

app.on('window-all-closed', () => {
  stopVisionBackend()
  if (process.platform !== 'darwin') {
    app.quit()
  }
})

app.on('before-quit', () => {
  stopVisionBackend()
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
ipcMain.handle('window:set-click-through', (_event, enabled) => {
  if (!overlayWindow) return false
  clickThrough = Boolean(enabled)
  overlayWindow.setIgnoreMouseEvents(clickThrough, { forward: true })
  return clickThrough
})
ipcMain.handle('window:get-runtime-status', async () => ({
  desktop: true,
  backendUrl,
  backendRunning: Boolean(backendProcess && !backendProcess.killed),
  clickThrough,
}))

ipcMain.handle('vision:start-live-reading', async () => {
  return startLiveVisionReading()
})

ipcMain.handle('vision:stop-live-reading', async () => {
  const status = await backendRequest('/api/v1/vision/stop', { method: 'POST' })
  broadcastReadingState(false, status)
  return status
})

async function startLiveVisionReading() {
  createOverlayWindow()
  await ensureBackendReady()
  const status = await backendRequest('/api/v1/vision/start', {
    method: 'POST',
    body: JSON.stringify({ mode: 'screen', monitor: 1 }),
  })
  broadcastReadingState(true, status)
  return status
}

async function autoStartVision(attempt = 1) {
  try {
    await startLiveVisionReading()
  } catch (error) {
    console.warn(`Unable to auto-start desktop vision attempt ${attempt}: ${error.message}`)
    if (attempt < 3) {
      setTimeout(() => {
        autoStartVision(attempt + 1)
      }, 5000)
    }
  }
}

async function backendRequest(pathname, options = {}) {
  const response = await fetch(`${backendUrl}${pathname}`, {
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

function startVisionBackend() {
  if (process.env.NEUROTRADE_SKIP_BACKEND === '1' || backendProcess) return

  const backendCwd = path.join(__dirname, '..', 'backend')
  const python = resolvePythonExecutable()
  if (!python || !fs.existsSync(backendCwd)) return

  const args = python.endsWith('py.exe')
    ? ['-3', '-m', 'uvicorn', 'app.main:app', '--host', '127.0.0.1', '--port', '8000']
    : ['-m', 'uvicorn', 'app.main:app', '--host', '127.0.0.1', '--port', '8000']

  backendProcess = spawn(python, args, {
    cwd: backendCwd,
    windowsHide: true,
    env: {
      ...process.env,
      PYTHONPATH: backendCwd,
      NEUROTRADE_DESKTOP: '1',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  })

  backendProcess.stdout?.on('data', (chunk) => {
    console.log(`[vision-backend] ${chunk}`)
  })
  backendProcess.stderr?.on('data', (chunk) => {
    console.warn(`[vision-backend] ${chunk}`)
  })
  backendProcess.on('exit', () => {
    backendProcess = null
  })
}

function stopVisionBackend() {
  if (!backendProcess) return
  backendProcess.kill()
  backendProcess = null
}

function resolvePythonExecutable() {
  const candidates = [
    process.env.NEUROTRADE_PYTHON,
    path.join(__dirname, '..', 'backend', 'venv', 'Scripts', 'python.exe'),
    path.join(__dirname, '..', '.venv', 'Scripts', 'python.exe'),
    'python',
    'py.exe',
  ].filter(Boolean)

  return candidates.find((candidate) => candidate === 'python' || candidate === 'py.exe' || fs.existsSync(candidate))
}

async function ensureBackendReady() {
  startVisionBackend()
  const deadline = Date.now() + 90000
  while (Date.now() < deadline) {
    try {
      const response = await fetch(`${backendUrl}/api/v1/live`)
      if (response.ok) return true
    } catch {
      /* backend still booting */
    }
    await new Promise((resolve) => setTimeout(resolve, 500))
  }
  return false
}
