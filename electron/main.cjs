const { app, BrowserWindow, ipcMain, screen } = require('electron')
const { spawn, spawnSync } = require('child_process')
const fs = require('fs')
const path = require('path')

const PROTOCOL = 'neurotrade'
const OVERLAY_SEARCH = 'overlay=1'
const OVERLAY_COMPACT_BOUNDS = { width: 390, height: 246 }
const OVERLAY_EXPANDED_BOUNDS = { width: 410, height: 720 }

const isDev = !app.isPackaged && process.env.ELECTRON_RENDERER !== 'file'
let mainWindow
let overlayWindow
let backendProcess
let visionStartPromise
let visionRetryTimer
let clickThrough = false
let overlayCompact = true

const backendUrl = process.env.NEUROTRADE_API_URL || 'http://127.0.0.1:8000'
process.env.NEUROTRADE_API_URL = backendUrl

let pendingOverlayLaunch = hasOverlayLaunchRequest(process.argv)
const gotSingleInstanceLock = app.requestSingleInstanceLock()

if (!gotSingleInstanceLock) {
  app.quit()
} else {
  app.on('second-instance', (_event, argv) => {
    if (hasOverlayLaunchRequest(argv)) {
      launchOverlayWhenReady()
      return
    }

    focusMainWindow()
  })

  app.on('open-url', (event, url) => {
    event.preventDefault()
    if (isOverlayProtocolUrl(url)) {
      launchOverlayWhenReady()
    }
  })

  app.whenReady().then(() => {
    registerProtocolHandler()

    if (pendingOverlayLaunch) {
      openOverlayAndStartVision()
    } else {
      createMainWindow()
    }

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        createMainWindow()
        return
      }

      if (overlayWindow && !overlayWindow.isDestroyed()) {
        if (typeof overlayWindow.showInactive === 'function') {
          overlayWindow.showInactive()
        } else {
          overlayWindow.show()
        }
      } else {
        focusMainWindow()
      }
    })
  })
}

function launchOverlayWhenReady() {
  pendingOverlayLaunch = true
  if (app.isReady()) {
    openOverlayAndStartVision()
  }
}

function registerProtocolHandler() {
  let registered = false
  if (process.defaultApp) {
    const entry = process.argv[1] ? path.resolve(process.argv[1]) : path.resolve('.')
    registered = app.setAsDefaultProtocolClient(PROTOCOL, process.execPath, [entry])
    writeRuntimeLog(`[protocol] electron default-app registration ${registered ? 'ok' : 'failed'}: ${process.execPath} ${entry}`)
    registerProtocolHandlerInRegistry(process.execPath, [entry])
    return
  }

  registered = app.setAsDefaultProtocolClient(PROTOCOL)
  writeRuntimeLog(`[protocol] app registration ${registered ? 'ok' : 'failed'}: ${process.execPath}`)
  registerProtocolHandlerInRegistry(process.execPath)
}

function registerProtocolHandlerInRegistry(executable, extraArgs = []) {
  if (process.platform !== 'win32' || !executable) {
    return false
  }

  const launcher = writeProtocolLauncher(executable, extraArgs)
  const command = launcher ? `"${launcher}" "%1"` : `"${executable}" "%1"`
  const baseKey = `HKCU\\Software\\Classes\\${PROTOCOL}`
  const commands = [
    ['add', baseKey, '/ve', '/d', 'URL:NeuroTrade AI Overlay', '/f'],
    ['add', baseKey, '/v', 'URL Protocol', '/d', '', '/f'],
    ['add', `${baseKey}\\DefaultIcon`, '/ve', '/d', `"${executable}",0`, '/f'],
    ['add', `${baseKey}\\shell\\open\\command`, '/ve', '/d', command, '/f'],
  ]

  try {
    for (const args of commands) {
      const result = spawnSync('reg.exe', args, { windowsHide: true })
      if (result.status !== 0) {
        writeRuntimeLog(`[protocol] registry command failed: reg ${args.join(' ')}`)
        return false
      }
    }
    writeRuntimeLog(`[protocol] registry handler registered: ${command}`)
    return true
  } catch (error) {
    writeRuntimeLog(`[protocol] registry registration failed: ${error.message}`)
    return false
  }
}

