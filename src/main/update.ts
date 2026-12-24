import { execFileSync } from 'child_process'
import { join } from 'path'
import { app, BrowserWindow, ipcMain } from 'electron'
import { is } from '@electron-toolkit/utils'
import electronUpdater from 'electron-updater'
import type { CancellationToken, UpdateCheckResult, UpdateInfo } from 'electron-updater'
import { loadSparkleBridgeForApp, type SparkleBridge } from 'electron-sparkle-updater'
import type { UpdateState } from '../shared/update.ts'
import { t } from './i18n.ts'

const { autoUpdater } = electronUpdater

let sparkle: SparkleBridge | null = null
let updateWindow: BrowserWindow | null = null
let mainWindow: BrowserWindow | null = null
let manualCheck = false
let installing = false
let downloadCancelled = false
let replacingStaleUpdate = false
let dropNextSparkleError = false
let replacedSparkleVersion = ''
let sparkleUpdateEpoch = 0
let appcastUrl = ''
let windowsCancellation: CancellationToken | null = null

let state: UpdateState = {
  phase: 'idle',
  currentVersion: app.getVersion(),
  version: '',
  percent: 0,
  message: '',
  manual: false,
  background: false
}

function isUpdateWindowOpen(): boolean {
  return Boolean(updateWindow && !updateWindow.isDestroyed())
}

function hasPendingUpdate(): boolean {
  return ['downloading', 'extracting', 'downloaded', 'installing'].includes(state.phase)
}

function sendUpdateState(window: BrowserWindow): void {
  if (window.isDestroyed() || window.webContents.isDestroyed()) {
    return
  }
  window.webContents.send('update:state', state)
}

function broadcastState(): void {
  for (const window of BrowserWindow.getAllWindows()) {
    sendUpdateState(window)
  }
}

function setState(patch: Partial<UpdateState>): void {
  const next: UpdateState = {
    ...state,
    ...patch,
    currentVersion: app.getVersion(),
    manual: manualCheck
  }
  if (
    next.phase === state.phase &&
    next.version === state.version &&
    next.percent === state.percent &&
    next.message === state.message &&
    next.manual === state.manual &&
    next.background === state.background &&
    next.currentVersion === state.currentVersion
  ) {
    return
  }
  state = next
  broadcastState()
}

function readPercent(percent: number | undefined): number {
  if (typeof percent !== 'number' || Number.isNaN(percent)) {
    return state.percent
  }
  return Math.round(Math.min(100, Math.max(0, percent)))
}

function versionParts(version: string): number[] {
  return version
    .trim()
    .replace(/^v/i, '')
    .split('.')
    .map((part) => {
      const value = Number.parseInt(part, 10)
      return Number.isFinite(value) ? value : 0
    })
}

function isNewerVersion(latest: string, current: string): boolean {
  const left = versionParts(latest)
  const right = versionParts(current)
  const length = Math.max(left.length, right.length)
  for (let index = 0; index < length; index += 1) {
    const next = left[index] ?? 0
    const previous = right[index] ?? 0
    if (next > previous) {
      return true
    }
    if (next < previous) {
      return false
    }
  }
  return false
}

async function fetchLatestSparkleVersion(): Promise<string | null> {
  if (!appcastUrl) {
    return null
  }
  const response = await fetch(appcastUrl)
  if (!response.ok) {
    return null
  }
  const item = (await response.text()).match(/<item\b[\s\S]*?<\/item>/i)?.[0]
  if (!item) {
    return null
  }
  const version =
    item.match(/sparkle:shortVersionString="([^"]+)"/i)?.[1] ??
    item.match(/<sparkle:shortVersionString>([^<]+)/i)?.[1] ??
    item.match(/sparkle:version="([^"]+)"/i)?.[1] ??
    item.match(/<sparkle:version>([^<]+)/i)?.[1]
  return version?.trim() || null
}

