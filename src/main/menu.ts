import { Menu, app } from 'electron'
import { openSettingsWindow } from './settings-window.ts'
import { checkForUpdatesManually } from './update.ts'
import { t } from './i18n.ts'

export function setupAppMenu(): void {
  const settingsItem = {
    label: t('menu.settings'),
    accelerator: 'CmdOrCtrl+,',
    click: () => {
      openSettingsWindow()
    }
  }

  const checkItem = {
    label: t('menu.checkUpdates'),
    click: () => {
      checkForUpdatesManually()
    }
  }

  const viewMenu = {
    label: t('menu.view'),
    submenu: [
      { role: 'reload' as const, label: t('menu.reload'), accelerator: 'CmdOrCtrl+R' },
      { role: 'forceReload' as const, label: t('menu.forceReload') }
    ]
  }

  if (process.platform === 'darwin') {
    Menu.setApplicationMenu(
      Menu.buildFromTemplate([
        {
          label: app.name,
          submenu: [
            { role: 'about', label: t('menu.about', { name: app.name }) },
            { type: 'separator' },
            settingsItem,
            { type: 'separator' },
            checkItem,
            { type: 'separator' },
            { role: 'services', label: t('menu.services') },
            { type: 'separator' },
            { role: 'hide', label: t('menu.hide', { name: app.name }) },
            { role: 'hideOthers', label: t('menu.hideOthers') },
            { role: 'unhide', label: t('menu.unhide') },
            { type: 'separator' },
            { role: 'quit', label: t('menu.quit', { name: app.name }) }
          ]
        },
        { role: 'editMenu', label: t('menu.edit') },
        viewMenu,
        { role: 'windowMenu', label: t('menu.window') }
      ])
    )
    return
  }

  Menu.setApplicationMenu(
    Menu.buildFromTemplate([
      {
        label: t('menu.file'),
        submenu: [
          settingsItem,
          { type: 'separator' },
          { role: 'quit', label: t('menu.quit', { name: app.name }) }
        ]
      },
      { role: 'editMenu', label: t('menu.edit') },
      viewMenu,
      {
        label: t('menu.help'),
        submenu: [checkItem]
      }
    ])
  )
}
