import { app } from 'electron'
import { homedir } from 'os'
import { dirname, parse, resolve } from 'path'

function addPath(paths: Set<string>, value: string | undefined): void {
  const next = value?.trim()
  if (!next) {
    return
  }
  paths.add(resolve(next))
}

function readAppPath(name: Parameters<typeof app.getPath>[0]): string | undefined {
  try {
    return app.getPath(name)
  } catch {
    return undefined
  }
}

export function listProtectedPaths(): string[] {
  const paths = new Set<string>()
  const home = resolve(readAppPath('home') || homedir())

  addPath(paths, parse(home).root)
  addPath(paths, home)
  addPath(paths, dirname(home))
  addPath(paths, readAppPath('desktop'))
  addPath(paths, readAppPath('documents'))
  addPath(paths, readAppPath('downloads'))
  addPath(paths, readAppPath('music'))
  addPath(paths, readAppPath('pictures'))
  addPath(paths, readAppPath('videos'))

  if (process.platform === 'darwin') {
    for (const item of [
      '/',
      '/Applications',
      '/Library',
      '/System',
      '/Users',
      '/Volumes',
      '/bin',
      '/cores',
      '/dev',
      '/etc',
      '/opt',
      '/private',
      '/sbin',
      '/usr',
      '/var'
    ]) {
      addPath(paths, item)
    }
  } else if (process.platform === 'linux') {
    for (const item of [
      '/',
      '/bin',
      '/boot',
      '/dev',
      '/etc',
      '/home',
      '/lib',
      '/lib64',
      '/opt',
      '/proc',
      '/root',
      '/run',
      '/sbin',
      '/sys',
      '/usr',
      '/var'
    ]) {
      addPath(paths, item)
    }
  } else if (process.platform === 'win32') {
    addPath(paths, process.env.SystemRoot)
    addPath(paths, process.env.ProgramFiles)
    addPath(paths, process.env['ProgramFiles(x86)'])
    addPath(paths, process.env.ProgramData)
    addPath(paths, process.env.SystemDrive)
  }

  return [...paths]
}
