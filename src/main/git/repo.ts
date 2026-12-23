import { join, resolve } from 'path'
import { existsSync } from 'fs'
import type { RepoView, RepoRecord } from '../../shared/types.ts'
import { runGit, runGitAllowFail } from './exec.ts'
import { t } from '../i18n.ts'

function samePath(left: string, right: string): boolean {
  const a = resolve(left)
  const b = resolve(right)
  return process.platform === 'win32' ? a.toLowerCase() === b.toLowerCase() : a === b
}

export async function resolveRepoRoot(selectedPath: string): Promise<string> {
  const inside = await runGitAllowFail(selectedPath, ['rev-parse', '--is-inside-work-tree'])
  if (inside !== 'true') {
    throw new Error(t('errors.notGitRepo'))
  }

  const toplevel = await runGit(selectedPath, ['rev-parse', '--show-toplevel'])
  const output = await runGit(toplevel, ['worktree', 'list', '--porcelain'])
  const mainPath = output
    .split('\n')
    .find((line) => line.startsWith('worktree '))
    ?.slice('worktree '.length)

  if (!mainPath || !samePath(toplevel, mainPath)) {
    throw new Error(t('errors.onlyMainWorktree'))
  }

  return toplevel
}

export function repoNameFromUrl(url: string): string {
  const cleaned = url
    .trim()
    .replace(/[\\/]+$/, '')
    .replace(/\.git$/i, '')
  const name = cleaned.split(/[/:]/).pop() ?? ''
  return name || 'repo'
}

export async function cloneRepo(url: string, parentDir: string, name: string): Promise<string> {
  const remote = url.trim()
  const folder = name.trim()
  if (!remote) {
    throw new Error(t('errors.remoteRequired'))
  }
  if (!folder) {
    throw new Error(t('errors.repoNameRequired'))
  }
  if (!existsSync(parentDir)) {
    throw new Error(t('errors.saveDirMissing'))
  }

  const target = join(parentDir, folder)
  if (existsSync(target)) {
    throw new Error(t('errors.targetExists'))
  }

  await runGit(parentDir, ['clone', remote, folder])
  return resolveRepoRoot(target)
}

export async function readRepoView(record: RepoRecord): Promise<RepoView> {
  if (!existsSync(record.path)) {
    return { ...record, branch: '', missing: true, dirty: false }
  }

  const branch =
    (await runGitAllowFail(record.path, ['rev-parse', '--abbrev-ref', 'HEAD'])) ?? 'HEAD'
  const status = await runGitAllowFail(record.path, ['status', '--porcelain'])

  return { ...record, branch, missing: false, dirty: Boolean(status) }
}

export async function assertBranchName(repoPath: string, branch: string): Promise<void> {
  const valid = await runGitAllowFail(repoPath, ['check-ref-format', '--branch', branch])
  if (valid === null) {
    throw new Error(t('errors.invalidBranch', { branch }))
  }
}