function presentOrReplaceSparkleUpdate(version: string, present: () => void): void {
  if (installing || !version) {
    present()
    return
  }
  const epoch = ++sparkleUpdateEpoch
  void fetchLatestSparkleVersion()
    .then((latest) => {
      if (downloadCancelled || epoch !== sparkleUpdateEpoch) {
        return
      }
      if (latest && isNewerVersion(latest, version)) {
        if (replacedSparkleVersion === version) {
          replacedSparkleVersion = ''
          present()
          return
        }
        replacedSparkleVersion = version
        replaceStaleSparkleUpdate()
        return
      }
      replacedSparkleVersion = ''
      replacingStaleUpdate = false
      dropNextSparkleError = false
      present()
    })
    .catch(() => {
      if (downloadCancelled || epoch !== sparkleUpdateEpoch) {
        return
      }
      replacingStaleUpdate = false
      present()
    })
}

function replaceStaleSparkleUpdate(): void {
  if (replacingStaleUpdate || hasPendingUpdate()) {
    return
  }
  sparkleUpdateEpoch += 1
  replacingStaleUpdate = true
  dropNextSparkleError = true
  installing = false
  sparkle?.cancelDownload()
  sparkle?.discardDownloadedUpdate()
  setState({
    phase: 'checking',
    version: '',
    percent: 0,
    message: t('update.checking'),
    background: false
  })
  sparkle?.checkForUpdates()
}

function loadUpdatePage(window: BrowserWindow): void {
  if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
    void window.loadURL(`${process.env['ELECTRON_RENDERER_URL']}/update.html`)
    return
  }
  void window.loadFile(join(__dirname, '../renderer/update.html'))
}

function openUpdateWindow(): void {
  if (isUpdateWindowOpen() && updateWindow) {
    updateWindow.show()
    updateWindow.focus()
    sendUpdateState(updateWindow)
    if (state.background) {
      setState({ background: false })
    }
    return
  }

  updateWindow = new BrowserWindow({
    width: 420,
    height: 180,
    useContentSize: true,
    resizable: false,
    minimizable: false,
    maximizable: false,
    closable: false,
    fullscreenable: false,
    show: false,
    autoHideMenuBar: true,
    backgroundColor: '#1b1d1f',
    title: t('update.title'),
    parent: mainWindow ?? undefined,
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: false
    }
  })

  if (process.platform === 'darwin') {
    updateWindow.setWindowButtonVisibility(false)
  }

  updateWindow.on('ready-to-show', () => {
    updateWindow?.show()
    if (updateWindow) {
      sendUpdateState(updateWindow)
    }
  })
  updateWindow.on('close', (event) => {
    if (updateWindow && !updateWindow.isClosable()) {
      event.preventDefault()
    }
  })
  updateWindow.on('closed', () => {
    updateWindow = null
    if (['available', 'downloading', 'extracting', 'downloaded', 'error'].includes(state.phase)) {
      setState({ background: true })
    }
  })
  if (state.background) {
    setState({ background: false })
  }
  loadUpdatePage(updateWindow)
}

function closeUpdateWindow(): void {
  if (updateWindow && !updateWindow.isDestroyed()) {
    updateWindow.setClosable(true)
    updateWindow.close()
  }
  updateWindow = null
}

function resetIdleState(): void {
  installing = false
  manualCheck = false
  windowsCancellation = null
  replacingStaleUpdate = false
  dropNextSparkleError = false
  replacedSparkleVersion = ''
  sparkleUpdateEpoch += 1
  setState({
    phase: 'idle',
    version: '',
    percent: 0,
    message: '',
    background: false
  })
}

