import { contextBridge, ipcRenderer } from 'electron'
import { electronAPI } from '@electron-toolkit/preload'
import type {
  AddWorktreeMembersPayload,
  CloneRepoPayload,
  CreateWorktreePayload,
  Settings
} from '../shared/types.ts'
import type { UpdateState } from '../shared/update.ts'

const api = {
  listRepos: () => ipcRenderer.invoke('repos:list'),
  addRepo: () => ipcRenderer.invoke('repos:add'),
  addRepoPaths: (repoPaths: string[]) => ipcRenderer.invoke('repos:addPaths', repoPaths),
  removeRepo: (repoPath: string) => ipcRenderer.invoke('repos:remove', repoPath),
  cloneRepo: (payload: CloneRepoPayload) => ipcRenderer.invoke('repos:clone', payload),
  setRepoGroup: (repoPath: string, groupId?: string) =>
    ipcRenderer.invoke('repos:setGroup', repoPath, groupId),
  listGroups: () => ipcRenderer.invoke('groups:list'),
  createGroup: (name: string) => ipcRenderer.invoke('groups:create', name),
  renameGroup: (groupId: string, name: string) =>
    ipcRenderer.invoke('groups:rename', groupId, name),
  removeGroup: (groupId: string) => ipcRenderer.invoke('groups:remove', groupId),
  listWorktrees: () => ipcRenderer.invoke('worktrees:list'),
  listBranches: (repoPath: string) => ipcRenderer.invoke('worktrees:branches', repoPath),
  suggestPath: (name: string, repoPath?: string, repoPaths?: string[]) =>
    ipcRenderer.invoke('worktrees:suggestPath', name, repoPath, repoPaths),
  worktreePathConflict: (targetPath: string, repoPaths?: string[]) =>
    ipcRenderer.invoke('worktrees:pathConflict', targetPath, repoPaths),
  inspectWorktree: (targetPath: string) => ipcRenderer.invoke('worktrees:inspect', targetPath),
  createWorktree: (payload: CreateWorktreePayload) =>
    ipcRenderer.invoke('worktrees:create', payload),
  addWorktreeMembers: (payload: AddWorktreeMembersPayload) =>
    ipcRenderer.invoke('worktrees:addMembers', payload),
  renameWorktree: (worktreePath: string, name: string) =>
    ipcRenderer.invoke('worktrees:rename', worktreePath, name),
  isDirty: (worktreePath: string) => ipcRenderer.invoke('worktrees:dirty', worktreePath),
  listWorktreeIssues: (worktreePath: string) =>
    ipcRenderer.invoke('worktrees:issues', worktreePath),
  listWorktreeLeftovers: (worktreePath: string) =>
    ipcRenderer.invoke('worktrees:leftovers', worktreePath),
  removeWorktreeMember: (worktreePath: string, checkoutPath: string, force: boolean) =>
    ipcRenderer.invoke('worktrees:removeMember', worktreePath, checkoutPath, force),
  removeWorktreeMemberBranch: (worktreePath: string, checkoutPath: string, branch: string) =>
    ipcRenderer.invoke('worktrees:removeMemberBranch', worktreePath, checkoutPath, branch),
  cleanupWorktreeRoot: (worktreePath: string, removeRoot: boolean) =>
    ipcRenderer.invoke('worktrees:cleanupRoot', worktreePath, removeRoot),
  forgetWorktree: (worktreePath: string) => ipcRenderer.invoke('worktrees:forget', worktreePath),
  listProtectedPaths: () => ipcRenderer.invoke('paths:protected'),
  pathExists: (targetPath: string) => ipcRenderer.invoke('paths:exists', targetPath),
  detectApps: () => ipcRenderer.invoke('apps:detect'),
  openIde: (targetPath: string, appId?: string) =>
    ipcRenderer.invoke('open:ide', targetPath, appId),
  openTerminal: (targetPath: string, appId?: string) =>
    ipcRenderer.invoke('open:terminal', targetPath, appId),
  reveal: (targetPath: string) => ipcRenderer.invoke('open:reveal', targetPath),
  getSettings: () => ipcRenderer.invoke('settings:get'),
  saveSettings: (settings: Settings) => ipcRenderer.invoke('settings:set', settings),
  saveLanguage: (language: Settings['language']) =>
    ipcRenderer.invoke('settings:setLanguage', language),
  closeSettingsWindow: () => ipcRenderer.invoke('settings:close'),
  resizeSettingsWindow: (height: number) => ipcRenderer.invoke('settings:resize', height),
  onSettingsRequestClose: (callback: () => void) => {
    const listener = (): void => {
      callback()
    }
    ipcRenderer.on('settings:request-close', listener)
    return () => {
      ipcRenderer.removeListener('settings:request-close', listener)
    }
  },
  onSettingsChanged: (callback: () => void) => {
    const listener = (): void => {
      callback()
    }
    ipcRenderer.on('settings:changed', listener)
    return () => {
      ipcRenderer.removeListener('settings:changed', listener)
    }
  },
  pickDirectory: (defaultPath?: string) =>
    ipcRenderer.invoke('settings:pickDirectory', defaultPath),
  pickApplication: () => ipcRenderer.invoke('apps:pick'),
  getUpdateState: () => ipcRenderer.invoke('update:getState'),
  confirmUpdate: () => ipcRenderer.invoke('update:confirm'),
  cancelUpdate: () => ipcRenderer.invoke('update:cancel'),
  backgroundUpdate: () => ipcRenderer.invoke('update:background'),
  openUpdateWindow: () => ipcRenderer.invoke('update:open'),
  checkForUpdates: () => ipcRenderer.invoke('update:check'),
  resizeUpdateWindow: (height: number) => ipcRenderer.invoke('update:resize', height),
  onUpdateState: (callback: (state: UpdateState) => void) => {
    const listener = (_event: Electron.IpcRendererEvent, state: UpdateState): void => {
      callback(state)
    }
    ipcRenderer.on('update:state', listener)
    return () => {
      ipcRenderer.removeListener('update:state', listener)
    }
  }
}

if (process.contextIsolated) {
  try {
    contextBridge.exposeInMainWorld('electron', electronAPI)
    contextBridge.exposeInMainWorld('api', api)
  } catch (error) {
    console.error(error)
  }
} else {
  // @ts-ignore (define in dts)
  window.electron = electronAPI
  // @ts-ignore (define in dts)
  window.api = api
}
