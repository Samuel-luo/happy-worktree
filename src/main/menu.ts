import { Menu, app } from 'electron'
import { checkForUpdatesManually } from './update.ts'

export function setupAppMenu(): void {
  const checkItem = {
    label: '检查更新…',
    click: () => {
      checkForUpdatesManually()
    }
  }

  if (process.platform === 'darwin') {
    Menu.setApplicationMenu(
      Menu.buildFromTemplate([
        {
          label: app.name,
          submenu: [
            { role: 'about', label: `关于 ${app.name}` },
            { type: 'separator' },
            checkItem,
            { type: 'separator' },
            { role: 'services', label: '服务' },
            { type: 'separator' },
            { role: 'hide', label: `隐藏 ${app.name}` },
            { role: 'hideOthers', label: '隐藏其他' },
            { role: 'unhide', label: '显示全部' },
            { type: 'separator' },
            { role: 'quit', label: `退出 ${app.name}` }
          ]
        },
        { role: 'editMenu', label: '编辑' },
        { role: 'windowMenu', label: '窗口' }
      ])
    )
    return
  }

  Menu.setApplicationMenu(
    Menu.buildFromTemplate([
      { role: 'fileMenu', label: '文件' },
      { role: 'editMenu', label: '编辑' },
      {
        label: '帮助',
        submenu: [checkItem]
      }
    ])
  )
}