async function initSparkle(): Promise<void> {
  sparkle = await loadSparkleBridgeForApp((message) => {
    console.error(message)
  })
  if (!sparkle) {
    return
  }

  const plistPath = join(process.resourcesPath, '..', 'Info.plist')
  appcastUrl = execFileSync('plutil', ['-extract', 'SUFeedURL', 'raw', '-o', '-', plistPath], {
    encoding: 'utf8'
  }).trim()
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
      if (hasPendingUpdate()) {
        return
      }
      downloadCancelled = false
      if (replacingStaleUpdate) {
        replacingStaleUpdate = false
      }
      setState({ phase: 'checking', message: t('update.checking'), percent: 0, background: false })
      if (manualCheck) {
        openUpdateWindow()
      }
      return
    }
    if (downloadCancelled) {
      return
    }
    if (event.type === 'update-available') {
      if (hasPendingUpdate()) {
        return
      }
      const version = event.version ?? ''
      presentOrReplaceSparkleUpdate(version, () => {
        if (!['downloading', 'extracting', 'downloaded', 'installing'].includes(state.phase)) {
          setState({
            phase: 'available',
            version,
            message: version ? t('update.found', { version }) : t('update.foundUnknown'),
            percent: 0,
            background: false
          })
        }
        openUpdateWindow()
      })
      return
    }
    if (event.type === 'download-progress') {
      const extracting = event.phase === 'apply'
      const rawPercent =
        typeof event.percent === 'number' && !Number.isNaN(event.percent)
          ? Math.min(100, Math.max(0, event.percent))
          : null
      let mappedPercent = state.percent
      if (rawPercent !== null) {
        mappedPercent = extracting
          ? Math.round(90 + rawPercent * 0.1)
          : Math.round(rawPercent * 0.9)
      } else if (extracting) {
        mappedPercent = Math.max(state.percent, 90)
      }
      setState({
        phase: extracting ? 'extracting' : 'downloading',
        percent: Math.max(state.percent, mappedPercent),
        message: extracting ? t('update.extracting') : t('update.downloading'),
        background: !isUpdateWindowOpen()
      })
      return
    }
    if (event.type === 'update-downloaded') {
      const version = event.version ?? state.version
      setState({
        phase: 'downloaded',
        version,
        percent: 100,
        message: t('update.downloaded'),
        background: !isUpdateWindowOpen()
      })
      if (installing) {
        sparkle?.installUpdateNow()
      }
      return
    }
    if (event.type === 'update-not-available') {
      if (hasPendingUpdate()) {
        return
      }
      setState({
        phase: 'not-available',
        version: '',
        percent: 0,
        message: t('update.latest'),
        background: false
      })
      if (manualCheck) {
        openUpdateWindow()
      }
      manualCheck = false
      return
    }
    if (event.type === 'error') {
      if (replacingStaleUpdate || dropNextSparkleError) {
        dropNextSparkleError = false
        return
      }
      if (state.phase === 'downloaded' || state.phase === 'installing') {
        return
      }
      setState({
        phase: 'error',
        message: event.message || t('update.failed'),
        background: !manualCheck && !isUpdateWindowOpen()
      })
      if (manualCheck || isUpdateWindowOpen()) {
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
  autoUpdater.autoDownload = false
  autoUpdater.autoInstallOnAppQuit = false
  autoUpdater.on('error', (error) => {
    if (downloadCancelled) {
      return
    }
    if (state.phase === 'downloaded' || state.phase === 'installing') {
      return
    }
    setState({
      phase: 'error',
      message: error instanceof Error ? error.message : t('update.failed'),
      background: !manualCheck && !isUpdateWindowOpen()
    })
    if (manualCheck || isUpdateWindowOpen()) {
      openUpdateWindow()
    }
    manualCheck = false
  })
  autoUpdater.on('checking-for-update', () => {
    if (hasPendingUpdate()) {
      return
    }
    downloadCancelled = false
    setState({ phase: 'checking', message: t('update.checking'), percent: 0, background: false })
    if (manualCheck) {
      openUpdateWindow()
    }
  })
  autoUpdater.on('update-available', (info) => {
    if (downloadCancelled || hasPendingUpdate()) {
      return
    }
    void presentWindowsUpdate(info)
  })
  autoUpdater.on('download-progress', (progress) => {
    if (downloadCancelled) {
      return
    }
    setState({
      phase: 'downloading',
      percent: readPercent(progress.percent),
      message: t('update.downloading'),
      background: !isUpdateWindowOpen()
    })
  })
  autoUpdater.on('update-downloaded', (info) => {
    if (downloadCancelled) {
      return
    }
    setState({
      phase: 'downloaded',
      version: info.version,
      percent: 100,
      message: t('update.downloaded'),
      background: !isUpdateWindowOpen()
    })
    if (installing) {
      autoUpdater.quitAndInstall()
    }
  })
  autoUpdater.on('update-cancelled', () => {
    resetIdleState()
  })
  autoUpdater.on('update-not-available', () => {
    if (hasPendingUpdate()) {
      return
    }
    setState({
      phase: 'not-available',
      version: '',
      percent: 0,
      message: t('update.latest'),
      background: false
    })
    if (manualCheck) {
      openUpdateWindow()
    }
    manualCheck = false
  })
}

async function hasWindowsCachedUpdate(info: UpdateInfo): Promise<boolean> {
  const sha512 = info.files[0]?.sha512
  if (!sha512) {
    return false
  }
  try {
    const helper = await (
      autoUpdater as unknown as {
        getOrCreateDownloadHelper(): Promise<{
          getValidCachedUpdateFile(
            fileInfo: { info: { sha512: string } },
            logger: { info(message?: string): void; warn(message?: string): void }
          ): Promise<string | null>
        }>
      }
    ).getOrCreateDownloadHelper()
    const cached = await helper.getValidCachedUpdateFile(
      { info: { sha512 } },
      { info: () => undefined, warn: () => undefined }
    )
    return Boolean(cached)
  } catch {
    return false
  }
}

async function presentWindowsUpdate(info: UpdateInfo): Promise<void> {
  if (await hasWindowsCachedUpdate(info)) {
    if (downloadCancelled) {
      return
    }
    startWindowsDownload()
    return
  }
  if (downloadCancelled) {
    return
  }
  setState({
    phase: 'available',
    version: info.version,
    message: t('update.found', { version: info.version }),
    percent: 0,
    background: false
  })
  openUpdateWindow()
}

function startWindowsDownload(): void {
  setState({
    phase: 'downloading',
    message: t('update.downloading'),
    background: !isUpdateWindowOpen()
  })
  void autoUpdater.downloadUpdate(windowsCancellation ?? undefined).catch((error: unknown) => {
    if (downloadCancelled) {
      return
    }
    setState({
      phase: 'error',
      message: error instanceof Error ? error.message : t('update.failed'),
      background: !manualCheck && !isUpdateWindowOpen()
    })
    if (manualCheck || isUpdateWindowOpen()) {
      openUpdateWindow()
    }
    manualCheck = false
  })
}

function startWindowsCheck(): void {
  void autoUpdater
    .checkForUpdates()
    .then((result: UpdateCheckResult | null) => {
      windowsCancellation = result?.cancellationToken ?? null
    })
    .catch((error: unknown) => {
      if (downloadCancelled) {
        return
      }
      setState({
        phase: 'error',
        message: error instanceof Error ? error.message : t('update.failed'),
        background: !manualCheck && !isUpdateWindowOpen()
      })
      if (manualCheck || isUpdateWindowOpen()) {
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
    startWindowsCheck()
  }
}

function restoreSparkleUpdateState(version: string, phase: UpdateState['phase']): void {
  if (state.phase !== 'checking') {
    return
  }
  setState({
    phase,
    version,
    percent: phase === 'downloaded' ? 100 : 0,
    message:
      phase === 'downloaded'
        ? t('update.downloaded')
        : version
          ? t('update.found', { version })
          : t('update.foundUnknown'),
    background: false
  })
}

function refreshDownloadedSparkleUpdate(version: string, phase: UpdateState['phase']): void {
  const epoch = ++sparkleUpdateEpoch
  void fetchLatestSparkleVersion()
    .then((latest) => {
      if (downloadCancelled || epoch !== sparkleUpdateEpoch) {
        return
      }
      if (latest && version && isNewerVersion(latest, version)) {
        replacedSparkleVersion = version
        replaceStaleSparkleUpdate()
        return
      }
      restoreSparkleUpdateState(version, phase)
    })
    .catch(() => {
      if (downloadCancelled || epoch !== sparkleUpdateEpoch) {
        return
      }
      restoreSparkleUpdateState(version, phase)
    })
}

export function checkForUpdatesManually(): void {
  if (hasPendingUpdate()) {
    manualCheck = true
    openUpdateWindow()
    return
  }

  if (state.phase === 'available') {
    manualCheck = true
    if (is.dev || !app.isPackaged) {
      openUpdateWindow()
      return
    }
    const version = state.version
    const phase = state.phase
    setState({
      phase: 'checking',
      version,
      percent: 0,
      message: t('update.checking'),
      background: false
    })
    openUpdateWindow()
    if (process.platform === 'darwin') {
      refreshDownloadedSparkleUpdate(version, phase)
      return
    }
    if (process.platform === 'win32') {
      startWindowsCheck()
      return
    }
  }

  downloadCancelled = false
  manualCheck = true
  setState({
    phase: 'checking',
    version: '',
    percent: 0,
    message: t('update.checking'),
    manual: true,
    background: false
  })
  openUpdateWindow()

  if (is.dev || !app.isPackaged) {
    setState({
      phase: 'available',
      version: '0.6.0',
      percent: 0,
      message: t('update.found', { version: '0.6.0' }),
      background: false
    })
    return
  }

  if (process.platform === 'darwin') {
    if (!sparkle) {
      setState({
        phase: 'unsupported',
        message: t('update.envUnsupported')
      })
      return
    }
    sparkle.checkForUpdates()
    return
  }

  if (process.platform === 'win32') {
    startWindowsCheck()
    return
  }

  setState({
    phase: 'unsupported',
    message: t('update.osUnsupported')
  })
}

function confirmUpdate(): void {
  if (is.dev || !app.isPackaged) {
    if (state.phase === 'downloaded') {
      setState({ phase: 'installing', message: t('update.installing'), background: false })
      return
    }
    if (state.phase === 'available') {
      setState({
        phase: 'downloading',
        percent: 94,
        message: t('update.downloading'),
        background: false
      })
      return
    }
    setState({
      phase: 'downloaded',
      percent: 100,
      message: t('update.downloaded'),
      background: !isUpdateWindowOpen()
    })
    return
  }

  if (state.phase === 'downloaded') {
    installing = true
    setState({ phase: 'installing', message: t('update.installing'), background: false })
    if (process.platform === 'darwin') {
      sparkle?.installUpdateNow()
      return
    }
    autoUpdater.quitAndInstall()
    return
  }

  if (state.phase !== 'available') {
    return
  }

  setState({
    phase: 'downloading',
    message: t('update.downloading')
  })
  if (process.platform === 'darwin') {
    sparkle?.downloadUpdate()
    return
  }
  if (process.platform === 'win32') {
    startWindowsDownload()
  }
}

function cancelUpdate(): void {
  downloadCancelled = true
  installing = false
  manualCheck = false
  replacingStaleUpdate = false
  dropNextSparkleError = false
  replacedSparkleVersion = ''
  sparkleUpdateEpoch += 1
  if (process.platform === 'darwin') {
    sparkle?.cancelDownload()
  }
  if (process.platform === 'win32') {
    windowsCancellation?.cancel()
  }
  windowsCancellation = null
  closeUpdateWindow()
  setState({
    phase: 'idle',
    version: '',
    percent: 0,
    message: '',
    background: false
  })
}

function sendUpdateToBackground(): void {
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
  ipcMain.handle('update:background', () => {
    sendUpdateToBackground()
  })
  ipcMain.handle('update:open', () => {
    openUpdateWindow()
  })
  ipcMain.handle('update:check', () => {
    checkForUpdatesManually()
  })
  ipcMain.handle('update:resize', (_event, height: number) => {
    if (!updateWindow || updateWindow.isDestroyed() || !Number.isFinite(height)) {
      return
    }
    const nextHeight = Math.max(1, Math.round(height))
    const [width] = updateWindow.getContentSize()
    updateWindow.setContentSize(width, nextHeight)
  })
}
