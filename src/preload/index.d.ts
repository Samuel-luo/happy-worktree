import { ElectronAPI } from '@electron-toolkit/preload'
import type {
  AddWorktreeMembersPayload,
  CloneRepoPayload,
  RepoBranches,
  CreateWorktreePayload,
  CustomApp,
  DetectedApps,
  AddRepoResult,
  RepoGroup,
  RepoView,
  Settings,
  WorktreeIssue,
  WorktreeMemberRecord,
  WorktreeView
} from '../shared/types.ts'
import type { UpdateState } from '../shared/update.ts'

export type HappyWorktreeApi = {
  listRepos: () => Promise<RepoView[]>
  addRepo: () => Promise<AddRepoResult>
  addRepoPaths: (repoPaths: string[]) => Promise<RepoView[]>
  removeRepo: (repoPath: string) => Promise<void>
  cloneRepo: (payload: CloneRepoPayload) => Promise<RepoView>
  setRepoGroup: (repoPath: string, groupId?: string) => Promise<void>
  listGroups: () => Promise<RepoGroup[]>
  createGroup: (name: string) => Promise<RepoGroup>
  renameGroup: (groupId: string, name: string) => Promise<void>
  removeGroup: (groupId: string) => Promise<void>
  listWorktrees: () => Promise<WorktreeView[]>
  listBranches: (repoPath: string) => Promise<RepoBranches>
  suggestPath: (name: string, repoPath?: string, repoPaths?: string[]) => Promise<string>
  worktreePathConflict: (
    targetPath: string,
    repoPaths?: string[]
  ) => Promise<'listed' | 'notEmpty' | 'occupied' | null>
  inspectWorktree: (targetPath: string) => Promise<WorktreeMemberRecord[]>
  createWorktree: (payload: CreateWorktreePayload) => Promise<WorktreeView>
  addWorktreeMembers: (payload: AddWorktreeMembersPayload) => Promise<WorktreeView>
  renameWorktree: (worktreePath: string, name: string) => Promise<WorktreeView>
  isDirty: (worktreePath: string) => Promise<boolean>
  listWorktreeIssues: (worktreePath: string) => Promise<WorktreeIssue[]>
  listWorktreeLeftovers: (worktreePath: string) => Promise<string[]>
  removeWorktreeMember: (
    worktreePath: string,
    checkoutPath: string,
    force: boolean
  ) => Promise<{ branch: string }>
  removeWorktreeMemberBranch: (
    worktreePath: string,
    checkoutPath: string,
    branch: string
  ) => Promise<void>
  cleanupWorktreeRoot: (worktreePath: string, removeRoot: boolean) => Promise<void>
  forgetWorktree: (worktreePath: string) => Promise<void>
  listProtectedPaths: () => Promise<{ platform: string; paths: string[] }>
  pathExists: (targetPath: string) => Promise<boolean>
  detectApps: () => Promise<DetectedApps>
  openIde: (targetPath: string, appId?: string) => Promise<void>
  openTerminal: (targetPath: string, appId?: string) => Promise<void>
  reveal: (targetPath: string) => Promise<void>
  getSettings: () => Promise<Settings>
  saveSettings: (settings: Settings) => Promise<Settings>
  saveLanguage: (language: Settings['language']) => Promise<Settings>
  closeSettingsWindow: () => Promise<void>
  resizeSettingsWindow: (height: number) => Promise<void>
  onSettingsRequestClose: (callback: () => void) => () => void
  onSettingsChanged: (callback: () => void) => () => void
  pickDirectory: (defaultPath?: string) => Promise<string | null>
  pickApplication: () => Promise<CustomApp | null>
  getUpdateState: () => Promise<UpdateState>
  confirmUpdate: () => Promise<void>
  cancelUpdate: () => Promise<void>
  backgroundUpdate: () => Promise<void>
  openUpdateWindow: () => Promise<void>
  checkForUpdates: () => Promise<void>
  resizeUpdateWindow: (height: number) => Promise<void>
  onUpdateState: (callback: (state: UpdateState) => void) => () => void
}

declare global {
  interface Window {
    electron: ElectronAPI
    api: HappyWorktreeApi
  }
}
