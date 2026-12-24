import type { AppLanguage } from './locale.ts'

export type PathMode = 'sibling' | 'root'

export type RepoGroup = {
  id: string
  name: string
}

export type RepoRecord = {
  path: string
  name: string
  addedAt: number
  groupId?: string
}

export type RepoView = RepoRecord & {
  branch: string
  missing: boolean
  dirty: boolean
}

export type AddRepoError = {
  name: string
  reason: string
}

export type AddRepoResult = {
  added: RepoView[]
  errors: AddRepoError[]
}

export type WorktreeInfo = {
  path: string
  head: string
  shortHead: string
  branch: string | null
  isMain: boolean
  locked: boolean
  prunable: boolean
  dirty: boolean
  missing: boolean
}

export type WorktreeMemberRecord = {
  repoPath: string
  checkoutPath: string
  branch: string
}

export type WorktreeSharedConfig = {
  source: WorktreeSource
  branch: string
  remoteBranch?: string
  startPoint?: string
}

export type WorktreeRecord = {
  path: string
  name: string
  createdAt: number
  members: WorktreeMemberRecord[]
  sharedConfig?: WorktreeSharedConfig
}

export type WorktreeMemberView = WorktreeMemberRecord & {
  repoName: string
  dirty: boolean
  missing: boolean
  shortHead: string
}

export type WorktreeIssueReason = 'dirty' | 'missing'

export type WorktreeIssue = {
  name: string
  path: string
  reason: WorktreeIssueReason
}

export type WorktreeView = {
  path: string
  name: string
  createdAt: number
  missing: boolean
  members: WorktreeMemberView[]
  sharedConfig?: WorktreeSharedConfig
}

export type BranchInfo = {
  name: string
  kind: 'local' | 'remote'
  current: boolean
  usedBy: string | null
}

export type RepoBranches = {
  branches: BranchInfo[]
  defaultBranch: string
}

export type AppOption = {
  id: string
  name: string
  available: boolean
  custom?: boolean
}

export type CustomApp = {
  id: string
  name: string
  path: string
}

export type DetectedApps = {
  ides: AppOption[]
  terminals: AppOption[]
}

export type Settings = {
  defaultIde: string
  customIdeCommand: string
  defaultTerminal: string
  customIdes: CustomApp[]
  customTerminals: CustomApp[]
  pathMode: PathMode
  worktreeRoot: string
  pathNameRule: string
  language: AppLanguage
}

export type WorktreeSource = 'local' | 'remote' | 'new'

export type CreateGitWorktreePayload = {
  repoPath: string
  source: WorktreeSource
  branch: string
  remoteBranch?: string
  startPoint?: string
  targetPath: string
  force?: boolean
}

export type CreateWorktreeMemberPayload = {
  repoPath: string
  source: WorktreeSource
  branch: string
  remoteBranch?: string
  startPoint?: string
}

export type CreateWorktreePayload = {
  name: string
  targetPath: string
  members: CreateWorktreeMemberPayload[]
  existing?: boolean
  force?: boolean
  sharedConfig?: WorktreeSharedConfig
}

export type AddWorktreeMembersPayload = {
  worktreePath: string
  members: CreateWorktreeMemberPayload[]
}

export type CloneRepoPayload = {
  url: string
  parentDir: string
  name: string
  groupId?: string
}
