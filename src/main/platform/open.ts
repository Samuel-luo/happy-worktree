import { execFile, spawn } from 'child_process'
import { existsSync } from 'fs'
import { promisify } from 'util'
import { shell } from 'electron'
import { withUserPath } from '../env.ts'
import { getSettings } from '../store/config.ts'
import { detectApps } from './detect.ts'
import { t } from '../i18n.ts'

const execFileAsync = promisify(execFile)

async function run(command: string, args: string[]): Promise<void> {
  await execFileAsync(command, args, {
    env: withUserPath(),
    windowsHide: true
  })
}

function launchDetached(command: string, args: string[], cwd?: string): void {
  const child = spawn(command, args, {
    cwd,
    env: withUserPath(),
    detached: true,
    stdio: 'ignore',
    windowsHide: false
  })
  child.unref()
}

async function openWithCliOrApp(
  cliNames: string[],
  macAppName: string,
  winExecutables: string[],
  targetPath: string
): Promise<void> {
  for (const cli of cliNames) {
    try {
      if (process.platform === 'win32' && cli.endsWith('.cmd')) {
        await run('cmd.exe', ['/c', cli, targetPath])
      } else {
        await run(cli, [targetPath])
      }
      return
    } catch {
      // Try the next launcher.
    }
  }

  if (process.platform === 'darwin') {
    await run('open', ['-a', macAppName, targetPath])
    return
  }

  const executable = winExecutables.find((item) => existsSync(item))
  if (!executable) {
    throw new Error(t('errors.appNotFound', { name: macAppName }))
  }
  launchDetached(executable, [targetPath])
}

export async function openIde(targetPath: string, appId?: string): Promise<void> {
  if (!existsSync(targetPath)) {
    throw new Error(t('errors.dirMissing'))
  }

  const settings = getSettings()
  const localAppData = process.env.LOCALAPPDATA ?? ''
  const ideId = appId || settings.defaultIde

  const customIde = settings.customIdes.find((item) => item.id === ideId)
  if (customIde) {
    await openCustomApp(customIde.path, targetPath)
    return
  }

  if (ideId === 'custom') {
    const command = settings.customIdeCommand.trim()
    if (!command) {
      throw new Error(t('errors.customIdeRequired'))
    }
    await run(command, [targetPath])
    return
  }

  if (ideId !== 'cursor' && ideId !== 'vscode') {
    throw new Error(t('errors.ideRequired'))
  }

  if (ideId === 'vscode') {
    await openWithCliOrApp(
      process.platform === 'win32' ? ['code.cmd', 'code'] : ['code'],
      'Visual Studio Code',
      [
        `${localAppData}\\Programs\\Microsoft VS Code\\Code.exe`,
        `${localAppData}\\Programs\\Microsoft VS Code\\bin\\code.cmd`
      ],
      targetPath
    )
    return
  }

  await openWithCliOrApp(
    process.platform === 'win32' ? ['cursor.cmd', 'cursor'] : ['cursor'],
    'Cursor',
    [
      `${localAppData}\\Programs\\cursor\\Cursor.exe`,
      `${localAppData}\\Programs\\cursor\\resources\\app\\bin\\cursor.cmd`
    ],
    targetPath
  )
}

async function openMacTerminal(appName: 'Terminal' | 'iTerm', targetPath: string): Promise<void> {
  await run('open', ['-a', appName, targetPath])
}

async function openCustomApp(appPath: string, targetPath: string): Promise<void> {
  if (!existsSync(appPath)) {
    throw new Error(t('errors.appMissing'))
  }

  if (process.platform === 'darwin') {
    await run('open', ['-a', appPath, targetPath])
    return
  }

  launchDetached(appPath, [targetPath], targetPath)
}

export async function openTerminal(targetPath: string, appId?: string): Promise<void> {
  if (!existsSync(targetPath)) {
    throw new Error(t('errors.dirMissing'))
  }

  const settings = getSettings()
  const terminalId = appId || settings.defaultTerminal
  const customTerminal = settings.customTerminals.find((item) => item.id === terminalId)
  if (customTerminal) {
    await openCustomApp(customTerminal.path, targetPath)
    return
  }

  const apps = await detectApps()

  if (process.platform === 'darwin') {
    const useIterm =
      terminalId === 'iterm' && apps.terminals.some((item) => item.id === 'iterm' && item.available)
    await openMacTerminal(useIterm ? 'iTerm' : 'Terminal', targetPath)
    return
  }

  if (terminalId === 'windows-terminal') {
    const available = apps.terminals.some(
      (item) => item.id === 'windows-terminal' && item.available
    )
    if (available) {
      launchDetached('wt.exe', ['-d', targetPath])
      return
    }
  }

  if (terminalId === 'cmd') {
    launchDetached('cmd.exe', ['/c', 'start', 'cmd.exe', '/K'], targetPath)
    return
  }

  launchDetached('cmd.exe', ['/c', 'start', 'powershell.exe', '-NoExit'], targetPath)
}

export async function revealPath(targetPath: string): Promise<void> {
  if (!existsSync(targetPath)) {
    throw new Error(t('errors.dirMissing'))
  }
  const error = await shell.openPath(targetPath)
  if (error) {
    throw new Error(error)
  }
}
