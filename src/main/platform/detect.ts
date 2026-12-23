import { execFile } from 'child_process'
import { existsSync } from 'fs'
import { promisify } from 'util'
import type { CustomApp, DetectedApps } from '../../shared/types.ts'
import { withUserPath } from '../env.ts'
import { getSettings } from '../store/config.ts'
import { t } from '../i18n.ts'

const execFileAsync = promisify(execFile)

async function commandExists(command: string): Promise<boolean> {
  try {
    if (process.platform === 'win32') {
      await execFileAsync('where', [command], { env: withUserPath(), windowsHide: true })
    } else {
      await execFileAsync('which', [command], { env: withUserPath() })
    }
    return true
  } catch {
    return false
  }
}

function existing(paths: string[]): boolean {
  return paths.some((item) => item && existsSync(item))
}

export async function detectApps(): Promise<DetectedApps> {
  const home = process.env.HOME ?? ''
  const localAppData = process.env.LOCALAPPDATA ?? ''

  const cursorAvailable =
    process.platform === 'darwin'
      ? existing([
          '/Applications/Cursor.app',
          '/opt/homebrew/bin/cursor',
          '/usr/local/bin/cursor',
          `${home}/.local/bin/cursor`
        ]) || (await commandExists('cursor'))
      : existing([
          `${localAppData}\\Programs\\cursor\\Cursor.exe`,
          `${localAppData}\\Programs\\cursor\\resources\\app\\bin\\cursor.cmd`
        ]) || (await commandExists('cursor'))

  const vscodeAvailable =
    process.platform === 'darwin'
      ? existing([
          '/Applications/Visual Studio Code.app',
          '/opt/homebrew/bin/code',
          '/usr/local/bin/code'
        ]) || (await commandExists('code'))
      : existing([
          `${localAppData}\\Programs\\Microsoft VS Code\\Code.exe`,
          `${localAppData}\\Programs\\Microsoft VS Code\\bin\\code.cmd`
        ]) || (await commandExists('code'))

  const itermAvailable = process.platform === 'darwin' && existsSync('/Applications/iTerm.app')
  const windowsTerminalAvailable =
    process.platform === 'win32' &&
    ((await commandExists('wt')) || existing([`${localAppData}\\Microsoft\\WindowsApps\\wt.exe`]))

  const settings = getSettings()

  return {
    ides: [
      ...(cursorAvailable ? [{ id: 'cursor', name: 'Cursor', available: true }] : []),
      ...(vscodeAvailable ? [{ id: 'vscode', name: 'VS Code', available: true }] : []),
      ...toCustomOptions(settings.customIdes)
    ],
    terminals: [
      ...(process.platform === 'darwin'
        ? [
            { id: 'terminal', name: 'Terminal', available: true },
            ...(itermAvailable ? [{ id: 'iterm', name: 'iTerm2', available: true }] : [])
          ]
        : [
            ...(windowsTerminalAvailable
              ? [{ id: 'windows-terminal', name: 'Windows Terminal', available: true }]
              : []),
            { id: 'powershell', name: 'PowerShell', available: true },
            { id: 'cmd', name: t('apps.commandPrompt'), available: true }
          ]),
      ...toCustomOptions(settings.customTerminals)
    ]
  }
}

function toCustomOptions(apps: CustomApp[]): DetectedApps['ides'] {
  return apps.map((app) => ({
    id: app.id,
    name: app.name,
    available: true,
    custom: true
  }))
}
