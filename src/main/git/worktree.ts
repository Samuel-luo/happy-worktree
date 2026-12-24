import { existsSync, mkdirSync, readdirSync, renameSync, rmdirSync, statSync } from 'fs'
import { basename, dirname, join, resolve } from 'path'
import type {
  BranchInfo,
  CreateGitWorktreePayload,
  Settings,
  WorktreeInfo
} from '../../shared/types.ts'
import { assertBranchName } from './repo.ts'
import { runGit, runGitAllowFail } from './exec.ts'
import { t } from '../i18n.ts'

type ListOptions = {
  includeStatus?: boolean
}

export function normalizePath(value: string): string {
  return resolve(value)
}

export function samePath(left: string, right: string): boolean {
  const a = normalizePath(left)
  const b = normalizePath(right)
  return process.platform === 'win32' ? a.toLowerCase() === b.toLowerCase() : a === b
}

function parsePorcelain(output: string): Omit<WorktreeInfo, 'dirty' | 'missing' | 'shortHead'>[] {
  if (!output) {
    return []
  }

  const blocks = output.split(/\n\n+/)
  return blocks.map((block, index) => {
    const lines = block.split('\n')
    const pathLine = lines.find((line) => line.startsWith('worktree '))
    const headLine = lines.find((line) => line.startsWith('HEAD '))
    const branchLine = lines.find((line) => line.startsWith('branch '))
    const detached = lines.includes('detached')
    const locked = lines.some((line) => line === 'locked' || line.startsWith('locked '))
    const prunable = lines.some((line) => line === 'prunable' || line.startsWith('prunable '))
    const branchRef = branchLine?.slice('branch '.length) ?? ''

    return {
      path: pathLine?.slice('worktree '.length) ?? '',
      head: headLine?.slice('HEAD '.length) ?? '',
      branch: detached || !branchRef ? null : branchRef.replace(/^refs\/heads\//, ''),
      isMain: index === 0,
      locked,
      prunable
    }
  })
}

async function readDirty(worktreePath: string): Promise<boolean> {
  const status = await runGitAllowFail(worktreePath, ['status', '--porcelain'])
  return Boolean(status)
}

export async function listWorktrees(
  repoPath: string,
  options: ListOptions = {}
): Promise<WorktreeInfo[]> {
  const includeStatus = options.includeStatus ?? true
  const output = await runGit(repoPath, ['worktree', 'list', '--porcelain'])
  const parsed = parsePorcelain(output)

  const result: WorktreeInfo[] = []
  for (const item of parsed) {
    const missing = !existsSync(item.path)
    const dirty = includeStatus && !missing ? await readDirty(item.path) : false
    result.push({
      ...item,
      shortHead: item.head.slice(0, 7),
      dirty,
      missing
    })
  }
  return result
}

export async function readDefaultBranch(repoPath: string): Promise<string> {
  const remoteHead = await runGitAllowFail(repoPath, [
    'symbolic-ref',
    '--quiet',
    '--short',
    'refs/remotes/origin/HEAD'
  ])
  const remoteBranch = remoteHead?.split('/').slice(1).join('/')
  if (remoteBranch) {
    return remoteBranch
  }

  for (const candidate of ['main', 'master']) {
    const exists = await runGitAllowFail(repoPath, [
      'show-ref',
      '--verify',
      '--quiet',
      `refs/heads/${candidate}`
    ])
    if (exists !== null) {
      return candidate
    }
  }

  const current = await runGitAllowFail(repoPath, ['rev-parse', '--abbrev-ref', 'HEAD'])
  return current && current !== 'HEAD' ? current : 'HEAD'
}

export async function listBranches(repoPath: string): Promise<BranchInfo[]> {
  const output = await runGit(repoPath, [
    'for-each-ref',
    '--format=%(refname)%09%(refname:short)%09%(HEAD)',
    'refs/heads',
    'refs/remotes'
  ])

  const worktrees = await listWorktrees(repoPath, { includeStatus: false })
  const usedBy = new Map<string, string>()
  for (const worktree of worktrees) {
    if (worktree.branch) {
      usedBy.set(worktree.branch, worktree.path)
    }
  }

  if (!output) {
    return []
  }

  return output
    .split('\n')
    .map((line) => line.split('\t'))
    .filter((parts) => parts.length >= 2)
    .filter(([refname]) => !refname.endsWith('/HEAD'))
    .map(([refname, name, head]) => {
      const kind = refname.startsWith('refs/remotes/') ? 'remote' : 'local'
      const localName = kind === 'remote' ? name.split('/').slice(1).join('/') : name
      return {
        name,
        kind,
        current: head === '*',
        usedBy: kind === 'local' ? (usedBy.get(name) ?? null) : (usedBy.get(localName) ?? null)
      } satisfies BranchInfo
    })
}

export function slugBranch(branch: string): string {
  return (
    branch
      .replace(/[\\/]+/g, '-')
      .replace(/[^A-Za-z0-9._-]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'worktree'
  )
}

export function suggestWorktreePath(repoPath: string, branch: string, settings: Settings): string {
  const repoName = basename(repoPath)
  const slug = slugBranch(branch)

  if (settings.pathMode === 'root' && settings.worktreeRoot) {
    return join(settings.worktreeRoot, repoName, slug)
  }

  return join(dirname(repoPath), `${repoName}-${slug}`)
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

function moveDirEntries(from: string, to: string): void {
  mkdirSync(to, { recursive: true })
  for (const name of readdirSync(from)) {
    renameSync(join(from, name), join(to, name))
  }
}

function restoreDirEntries(from: string, to: string): void {
  for (const name of readdirSync(from)) {
    const source = join(from, name)
    const dest = join(to, name)
    if (!existsSync(dest)) {
      renameSync(source, dest)
      continue
    }
    const sourceStat = statSync(source)
    const destStat = statSync(dest)
    if (sourceStat.isDirectory() && destStat.isDirectory()) {
      restoreDirEntries(source, dest)
      rmdirSync(source)
      continue
    }
    if (sourceStat.isFile() && destStat.isFile()) {
      renameSync(source, dest)
      continue
    }
    throw new Error(t('errors.targetNotEmpty'))
  }
}

function stashExistingEntries(targetPath: string): string {
  if (readdirSync(targetPath).includes('.git')) {
    throw new Error(t('errors.forceCreateGitDir'))
  }
  const stashPath = unusedSiblingPath(targetPath, 'creating')
  moveDirEntries(targetPath, stashPath)
  return stashPath
}

export async function createWorktree(payload: CreateGitWorktreePayload): Promise<WorktreeInfo> {
  const repoPath = payload.repoPath
  const targetPath = resolve(payload.targetPath)
  const branch = payload.branch.trim()
  const force = payload.force === true
  let stashPath: string | null = null

  if (!branch) {
    throw new Error(t('errors.branchRequired'))
  }
  if (existsSync(targetPath)) {
    if (!statSync(targetPath).isDirectory()) {
      throw new Error(t('errors.targetNotEmpty'))
    }
    if (readdirSync(targetPath).length > 0) {
      if (!force) {
        throw new Error(t('errors.targetNotEmpty'))
      }
      stashPath = stashExistingEntries(targetPath)
    }
  }

  try {
    mkdirSync(dirname(targetPath), { recursive: true })

    await assertBranchName(repoPath, branch)

    const worktrees = await listWorktrees(repoPath, { includeStatus: false })
    const occupied = worktrees.find((item) => item.branch === branch)
    if (occupied) {
      throw new Error(t('errors.branchUsed', { branch, path: occupied.path }))
    }

    const branches = await listBranches(repoPath)

    if (payload.source === 'local') {
      const local = branches.find((item) => item.kind === 'local' && item.name === branch)
      if (!local) {
        throw new Error(t('errors.localBranchMissing', { branch }))
      }
      await runGit(repoPath, ['worktree', 'add', targetPath, branch])
    } else if (payload.source === 'remote') {
      const remoteBranch = payload.remoteBranch?.trim()
      if (!remoteBranch) {
        throw new Error(t('errors.remoteBranchRequired'))
      }
      const remote = branches.find((item) => item.kind === 'remote' && item.name === remoteBranch)
      if (!remote) {
        throw new Error(t('errors.remoteBranchMissing', { branch: remoteBranch }))
      }
      const localExists = branches.some((item) => item.kind === 'local' && item.name === branch)
      if (localExists) {
        await runGit(repoPath, ['worktree', 'add', targetPath, branch])
      } else {
        await runGit(repoPath, [
          'worktree',
          'add',
          '--track',
          '-b',
          branch,
          targetPath,
          remoteBranch
        ])
      }
    } else {
      const localExists = branches.some((item) => item.kind === 'local' && item.name === branch)
      if (localExists) {
        throw new Error(t('errors.localBranchExists', { branch }))
      }
      const startPoint = payload.startPoint?.trim() || 'HEAD'
      await runGit(repoPath, ['worktree', 'add', '-b', branch, targetPath, startPoint])
    }

    if (stashPath) {
      restoreDirEntries(stashPath, targetPath)
      rmdirSync(stashPath)
      stashPath = null
    }
  } catch (error) {
    try {
      await removeWorktree(repoPath, targetPath, true)
    } catch {
      // Keep restoring the original files.
    }
    if (stashPath && existsSync(stashPath)) {
      restoreDirEntries(stashPath, targetPath)
      if (readdirSync(stashPath).length === 0) {
        rmdirSync(stashPath)
      }
    }
    throw error
  }

  const created = (await listWorktrees(repoPath)).find((item) => samePath(item.path, targetPath))
  if (!created) {
    throw new Error(t('errors.worktreeCreatedRefreshFailed'))
  }
  return created
}

export async function moveWorktree(
  repoPath: string,
  fromPath: string,
  toPath: string
): Promise<void> {
  const targetPath = resolve(toPath)
  if (existsSync(targetPath)) {
    throw new Error(t('errors.targetExists'))
  }
  mkdirSync(dirname(targetPath), { recursive: true })
  await runGit(repoPath, ['worktree', 'move', fromPath, targetPath])
}

export async function isWorktreeDirty(worktreePath: string): Promise<boolean> {
  if (!existsSync(worktreePath)) {
    return false
  }
  return readDirty(worktreePath)
}

export async function removeWorktree(
  repoPath: string,
  worktreePath: string,
  force: boolean
): Promise<void> {
  const worktrees = await listWorktrees(repoPath, { includeStatus: false })
  const target = worktrees.find((item) => samePath(item.path, worktreePath))
  if (!target) {
    throw new Error(t('errors.worktreeNotFound'))
  }
  if (target.isMain) {
    throw new Error(t('errors.mainCannotDelete'))
  }

  const args = force
    ? ['worktree', 'remove', '--force', worktreePath]
    : ['worktree', 'remove', worktreePath]
  await runGit(repoPath, args)
}

export async function deleteLocalBranch(repoPath: string, branch: string): Promise<void> {
  const name = branch.trim()
  if (!name || name === 'HEAD') {
    return
  }

  const worktrees = await listWorktrees(repoPath, { includeStatus: false })
  if (worktrees.some((item) => item.branch === name)) {
    return
  }

  const exists = await runGitAllowFail(repoPath, [
    'show-ref',
    '--verify',
    '--quiet',
    `refs/heads/${name}`
  ])
  if (exists === null) {
    return
  }

  await runGit(repoPath, ['branch', '-D', name])
}
