import { existsSync, mkdirSync, readdirSync, rmSync, rmdirSync, statSync } from 'fs'
import { basename, dirname, join, resolve } from 'path'
import type {
  AddWorktreeMembersPayload,
  CreateWorktreePayload,
  Settings,
  WorktreeMemberRecord,
  WorktreeMemberView,
  WorktreeIssue,
  WorktreeRecord,
  WorktreeView
} from '../../shared/types.ts'
import { runGit, runGitAllowFail } from './exec.ts'
import {
  createWorktree,
  deleteLocalBranch,
  isWorktreeDirty,
  listWorktrees,
  moveWorktree,
  removeWorktree,
  samePath,
  slugBranch
} from './worktree.ts'
import { getRepos, getSettings, getWorktrees, setWorktrees } from '../store/config.ts'
import { t } from '../i18n.ts'

function memberFolderName(repoPath: string, used: Set<string>): string {
  const base = basename(repoPath)
  let name = base
  let index = 2
  while (used.has(name.toLowerCase())) {
    name = `${base}-${index}`
    index += 1
  }
  used.add(name.toLowerCase())
  return name
}

async function readMemberView(
  member: WorktreeRecord['members'][number]
): Promise<WorktreeMemberView> {
  const repo = getRepos().find((item) => samePath(item.path, member.repoPath))
  const missing = !existsSync(member.checkoutPath)
  const dirty = missing ? false : await isWorktreeDirty(member.checkoutPath)
  const head = missing
    ? ''
    : ((await runGitAllowFail(member.checkoutPath, ['rev-parse', 'HEAD'])) ?? '')

  return {
    ...member,
    repoName: repo?.name ?? basename(member.repoPath),
    dirty,
    missing,
    shortHead: head.slice(0, 7)
  }
}

async function toView(record: WorktreeRecord): Promise<WorktreeView> {
  const members = await Promise.all(record.members.map((member) => readMemberView(member)))
  return {
    path: record.path,
    name: record.name,
    createdAt: record.createdAt,
    missing: !existsSync(record.path),
    members,
    sharedConfig: record.sharedConfig
  }
}

function branchPart(branch: string, index: number): string {
  const parts = branch.split('/')
  const resolved = index < 0 ? parts.length + index : index
  return parts[resolved] ?? ''
}

export function applyPathNameRule(rule: string, vars: { branch: string; repo: string }): string {
  const template = rule.trim() || '{branch}'
  return slugBranch(
    template
      .replace(/\{branch\[(-?\d+)\]\}/g, (_, indexText: string) =>
        branchPart(vars.branch, Number(indexText))
      )
      .replaceAll('{branch}', vars.branch)
      .replaceAll('{repo}', vars.repo)
  )
}

function plannedMemberPaths(targetPath: string, repoPaths: string[]): string[] {
  const usedNames = new Set<string>()
  return repoPaths.map((repoPath) => join(targetPath, memberFolderName(repoPath, usedNames)))
}

export function worktreeTargetConflict(
  targetPath: string,
  repoPaths: string[] = []
): 'listed' | 'notEmpty' | 'occupied' | null {
  const resolved = resolve(targetPath)
  if (getWorktrees().some((item) => samePath(item.path, resolved))) {
    return 'listed'
  }
  if (!existsSync(resolved)) {
    return null
  }
  if (!statSync(resolved).isDirectory()) {
    return 'notEmpty'
  }
  if (repoPaths.length > 1) {
    return plannedMemberPaths(resolved, repoPaths).some((checkoutPath) => existsSync(checkoutPath))
      ? 'occupied'
      : null
  }
  return readdirSync(resolved).length > 0 ? 'notEmpty' : null
}

function isSuggestedPathTaken(targetPath: string, repoPaths: string[] = []): boolean {
  return worktreeTargetConflict(targetPath, repoPaths) !== null
}

