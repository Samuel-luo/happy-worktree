import { join } from 'path'
import { app } from 'electron'
import Store from 'electron-store'
import type { RepoGroup, RepoRecord, Settings, WorktreeRecord } from '../../shared/types.ts'
import { isAppLanguage } from '../../shared/locale.ts'
import { detectLanguage } from '../locale.ts'

type StoredSettings = Omit<Settings, 'language'> & {
  language?: Settings['language']
}

type Schema = {
  repos: RepoRecord[]
  groups: RepoGroup[]
  worktrees: WorktreeRecord[]
  settings: StoredSettings
}

export const defaultSettings: StoredSettings = {
  defaultIde: 'cursor',
  customIdeCommand: '',
  defaultTerminal: process.platform === 'win32' ? 'windows-terminal' : 'terminal',
  customIdes: [],
  customTerminals: [],
  pathMode: 'sibling',
  worktreeRoot: '',
  pathNameRule: '{branch}'
}

const store = new Store<Schema>({
  cwd: join(app.getPath('home'), '.hwt'),
  name: 'config',
  defaults: {
    repos: [],
    groups: [],
    worktrees: [],
    settings: defaultSettings
  }
})

export function getRepos(): RepoRecord[] {
  return store.get('repos')
}

export function setRepos(repos: RepoRecord[]): void {
  store.set('repos', repos)
}

export function getGroups(): RepoGroup[] {
  return store.get('groups') ?? []
}

export function setGroups(groups: RepoGroup[]): void {
  store.set('groups', groups)
}

export function getWorktrees(): WorktreeRecord[] {
  return store.get('worktrees') ?? []
}

export function setWorktrees(worktrees: WorktreeRecord[]): void {
  store.set('worktrees', worktrees)
}

export function getSettings(): Settings {
  const stored = store.get('settings')
  return {
    ...defaultSettings,
    ...stored,
    customIdes: stored.customIdes ?? [],
    customTerminals: stored.customTerminals ?? [],
    pathNameRule: stored.pathNameRule?.trim() || defaultSettings.pathNameRule,
    language: isAppLanguage(stored.language) ? stored.language : detectLanguage()
  }
}

export function setSettings(settings: Settings, persistLanguage = false): Settings {
  const stored = store.get('settings')
  const next: StoredSettings = {
    ...defaultSettings,
    ...settings,
    customIdes: settings.customIdes ?? [],
    customTerminals: settings.customTerminals ?? []
  }
  if (persistLanguage && isAppLanguage(settings.language)) {
    next.language = settings.language
  } else if (isAppLanguage(stored.language)) {
    next.language = stored.language
  } else {
    delete next.language
  }
  store.set('settings', next)
  return getSettings()
}
