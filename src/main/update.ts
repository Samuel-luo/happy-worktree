import { execFileSync } from 'child_process'
import { join } from 'path'
import { app, BrowserWindow, ipcMain } from 'electron'
import { is } from '@electron-toolkit/utils'
import electronUpdater from 'electron-updater'
import { loadSparkleBridgeForApp, type SparkleBridge } from 'electron-sparkle-updater'
import type { UpdateState } from '../shared/update.ts'

const { autoUpdater } = electronUpdater

let sparkle: SparkleBridge | null = null
let updateWindow: BrowserWindow | null = null
let mainWindow: BrowserWindow | null = null
let manualCheck = false
let installing = false

let state: UpdateState = {
  phase: 'idle',
  currentVersion: app.getVersion(),
  version: '',
  percent: 0,
  message: '',
  manual: false
}

function setState(patch: Partial<UpdateState>): void {
  state = { ...state, ...patch, currentVersion: app.getVersion(), manual: manualCheck }
  if (updateWindow && !updateWindow.isDestroyed()) {
    updateWindow.webContents.send('update:state', state)
  }
}

function loadUpdatePage(window: BrowserWindow): void {
  if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
    void window.loadURL(`${process.env['ELECTRON_RENDERER_URL']}/update.html`)
    return
  }
  void window.loadFile(join(__dirname, '../renderer/update.html'))
}

function openUpdateWindow(): void {
  if (updateWindow && !updateWindow.isDestroyed()) {
    updateWindow.show()
    updateWindow.focus()
    updateWindow.webContents.send('update:state', state)
    return
  }

  updateWindow = new BrowserWindow({
    width: 420,
    height: 260,
    resizable: false,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    show: false,
    autoHideMenuBar: true,
    backgroundColor: '#1b1d1f',
    title: '检查更新',
    parent: mainWindow ?? undefined,
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: false
    }
  })

  updateWindow.on('ready-to-show', () => {
    updateWindow?.show()
    updateWindow?.webContents.send('update:state', state)
  })
  updateWindow.on('closed', () => {
    updateWindow = null
  })
  loadUpdatePage(updateWindow)
}

function closeUpdateWindow(): void {
  if (updateWindow && !updateWindow.isDestroyed()) {
    updateWindow.close()
  }
  updateWindow = null
}

async function initSparkle(): Promise<void> {
  sparkle = await loadSparkleBridgeForApp((message) => {
    console.error(message)
  })
  if (!sparkle) {
    return
  }

  const plistPath = join(process.resourcesPath, '..', 'Info.plist')
  const appcastUrl = execFileSync(
    'plutil',
    ['-extract', 'SUFeedURL', 'raw', '-o', '-', plistPath],
    {
      encoding: 'utf8'
    }
  ).trim()
  const publicEdKey = execFileSync(
    'plutil',
    ['-extract', 'SUPublicEDKey', 'raw', '-o', '-', plistPath],
    { encoding: 'utf8' }
  ).trim()

  if (!appcastUrl || !publicEdKey || publicEdKey === 'SPARKLE_ED_PUBLIC_KEY_PLACEHOLDER') {
    console.error('Sparkle update feed is not configured')
    sparkle = null
    return
  }

  sparkle.setEventHandler((event) => {
    if (event.type === 'checking') {
      setState({ phase: 'checking', message: '正在检查更新…', percent: 0 })
      if (manualCheck) {
        openUpdateWindow()
      }
      return
    }
    if (event.type === 'update-available') {
      setState({
        phase: 'available',
        version: event.version ?? '',
        message: event.version ? `发现新版本 ${event.version}` : '发现新版本',
        percent: 0
      })
      openUpdateWindow()
      return
    }
    if (event.type === 'download-progress') {
      const extracting = event.phase === 'apply'
      setState({
        phase: extracting ? 'extracting' : 'downloading',
        percent: Math.round(event.percent ?? 0),
        message: extracting ? '正在准备更新…' : '正在下载更新…'
      })
      openUpdateWindow()
      return
    }
    if (event.type === 'update-downloaded') {
      setState({
        phase: 'downloaded',
        version: event.version ?? state.version,
        percent: 100,
        message: '更新已下载，安装后会重新打开应用'
      })
      openUpdateWindow()
      if (installing) {
        sparkle?.installUpdateNow()
      }
      return
    }
    if (event.type === 'update-not-available') {
      setState({
        phase: 'not-available',
        version: '',
        percent: 0,
        message: '当前已是最新版本'
      })
      if (manualCheck) {
        openUpdateWindow()
      }
      manualCheck = false
      return
    }
    if (event.type === 'error') {
      setState({
        phase: 'error',
        message: event.message || '检查更新失败'
      })
      if (manualCheck || updateWindow) {
        openUpdateWindow()
      }
      manualCheck = false
    }
  })

  if (!sparkle.init({ appcastUrl, publicEdKey })) {
    console.error('Sparkle failed to initialize')
    sparkle = null
    return
  }

  sparkle.setAutomaticChecks(true)
}