function unusedSuggestedPath(targetPath: string, repoPaths: string[] = []): string {
  if (!isSuggestedPathTaken(targetPath, repoPaths)) {
    return targetPath
  }
  const parent = dirname(targetPath)
  const base = basename(targetPath)
  let index = 2
  let candidate = join(parent, `${base}-${index}`)
  while (isSuggestedPathTaken(candidate, repoPaths)) {
    index += 1
    candidate = join(parent, `${base}-${index}`)
  }
  return candidate
}

export function suggestWorktreePath(
  name: string,
  repoPath: string | undefined,
  settings: Settings,
  repoPaths: string[] = []
): string {
  const slug = applyPathNameRule(settings.pathNameRule, {
    branch: name,
    repo: repoPath ? basename(repoPath) : ''
  })
  if (settings.pathMode === 'root' && settings.worktreeRoot) {
    return unusedSuggestedPath(join(settings.worktreeRoot, slug), repoPaths)
  }
  if (repoPath) {
    return unusedSuggestedPath(join(dirname(repoPath), slug), repoPaths)
  }
  return ''
}

export async function listWorkspaceWorktrees(): Promise<WorktreeView[]> {
  return Promise.all(getWorktrees().map((record) => toView(record)))
}

async function readCheckoutMember(checkoutPath: string): Promise<WorktreeMemberRecord | null> {
  const inside = await runGitAllowFail(checkoutPath, ['rev-parse', '--is-inside-work-tree'])
  if (inside !== 'true') {
    return null
  }

  const toplevel = await runGit(checkoutPath, ['rev-parse', '--show-toplevel'])
  if (!samePath(toplevel, checkoutPath)) {
    return null
  }

  const commonDir = await runGit(toplevel, [
    'rev-parse',
    '--path-format=absolute',
    '--git-common-dir'
  ])
  const repoPath = basename(commonDir) === '.git' ? dirname(commonDir) : toplevel
  const branch = (await runGitAllowFail(toplevel, ['rev-parse', '--abbrev-ref', 'HEAD'])) ?? 'HEAD'

  return {
    repoPath,
    checkoutPath: toplevel,
    branch
  }
}

export async function inspectExistingWorktree(targetPath: string): Promise<WorktreeMemberRecord[]> {
  const resolved = resolve(targetPath)
  if (!existsSync(resolved) || !statSync(resolved).isDirectory()) {
    return []
  }

  const self = await readCheckoutMember(resolved)
  if (self) {
    return [self]
  }

  const members: WorktreeMemberRecord[] = []
  for (const entry of readdirSync(resolved, { withFileTypes: true })) {
    if (!entry.isDirectory() || entry.name.startsWith('.')) {
      continue
    }
    const member = await readCheckoutMember(join(resolved, entry.name))
    if (member) {
      members.push(member)
    }
  }
  return members
}

async function importExistingWorkspace(name: string, targetPath: string): Promise<WorktreeView> {
  const members = await inspectExistingWorktree(targetPath)
  if (members.length === 0) {
    throw new Error(t('errors.noGitWorktree'))
  }

  const record: WorktreeRecord = {
    path: targetPath,
    name,
    createdAt: Date.now(),
    members
  }
  setWorktrees([...getWorktrees(), record])
  return toView(record)
}