function writeProtocolLauncher(executable, extraArgs = []) {
  try {
    const launcher = path.join(app.getPath('userData'), `${PROTOCOL}-launcher.cmd`)
    const args = extraArgs.map((arg) => `"${arg}"`).join(' ')
    const script = [
      '@echo off',
      'set ELECTRON_RUN_AS_NODE=',
      `"${executable}" ${args} %*`,
      '',
    ].join('\r\n')
    fs.writeFileSync(launcher, script)
    return launcher
  } catch (error) {
    writeRuntimeLog(`[protocol] launcher script failed: ${error.message}`)
    return null
  }
}

function isOverlayProtocolUrl(value) {
  if (typeof value !== 'string' || !value.toLowerCase().startsWith(`${PROTOCOL}:`)) {
    return false
  }

  try {
    const parsed = new URL(value)
    const host = parsed.hostname.toLowerCase()
    const route = parsed.pathname.replace(/^\/+/, '').toLowerCase()
    return host === 'overlay' || route === 'overlay'
  } catch {
    return value.toLowerCase().includes('overlay')
  }
}

function hasOverlayLaunchRequest(argv = []) {
  return argv.some((arg) => arg === '--overlay' || isOverlayProtocolUrl(arg))
}

function rendererUrl(search = '') {
  const query = search ? `?${search.replace(/^\?/, '')}` : ''
  const baseUrl = (process.env.VITE_DEV_SERVER_URL || 'http://localhost:3000').replace(/\/$/, '')
  return `${baseUrl}/${query}`
}

function loadRenderer(window, search = '') {
  const normalizedSearch = search ? `?${search.replace(/^\?/, '')}` : ''

  window.webContents.on('did-fail-load', (_event, errorCode, errorDescription, validatedURL) => {
    writeRuntimeLog(`[renderer] failed to load ${validatedURL}: ${errorCode} ${errorDescription}`)
    if (!window.isDestroyed()) {
      window.show()
    }
  })
  window.webContents.on('render-process-gone', (_event, details) => {
    writeRuntimeLog(`[renderer] process gone: ${details.reason} exitCode=${details.exitCode}`)
  })
  window.webContents.on('console-message', (_event, level, message, line, sourceId) => {
    if (level >= 2) {
      writeRuntimeLog(`[renderer:console] ${sourceId}:${line} ${message}`)
    }
  })

  if (isDev) {
    window.loadURL(rendererUrl(normalizedSearch))
  } else {
    window.loadFile(
      path.join(__dirname, '..', 'dist', 'index.html'),
      normalizedSearch ? { search: normalizedSearch } : {}
    )
  }
}

function focusMainWindow() {
  if (!mainWindow || mainWindow.isDestroyed()) {
    createMainWindow()
    return
  }

  if (mainWindow.isMinimized()) {
    mainWindow.restore()
  }
  mainWindow.show()
  mainWindow.focus()
}

function createMainWindow() {
  if (mainWindow && !mainWindow.isDestroyed()) {
    focusMainWindow()
    return mainWindow
  }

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
      sandbox: true,
      backgroundThrottling: true,
      spellcheck: false,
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
    if (overlayWindow.isMinimized()) {
      overlayWindow.restore()
    }
    if (typeof overlayWindow.showInactive === 'function') {
      overlayWindow.showInactive()
    } else {
      overlayWindow.show()
    }
    overlayWindow.setAlwaysOnTop(true, 'screen-saver')
    return overlayWindow
  }

  const primaryDisplay = screen.getPrimaryDisplay()
  const workArea = primaryDisplay.workArea
  const bounds = overlayCompact ? OVERLAY_COMPACT_BOUNDS : OVERLAY_EXPANDED_BOUNDS

  overlayWindow = new BrowserWindow({
    width: bounds.width,
    height: bounds.height,
    x: Math.max(workArea.x + 24, workArea.x + workArea.width - bounds.width - 24),
    y: workArea.y + 40,
    minWidth: 340,
    minHeight: 150,
    maxWidth: 460,
    maxHeight: 760,
    frame: false,
    transparent: true,
    resizable: false,
    movable: true,
    alwaysOnTop: true,
    skipTaskbar: false,
    hasShadow: false,
    show: false,
    title: 'Ghost Vision AI - Trading Overlay',
    backgroundColor: '#00000000',
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      backgroundThrottling: false,
      spellcheck: false,
    },
  })

  overlayWindow.setAlwaysOnTop(true, 'screen-saver')
  if (typeof overlayWindow.setContentProtection === 'function') {
    overlayWindow.setContentProtection(true)
  }
  overlayWindow.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true })
  overlayWindow.setFullScreenable(false)

  overlayWindow.once('ready-to-show', () => {
    if (typeof overlayWindow?.showInactive === 'function') {
      overlayWindow.showInactive()
    } else {
      overlayWindow?.show()
    }
  })
  overlayWindow.on('closed', () => {
    overlayWindow = null
    clickThrough = false
  })

  loadRenderer(overlayWindow, OVERLAY_SEARCH)
  return overlayWindow
}

