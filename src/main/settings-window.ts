import { join } from 'path'
import { BrowserWindow } from 'electron'
import { is } from '@electron-toolkit/utils'
import icon from '../../resources/icon.png?asset'
import { t } from './i18n.ts'

let settingsWindow: BrowserWindow | null = null
let allowClose = false

function loadSettingsPage(window: BrowserWindow): void {
  if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
    void window.loadURL(`${process.env['ELECTRON_RENDERER_URL']}/settings.html`)
    return
  }
  void window.loadFile(join(__dirname, '../renderer/settings.html'))
}

export function openSettingsWindow(): void {
  if (settingsWindow && !settingsWindow.isDestroyed()) {
    settingsWindow.show()
    settingsWindow.focus()
    return
  }

  allowClose = false
  settingsWindow = new BrowserWindow({
    width: 640,
    height: 520,
    minWidth: 560,
    minHeight: 320,
    useContentSize: true,
    show: false,
    autoHideMenuBar: process.platform !== 'win32',
    backgroundColor: '#1b1d1f',
    title: t('settings.title'),
    icon,
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: false
    }
  })
  if (process.platform === 'darwin') {
    settingsWindow.setWindowButtonVisibility(false)
  }

  settingsWindow.on('ready-to-show', () => {
    settingsWindow?.show()
  })
  settingsWindow.on('close', (event) => {
    if (allowClose || !settingsWindow || settingsWindow.webContents.isLoading()) {
      allowClose = false
      return
    }
    event.preventDefault()
    settingsWindow.webContents.send('settings:request-close')
  })
  settingsWindow.on('closed', () => {
    settingsWindow = null
    allowClose = false
  })
  loadSettingsPage(settingsWindow)
}

export function closeSettingsWindow(): void {
  if (!settingsWindow || settingsWindow.isDestroyed()) {
    return
  }
  allowClose = true
  settingsWindow.close()
}

export function resizeSettingsWindow(height: number): void {
  if (!settingsWindow || settingsWindow.isDestroyed() || !Number.isFinite(height)) {
    return
  }
  const nextHeight = Math.max(1, Math.round(height))
  const [width] = settingsWindow.getContentSize()
  settingsWindow.setContentSize(width, nextHeight)
}