export async function createWorkspaceWorktree(
  payload: CreateWorktreePayload
): Promise<WorktreeView> {
  const name = payload.name.trim()
  const targetPath = resolve(payload.targetPath)

  if (!name) {
    throw new Error(t('errors.worktreeNameRequired'))
  }
  if (getWorktrees().some((item) => samePath(item.path, targetPath))) {
    throw new Error(t('errors.worktreeExists'))
  }
  if (payload.existing) {
    if (!existsSync(targetPath) || !statSync(targetPath).isDirectory()) {
      throw new Error(t('errors.pickExistingWorktree'))
    }
    return importExistingWorkspace(name, targetPath)
  }
  if (existsSync(targetPath)) {
    if (!statSync(targetPath).isDirectory()) {
      throw new Error(t('errors.targetNotEmpty'))
    }
    if (payload.members.length > 1) {
      const occupied = plannedMemberPaths(
        targetPath,
        payload.members.map((member) => member.repoPath)
      ).find((checkoutPath) => existsSync(checkoutPath))
      if (occupied) {
        throw new Error(t('errors.memberPathExists', { path: occupied }))
      }
    } else if (readdirSync(targetPath).length > 0) {
      throw new Error(t('errors.targetNotEmpty'))
    }
  }
  if (payload.members.length === 0) {
    throw new Error(t('errors.needBaseRepo'))
  }

  const createdRoot = !existsSync(targetPath)
  const usedNames = new Set<string>()
  const created: WorktreeRecord['members'] = []

  try {
    if (payload.members.length > 1) {
      mkdirSync(targetPath, { recursive: true })
    }

    for (const member of payload.members) {
      const checkoutPath =
        payload.members.length === 1
          ? targetPath
          : join(targetPath, memberFolderName(member.repoPath, usedNames))

      const gitWorktree = await createWorktree({
        repoPath: member.repoPath,
        source: member.source,
        branch: member.branch,
        remoteBranch: member.remoteBranch,
        startPoint: member.startPoint,
        targetPath: checkoutPath,
        force: false
      })

      created.push({
        repoPath: member.repoPath,
        checkoutPath,
        branch: gitWorktree.branch ?? member.branch
      })
    }
  } catch (error) {
    for (const member of created) {
      try {
        await removeWorktree(member.repoPath, member.checkoutPath, true)
      } catch {
        // Keep rolling back the rest.
      }
    }
    if (
      createdRoot &&
      payload.members.length > 1 &&
      existsSync(targetPath) &&
      readdirSync(targetPath).length === 0
    ) {
      rmdirSync(targetPath)
    }
    throw error
  }

  const record: WorktreeRecord = {
    path: targetPath,
    name,
    createdAt: Date.now(),
    members: created,
    sharedConfig: payload.sharedConfig
  }
  setWorktrees([...getWorktrees(), record])
  return toView(record)
}

function unusedSiblingPath(targetPath: string, suffix: string): string {
  const parent = dirname(targetPath)
  const base = basename(targetPath)
  let candidate = join(parent, `${base}.${suffix}`)
  let index = 2
  while (existsSync(candidate)) {
    candidate = join(parent, `${base}.${suffix}-${index}`)
    index += 1
  }
  return candidate
}

async function convertRootCheckout(
  record: WorktreeRecord,
  member: WorktreeMemberRecord
): Promise<WorktreeMemberRecord> {
  if (!existsSync(member.checkoutPath)) {
    throw new Error(t('errors.worktreeMissingCannotAdd'))
  }

  const worktrees = await listWorktrees(member.repoPath, { includeStatus: false })
  const current = worktrees.find((item) => samePath(item.path, member.checkoutPath))
  if (!current) {
    throw new Error(t('errors.currentGitWorktreeMissing'))
  }
  if (current.isMain) {
    throw new Error(t('errors.mainCannotConvert'))
  }

  const usedNames = new Set(
    record.members
      .filter((item) => !samePath(item.checkoutPath, record.path))
      .map((item) => basename(item.checkoutPath).toLowerCase())
  )
  const nextCheckout = join(record.path, memberFolderName(member.repoPath, usedNames))
  const stagingPath = unusedSiblingPath(record.path, 'moving')

  await moveWorktree(member.repoPath, member.checkoutPath, stagingPath)
  try {
    mkdirSync(record.path, { recursive: true })
    await moveWorktree(member.repoPath, stagingPath, nextCheckout)
  } catch (error) {
    try {
      if (existsSync(record.path) && readdirSync(record.path).length === 0) {
        rmdirSync(record.path)
      }
      if (existsSync(stagingPath) && !existsSync(record.path)) {
        await moveWorktree(member.repoPath, stagingPath, record.path)
      }
    } catch {
      // Keep the original conversion error.
    }
    throw error
  }

  return {
    ...member,
    checkoutPath: nextCheckout
  }
}