function setOverlayCompact(nextCompact) {
  overlayCompact = Boolean(nextCompact)
  if (!overlayWindow || overlayWindow.isDestroyed()) {
    return false
  }

  const nextBounds = overlayCompact ? OVERLAY_COMPACT_BOUNDS : OVERLAY_EXPANDED_BOUNDS
  const current = overlayWindow.getBounds()
  const display = screen.getDisplayMatching(current)
  const maxX = display.workArea.x + display.workArea.width - nextBounds.width - 8
  const maxY = display.workArea.y + display.workArea.height - nextBounds.height - 8

  overlayWindow.setBounds({
    x: Math.max(display.workArea.x + 8, Math.min(current.x, maxX)),
    y: Math.max(display.workArea.y + 8, Math.min(current.y, maxY)),
    width: nextBounds.width,
    height: nextBounds.height,
  }, true)
  return true
}

function openOverlayAndStartVision() {
  const window = createOverlayWindow()
  startVisionBackend()
  queueVisionStart().catch(() => {})
  return window
}

function queueVisionStart(attempt = 1) {
  if (visionStartPromise) {
    return visionStartPromise
  }

  windowClearVisionRetry()
  visionStartPromise = startLiveVisionReading()
    .catch((error) => {
      console.warn(`Unable to auto-start desktop vision attempt ${attempt}: ${error.message}`)
      if (attempt < 3) {
        visionRetryTimer = setTimeout(() => {
          queueVisionStart(attempt + 1).catch(() => {})
        }, 5000)
      }
      throw error
    })
    .finally(() => {
      visionStartPromise = null
    })

  return visionStartPromise
}

function windowClearVisionRetry() {
  if (visionRetryTimer) {
    clearTimeout(visionRetryTimer)
    visionRetryTimer = null
  }
}

function broadcastReadingState(isReading, status = null) {
  const payload = { isReading, status }
  overlayWindow?.webContents.send('vision:reading-state', payload)
  mainWindow?.webContents.send('vision:reading-state', payload)
}

function writeRuntimeLog(message) {
  const line = `[${new Date().toISOString()}] ${message}\n`
  try {
    fs.appendFileSync(path.join(app.getPath('userData'), 'desktop-runtime.log'), line)
  } catch {
    /* logging must never block the launcher */
  }
  console.log(message)
}

app.on('window-all-closed', () => {
  stopVisionBackend()
  if (process.platform !== 'darwin') {
    app.quit()
  }
})

app.on('before-quit', () => {
  windowClearVisionRetry()
  stopVisionBackend()
})

function handleIpc(channel, handler) {
  ipcMain.handle(channel, async (event, ...args) => {
    const senderWindow = BrowserWindow.fromWebContents(event.sender)
    if (!senderWindow || senderWindow.isDestroyed()) {
      throw new Error('Invalid IPC sender')
    }
    return handler(event, ...args)
  })
}

handleIpc('window:minimize', () => overlayWindow?.minimize())
handleIpc('window:close', () => overlayWindow?.close())
handleIpc('window:open-overlay', () => {
  openOverlayAndStartVision()
  return true
})
handleIpc('window:toggle-always-on-top', () => {
  if (!overlayWindow) return false
  const nextValue = !overlayWindow.isAlwaysOnTop()
  overlayWindow.setAlwaysOnTop(nextValue, 'screen-saver')
  return nextValue
})
handleIpc('window:set-click-through', (_event, enabled) => {
  if (!overlayWindow) return false
  clickThrough = Boolean(enabled)
  overlayWindow.setIgnoreMouseEvents(clickThrough, { forward: true })
  return clickThrough
})
handleIpc('window:set-overlay-compact', (_event, compact) => setOverlayCompact(Boolean(compact)))
handleIpc('window:get-runtime-status', async () => ({
  desktop: true,
  backendUrl,
  backendRunning: Boolean(backendProcess && !backendProcess.killed),
  clickThrough,
  overlayCompact,
}))

