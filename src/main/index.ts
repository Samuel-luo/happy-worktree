import { app, shell, BrowserWindow, nativeTheme, Notification } from 'electron'
import { execFileSync } from 'child_process'
import { join } from 'path'
import { electronApp, optimizer, is } from '@electron-toolkit/utils'
import electronUpdater from 'electron-updater'
import { loadSparkleBridgeForApp } from 'electron-sparkle-updater'
import icon from '../../resources/icon.png?asset'
import { registerIpc } from './ipc.ts'

const { autoUpdater } = electronUpdater
autoUpdater.on('error', (error) => {
  console.error(error)
})

async function startSparkleUpdates(): Promise<void> {
  const bridge = await loadSparkleBridgeForApp((message) => {
    console.error(message)
  })
  if (!bridge) {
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
    {
      encoding: 'utf8'
    }
  ).trim()

  if (!appcastUrl || !publicEdKey || publicEdKey === 'SPARKLE_ED_PUBLIC_KEY_PLACEHOLDER') {
    console.error('Sparkle update feed is not configured')
    return
  }

  bridge.setEventHandler((event) => {
    if (event.type === 'error') {
      console.error(event.message ?? event)
      return
    }
    if (event.type === 'update-downloaded') {
      bridge.installUpdateOnQuit()
      if (Notification.isSupported()) {
        new Notification({
          title: app.getName(),
          body: 'A new version is ready. It will be installed when you quit.'
        }).show()
      }
    }
  })

  if (!bridge.init({ appcastUrl, publicEdKey })) {
    console.error('Sparkle failed to initialize')
    return
  }

  bridge.setAutomaticChecks(true)
  bridge.checkForUpdates()
}

function createWindow(): void {
  const mainWindow = new BrowserWindow({
    width: 1080,
    height: 720,
    minWidth: 880,
    minHeight: 560,
    show: false,
    autoHideMenuBar: true,
    backgroundColor: '#1b1d1f',
    title: 'Happy Worktree',
    icon,
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: false
    }
  })

  mainWindow.on('ready-to-show', () => {
    mainWindow.show()
  })

  mainWindow.webContents.setWindowOpenHandler((details) => {
    shell.openExternal(details.url)
    return { action: 'deny' }
  })

  if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
    mainWindow.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
  }
}

app.whenReady().then(() => {
  nativeTheme.themeSource = 'dark'
  electronApp.setAppUserModelId('com.happyworktree.app')
  if (process.platform === 'darwin') {
    app.dock?.setIcon(icon)
  }

  app.on('browser-window-created', (_, window) => {
    optimizer.watchWindowShortcuts(window)
  })

  registerIpc()
  createWindow()

  if (!is.dev) {
    if (process.platform === 'darwin') {
      void startSparkleUpdates()
    } else {
      void autoUpdater.checkForUpdatesAndNotify()
    }
  }

  app.on('activate', function () {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit()
  }
})