async function restoreRootCheckout(rootPath: string, member: WorktreeMemberRecord): Promise<void> {
  const stagingPath = unusedSiblingPath(rootPath, 'moving')
  await moveWorktree(member.repoPath, member.checkoutPath, stagingPath)
  if (existsSync(rootPath)) {
    if (readdirSync(rootPath).length > 0) {
      throw new Error(t('errors.cannotRestoreWorktree'))
    }
    rmdirSync(rootPath)
  }
  await moveWorktree(member.repoPath, stagingPath, rootPath)
}

export async function addWorkspaceMembers(
  payload: AddWorktreeMembersPayload
): Promise<WorktreeView> {
  const records = getWorktrees()
  const record = records.find((item) => samePath(item.path, payload.worktreePath))
  if (!record) {
    throw new Error(t('errors.worktreeNotFound'))
  }
  if (!existsSync(record.path)) {
    throw new Error(t('errors.worktreeDirMissing'))
  }
  if (payload.members.length === 0) {
    throw new Error(t('errors.needBaseRepo'))
  }

  const incoming: string[] = []
  for (const member of payload.members) {
    const repoPath = resolve(member.repoPath)
    if (record.members.some((item) => samePath(item.repoPath, repoPath))) {
      throw new Error(t('errors.repoAlreadyInWorktree'))
    }
    if (incoming.some((item) => samePath(item, repoPath))) {
      throw new Error(t('errors.duplicateRepo'))
    }
    incoming.push(repoPath)
  }

  let members = [...record.members]
  let converted: { original: WorktreeMemberRecord; next: WorktreeMemberRecord } | null = null
  const created: WorktreeMemberRecord[] = []

  try {
    const rootMember = members.find((item) => samePath(item.checkoutPath, record.path))
    if (rootMember) {
      const next = await convertRootCheckout(record, rootMember)
      converted = { original: rootMember, next }
      members = members.map((item) =>
        samePath(item.checkoutPath, rootMember.checkoutPath) ? next : item
      )
    }

    const usedNames = new Set(members.map((item) => basename(item.checkoutPath).toLowerCase()))
    for (const member of payload.members) {
      const checkoutPath = join(record.path, memberFolderName(member.repoPath, usedNames))
      const gitWorktree = await createWorktree({
        repoPath: member.repoPath,
        source: member.source,
        branch: member.branch,
        remoteBranch: member.remoteBranch,
        startPoint: member.startPoint,
        targetPath: checkoutPath
      })
      created.push({
        repoPath: member.repoPath,
        checkoutPath,
        branch: gitWorktree.branch ?? member.branch
      })
    }
  } catch (error) {
    for (const member of created) {
      try {
        await removeWorktree(member.repoPath, member.checkoutPath, true)
      } catch {
        // Keep rolling back the rest.
      }
    }
    if (converted) {
      try {
        await restoreRootCheckout(record.path, converted.next)
      } catch {
        setWorktrees(
          records.map((item) => (samePath(item.path, record.path) ? { ...record, members } : item))
        )
      }
    }
    throw error
  }

  const nextRecord: WorktreeRecord = {
    ...record,
    members: [...members, ...created]
  }
  setWorktrees(records.map((item) => (samePath(item.path, record.path) ? nextRecord : item)))
  return toView(nextRecord)
}

export async function renameWorkspaceWorktree(
  worktreePath: string,
  name: string
): Promise<WorktreeView> {
  const nextName = name.trim()
  if (!nextName) {
    throw new Error(t('errors.worktreeNameRequired'))
  }

  const records = getWorktrees()
  const record = records.find((item) => samePath(item.path, worktreePath))
  if (!record) {
    throw new Error(t('errors.worktreeNotFound'))
  }

  const next = records.map((item) =>
    samePath(item.path, worktreePath) ? { ...item, name: nextName } : item
  )
  setWorktrees(next)
  return toView({ ...record, name: nextName })
}

export async function isWorkspaceDirty(worktreePath: string): Promise<boolean> {
  const issues = await listWorkspaceIssues(worktreePath)
  return issues.some((issue) => issue.reason === 'dirty')
}