handleIpc('vision:start-live-reading', async () => {
  return startLiveVisionReading()
})

handleIpc('vision:stop-live-reading', async () => {
  const status = await backendRequest('/api/v1/vision/stop', { method: 'POST' })
  broadcastReadingState(false, status)
  return status
})

async function startLiveVisionReading() {
  createOverlayWindow()
  const backendReady = await ensureBackendReady()
  if (!backendReady) {
    throw new Error('Backend did not become ready within 90 seconds')
  }

  const currentStatus = await backendRequest('/api/v1/vision/status').catch(() => null)
  if (currentStatus?.active || currentStatus?.streaming) {
    broadcastReadingState(true, currentStatus)
    return currentStatus
  }

  const status = await backendRequest('/api/v1/vision/start', {
    method: 'POST',
    body: JSON.stringify({
      mode: 'active_window',
      monitor: 1,
      stream_interval_seconds: 0.2,
      ocr_interval_frames: 3,
      yolo_interval_frames: 4,
      strategy_mode: process.env.NEUROTRADE_STRATEGY_MODE || 'scalping',
    }),
  })
  broadcastReadingState(true, status)
  return status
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

  const backendCwd = resolveBackendRoot()
  const python = resolvePythonExecutable(backendCwd)
  if (!fs.existsSync(backendCwd)) {
    writeRuntimeLog(`[vision-backend] backend directory not found: ${backendCwd}`)
    return
  }
  if (!python) {
    writeRuntimeLog('[vision-backend] no Python runtime found')
    return
  }

  const args = path.basename(python).toLowerCase() === 'py.exe'
    ? ['-3', '-m', 'uvicorn', 'app.main:app', '--host', '127.0.0.1', '--port', '8000']
    : ['-m', 'uvicorn', 'app.main:app', '--host', '127.0.0.1', '--port', '8000']

  backendProcess = spawn(python, args, {
    cwd: backendCwd,
    windowsHide: true,
    env: {
      ...process.env,
      PYTHONPATH: backendCwd,
      YOLO_MODEL_PATH: resolveModelPath() || process.env.YOLO_MODEL_PATH || '',
      NEUROTRADE_DESKTOP: '1',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  })

  writeRuntimeLog(`[vision-backend] spawned ${python} ${args.join(' ')} cwd=${backendCwd}`)

  backendProcess.stdout?.on('data', (chunk) => {
    writeRuntimeLog(`[vision-backend:stdout] ${chunk.toString().trimEnd()}`)
  })
  backendProcess.stderr?.on('data', (chunk) => {
    writeRuntimeLog(`[vision-backend:stderr] ${chunk.toString().trimEnd()}`)
  })
  backendProcess.on('error', (error) => {
    writeRuntimeLog(`[vision-backend:error] ${error.message}`)
  })
  backendProcess.on('exit', (code, signal) => {
    writeRuntimeLog(`[vision-backend] exited code=${code} signal=${signal}`)
    backendProcess = null
  })
}

function stopVisionBackend() {
  if (!backendProcess) return
  backendProcess.kill()
  backendProcess = null
}

function resolveBackendRoot() {
  const packagedBackend = path.join(process.resourcesPath || '', 'backend')
  if (app.isPackaged && fs.existsSync(packagedBackend)) {
    return packagedBackend
  }

  return path.join(__dirname, '..', 'backend')
}

function resolveModelPath() {
  const candidates = [
    process.env.YOLO_MODEL_PATH,
    path.join(process.resourcesPath || '', 'best.pt'),
    path.join(process.resourcesPath || '', 'backend', 'best.pt'),
    path.join(__dirname, '..', 'best.pt'),
    path.join(__dirname, '..', 'vision', 'models', 'candlestick_yolov8_best.pt'),
  ].filter(Boolean)

  const match = candidates.find((candidate) => fs.existsSync(candidate))
  return match || null
}

function resolvePythonExecutable(backendCwd) {
  const candidates = [
    process.env.NEUROTRADE_PYTHON,
    path.join(backendCwd, 'venv', 'Scripts', 'python.exe'),
    path.join(process.resourcesPath || '', 'python', 'python.exe'),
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