function initWindowsUpdater(): void {
  autoUpdater.autoDownload = true
  autoUpdater.autoInstallOnAppQuit = false
  autoUpdater.on('error', (error) => {
    setState({
      phase: 'error',
      message: error instanceof Error ? error.message : '检查更新失败'
    })
    if (manualCheck || updateWindow) {
      openUpdateWindow()
    }
    manualCheck = false
  })
  autoUpdater.on('checking-for-update', () => {
    setState({ phase: 'checking', message: '正在检查更新…', percent: 0 })
    if (manualCheck) {
      openUpdateWindow()
    }
  })
  autoUpdater.on('update-available', (info) => {
    setState({
      phase: 'available',
      version: info.version,
      message: `发现新版本 ${info.version}`,
      percent: 0
    })
    openUpdateWindow()
  })
  autoUpdater.on('download-progress', (progress) => {
    setState({
      phase: 'downloading',
      percent: Math.round(progress.percent),
      message: '正在下载更新…'
    })
    openUpdateWindow()
  })
  autoUpdater.on('update-downloaded', (info) => {
    setState({
      phase: 'downloaded',
      version: info.version,
      percent: 100,
      message: '更新已下载，安装后会重新打开应用'
    })
    openUpdateWindow()
    if (installing) {
      autoUpdater.quitAndInstall()
    }
  })
  autoUpdater.on('update-not-available', () => {
    setState({
      phase: 'not-available',
      version: '',
      percent: 0,
      message: '当前已是最新版本'
    })
    if (manualCheck) {
      openUpdateWindow()
    }
    manualCheck = false
  })
}

export function setUpdateMainWindow(window: BrowserWindow): void {
  mainWindow = window
  window.on('closed', () => {
    if (mainWindow === window) {
      mainWindow = null
    }
    closeUpdateWindow()
  })
}

export async function startUpdater(): Promise<void> {
  if (is.dev || !app.isPackaged) {
    return
  }
  if (process.platform === 'darwin') {
    await initSparkle()
    sparkle?.checkForUpdates()
    return
  }
  if (process.platform === 'win32') {
    initWindowsUpdater()
    void autoUpdater.checkForUpdates()
  }
}

export function checkForUpdatesManually(): void {
  manualCheck = true
  setState({
    phase: 'checking',
    version: '',
    percent: 0,
    message: '正在检查更新…',
    manual: true
  })
  openUpdateWindow()

  if (is.dev || !app.isPackaged) {
    setState({
      phase: 'unsupported',
      message: '开发模式不检查更新'
    })
    return
  }

  if (process.platform === 'darwin') {
    if (!sparkle) {
      setState({
        phase: 'unsupported',
        message: '当前环境无法检查更新'
      })
      return
    }
    sparkle.checkForUpdates()
    return
  }

  if (process.platform === 'win32') {
    void autoUpdater.checkForUpdates()
    return
  }

  setState({
    phase: 'unsupported',
    message: '当前系统暂不支持自动更新'
  })
}

function confirmUpdate(): void {
  installing = true
  if (state.phase === 'downloaded') {
    setState({ phase: 'installing', message: '正在安装更新…' })
    if (process.platform === 'darwin') {
      sparkle?.installUpdateNow()
      return
    }
    autoUpdater.quitAndInstall()
    return
  }

  setState({
    phase: state.phase === 'available' ? 'downloading' : state.phase,
    message: '正在下载更新…'
  })
}

function cancelUpdate(): void {
  installing = false
  manualCheck = false
  if (process.platform === 'darwin') {
    sparkle?.discardDownloadedUpdate()
  }
  closeUpdateWindow()
}

export function registerUpdateIpc(): void {
  ipcMain.handle('update:getState', () => state)
  ipcMain.handle('update:confirm', () => {
    confirmUpdate()
  })
  ipcMain.handle('update:cancel', () => {
    cancelUpdate()
  })
}