export async function listWorkspaceIssues(worktreePath: string): Promise<WorktreeIssue[]> {
  const record = getWorktrees().find((item) => samePath(item.path, worktreePath))
  if (!record) {
    throw new Error(t('errors.worktreeNotFound'))
  }

  const issues: WorktreeIssue[] = []
  for (const member of record.members) {
    const repo = getRepos().find((item) => samePath(item.path, member.repoPath))
    const name = repo?.name ?? basename(member.repoPath)
    if (!existsSync(member.checkoutPath)) {
      issues.push({ name, path: member.checkoutPath, reason: 'missing' })
      continue
    }
    if (await isWorktreeDirty(member.checkoutPath)) {
      issues.push({ name, path: member.checkoutPath, reason: 'dirty' })
    }
  }
  return issues
}

export function listWorkspaceLeftovers(worktreePath: string): string[] {
  const record = getWorktrees().find((item) => samePath(item.path, worktreePath))
  if (!record) {
    throw new Error(t('errors.worktreeNotFound'))
  }
  if (
    record.members.some((member) => samePath(member.checkoutPath, record.path)) ||
    !existsSync(record.path)
  ) {
    return []
  }

  return readdirSync(record.path)
    .map((name) => join(record.path, name))
    .filter(
      (entryPath) => !record.members.some((member) => samePath(member.checkoutPath, entryPath))
    )
}

function getWorkspaceRecord(worktreePath: string): WorktreeRecord {
  const record = getWorktrees().find((item) => samePath(item.path, worktreePath))
  if (!record) {
    throw new Error(t('errors.worktreeNotFound'))
  }
  return record
}

function getWorkspaceMember(
  record: WorktreeRecord,
  checkoutPath: string
): WorktreeRecord['members'][number] {
  const member = record.members.find((item) => samePath(item.checkoutPath, checkoutPath))
  if (!member) {
    throw new Error(t('errors.memberWorktreeNotFound'))
  }
  return member
}

export async function removeWorkspaceMemberWorktree(
  worktreePath: string,
  checkoutPath: string,
  force: boolean
): Promise<{ branch: string }> {
  const record = getWorkspaceRecord(worktreePath)
  const member = getWorkspaceMember(record, checkoutPath)
  let branch = member.branch

  if (existsSync(member.checkoutPath)) {
    const worktrees = await listWorktrees(member.repoPath, { includeStatus: false })
    const target = worktrees.find((item) => samePath(item.path, member.checkoutPath))
    branch = target?.branch ?? member.branch
    await removeWorktree(member.repoPath, member.checkoutPath, force)
  }

  return { branch }
}

export async function removeWorkspaceMemberBranch(
  worktreePath: string,
  checkoutPath: string,
  branch: string
): Promise<void> {
  const record = getWorkspaceRecord(worktreePath)
  const member = getWorkspaceMember(record, checkoutPath)
  if (existsSync(member.checkoutPath)) {
    throw new Error(t('errors.worktreeStillExists'))
  }
  await deleteLocalBranch(member.repoPath, branch || member.branch)
}

export function cleanupWorkspaceRoot(worktreePath: string, removeRoot: boolean): void {
  const record = getWorkspaceRecord(worktreePath)
  if (
    record.members.some((member) => samePath(member.checkoutPath, record.path)) ||
    !existsSync(record.path)
  ) {
    return
  }
  if (removeRoot) {
    rmSync(record.path, { recursive: true, force: true })
    return
  }
  if (readdirSync(record.path).length === 0) {
    rmdirSync(record.path)
  }
}

export function forgetWorkspaceWorktree(worktreePath: string): void {
  const records = getWorktrees()
  if (!records.some((item) => samePath(item.path, worktreePath))) {
    throw new Error(t('errors.worktreeNotFound'))
  }
  setWorktrees(records.filter((item) => !samePath(item.path, worktreePath)))
}

export function suggestWorkspacePath(
  name: string,
  repoPath?: string,
  repoPaths: string[] = []
): string {
  return suggestWorktreePath(name, repoPath, getSettings(), repoPaths)
}
