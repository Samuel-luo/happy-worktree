import { existsSync } from 'fs'
import { basename, dirname, extname, resolve } from 'path'
import { BrowserWindow, dialog, ipcMain } from 'electron'
import type {
  AddWorktreeMembersPayload,
  CloneRepoPayload,
  CreateWorktreePayload,
  RepoRecord,
  Settings
} from '../shared/types.ts'
import { cloneRepo, readRepoView, resolveRepoRoot } from './git/repo.ts'
import { listBranches, readDefaultBranch } from './git/worktree.ts'
import {
  addWorkspaceMembers,
  createWorkspaceWorktree,
  inspectExistingWorktree,
  isWorkspaceDirty,
  listWorkspaceIssues,
  listWorkspaceLeftovers,
  cleanupWorkspaceRoot,
  forgetWorkspaceWorktree,
  listWorkspaceWorktrees,
  removeWorkspaceMemberBranch,
  removeWorkspaceMemberWorktree,
  renameWorkspaceWorktree,
  suggestWorkspacePath,
  worktreeTargetConflict
} from './git/workspace.ts'
import { listProtectedPaths } from './platform/dangerous-path.ts'
import { detectApps } from './platform/detect.ts'
import { openIde, openTerminal, revealPath } from './platform/open.ts'
import {
  getGroups,
  getRepos,
  getSettings,
  setGroups,
  setRepos,
  setSettings
} from './store/config.ts'
import { t } from './i18n.ts'
import { setupAppMenu } from './menu.ts'
import { closeSettingsWindow, resizeSettingsWindow } from './settings-window.ts'

function senderWindow(event: Electron.IpcMainInvokeEvent): BrowserWindow | undefined {
  return BrowserWindow.fromWebContents(event.sender) ?? undefined
}

function notifySettingsChanged(senderId: number): void {
  for (const window of BrowserWindow.getAllWindows()) {
    if (!window.isDestroyed() && window.webContents.id !== senderId) {
      window.webContents.send('settings:changed')
    }
  }
}

async function loadPreviewDangerousWorktrees(): Promise<
  typeof import('../shared/preview-dangerous-worktrees.ts') | null
> {
  if (!import.meta.env.DEV) {
    return null
  }
  return import('../shared/preview-dangerous-worktrees.ts')
}

export function registerIpc(): void {
  ipcMain.handle('repos:list', async () => {
    const repos = getRepos()
    return Promise.all(repos.map((repo) => readRepoView(repo)))
  })

  ipcMain.handle('repos:add', async (event) => {
    const window = senderWindow(event)
    const result = window
      ? await dialog.showOpenDialog(window, {
          title: t('dialog.pickRepo'),
          message: t('dialog.pickRepoMessage'),
          properties: ['openDirectory', 'multiSelections']
        })
      : await dialog.showOpenDialog({
          title: t('dialog.pickRepo'),
          message: t('dialog.pickRepoMessage'),
          properties: ['openDirectory', 'multiSelections']
        })

    if (result.canceled || result.filePaths.length === 0) {
      return { added: [], errors: [] }
    }

    const repos = getRepos()
    const next = [...repos]
    const added: RepoRecord[] = []
    const errors: Array<{ name: string; reason: string }> = []

    for (const selectedPath of result.filePaths) {
      try {
        const repoPath = await resolveRepoRoot(selectedPath)
        if (next.some((repo) => repo.path === repoPath)) {
          errors.push({ name: basename(repoPath), reason: t('errors.alreadyAdded') })
          continue
        }

        const record = {
          path: repoPath,
          name: basename(repoPath),
          addedAt: Date.now()
        }
        next.push(record)
        added.push(record)
      } catch (error) {
        const detail = error instanceof Error ? error.message : t('errors.addFailed')
        errors.push({ name: basename(selectedPath), reason: detail })
      }
    }

    if (added.length > 0) {
      setRepos(next)
    }

    return {
      added: await Promise.all(added.map((repo) => readRepoView(repo))),
      errors
    }
  })

  ipcMain.handle('repos:addPaths', async (_event, repoPaths: string[]) => {
    const repos = getRepos()
    const next = [...repos]
    const added: RepoRecord[] = []

    for (const selectedPath of repoPaths) {
      const repoPath = await resolveRepoRoot(selectedPath)
      if (next.some((repo) => repo.path === repoPath)) {
        continue
      }
      const record = {
        path: repoPath,
        name: basename(repoPath),
        addedAt: Date.now()
      }
      next.push(record)
      added.push(record)
    }

    if (added.length > 0) {
      setRepos(next)
    }
    return Promise.all(added.map((repo) => readRepoView(repo)))
  })

  ipcMain.handle('repos:remove', async (_event, repoPath: string) => {
    setRepos(getRepos().filter((repo) => repo.path !== repoPath))
  })

  ipcMain.handle('repos:clone', async (_event, payload: CloneRepoPayload) => {
    const repoPath = await cloneRepo(payload.url, payload.parentDir, payload.name)
    const repos = getRepos()
    if (repos.some((repo) => repo.path === repoPath)) {
      throw new Error(t('errors.repoAlreadyAdded'))
    }
    const record = {
      path: repoPath,
      name: basename(repoPath),
      addedAt: Date.now(),
      groupId: payload.groupId
    }
    setRepos([...repos, record])
    return readRepoView(record)
  })

  ipcMain.handle('repos:setGroup', async (_event, repoPath: string, groupId?: string) => {
    setRepos(
      getRepos().map((repo) =>
        repo.path === repoPath ? { ...repo, groupId: groupId || undefined } : repo
      )
    )
  })

  ipcMain.handle('groups:list', async () => {
    return getGroups()
  })

  ipcMain.handle('groups:create', async (_event, name: string) => {
    const nextName = name.trim()
    if (!nextName) {
      throw new Error(t('errors.groupNameRequired'))
    }
    const groups = getGroups()
    if (groups.some((group) => group.name === nextName)) {
      throw new Error(t('errors.groupExists'))
    }
    const group = { id: `group:${Date.now()}`, name: nextName }
    setGroups([...groups, group])
    return group
  })

  ipcMain.handle('groups:rename', async (_event, groupId: string, name: string) => {
    const nextName = name.trim()
    if (!nextName) {
      throw new Error(t('errors.groupNameRequired'))
    }
    setGroups(
      getGroups().map((group) => (group.id === groupId ? { ...group, name: nextName } : group))
    )
  })

  ipcMain.handle('groups:remove', async (_event, groupId: string) => {
    setGroups(getGroups().filter((group) => group.id !== groupId))
    setRepos(
      getRepos().map((repo) => (repo.groupId === groupId ? { ...repo, groupId: undefined } : repo))
    )
  })

  ipcMain.handle('worktrees:list', async () => {
    const worktrees = await listWorkspaceWorktrees()
    const preview = await loadPreviewDangerousWorktrees()
    return preview ? [...preview.previewDangerousWorktrees, ...worktrees] : worktrees
  })

  ipcMain.handle('worktrees:branches', async (_event, repoPath: string) => {
    return {
      branches: await listBranches(repoPath),
      defaultBranch: await readDefaultBranch(repoPath)
    }
  })

  ipcMain.handle(
    'worktrees:suggestPath',
    async (_event, name: string, repoPath?: string, repoPaths?: string[]) => {
      return suggestWorkspacePath(name, repoPath, repoPaths)
    }
  )

  ipcMain.handle('worktrees:pathConflict', (_event, targetPath: string, repoPaths?: string[]) => {
    return targetPath.trim() ? worktreeTargetConflict(targetPath, repoPaths ?? []) : null
  })

  ipcMain.handle('worktrees:inspect', async (_event, targetPath: string) => {
    return inspectExistingWorktree(targetPath)
  })

  ipcMain.handle('worktrees:create', async (_event, payload: CreateWorktreePayload) => {
    return createWorkspaceWorktree(payload)
  })

  ipcMain.handle('worktrees:addMembers', async (_event, payload: AddWorktreeMembersPayload) => {
    return addWorkspaceMembers(payload)
  })

  ipcMain.handle('worktrees:rename', async (_event, worktreePath: string, name: string) => {
    return renameWorkspaceWorktree(worktreePath, name)
  })

  ipcMain.handle('worktrees:dirty', async (_event, worktreePath: string) => {
    return isWorkspaceDirty(worktreePath)
  })

  ipcMain.handle('worktrees:issues', async (_event, worktreePath: string) => {
    const preview = await loadPreviewDangerousWorktrees()
    if (preview?.isPreviewDangerousWorktree(worktreePath)) {
      return preview.previewDangerousIssues(worktreePath)
    }
    return listWorkspaceIssues(worktreePath)
  })

  ipcMain.handle('worktrees:leftovers', async (_event, worktreePath: string) => {
    const preview = await loadPreviewDangerousWorktrees()
    if (preview?.isPreviewDangerousWorktree(worktreePath)) {
      return preview.previewDangerousLeftovers(worktreePath)
    }
    return listWorkspaceLeftovers(worktreePath)
  })

  ipcMain.handle(
    'worktrees:removeMember',
    async (_event, worktreePath: string, checkoutPath: string, force: boolean) => {
      const preview = await loadPreviewDangerousWorktrees()
      if (preview?.isPreviewDangerousWorktree(worktreePath)) {
        return { branch: preview.previewDangerousMemberBranch(worktreePath, checkoutPath) }
      }
      return removeWorkspaceMemberWorktree(worktreePath, checkoutPath, force)
    }
  )

  ipcMain.handle(
    'worktrees:removeMemberBranch',
    async (_event, worktreePath: string, checkoutPath: string, branch: string) => {
      const preview = await loadPreviewDangerousWorktrees()
      if (preview?.isPreviewDangerousWorktree(worktreePath)) {
        return
      }
      await removeWorkspaceMemberBranch(worktreePath, checkoutPath, branch)
    }
  )

  ipcMain.handle(
    'worktrees:cleanupRoot',
    async (_event, worktreePath: string, removeRoot: boolean) => {
      const preview = await loadPreviewDangerousWorktrees()
      if (preview?.isPreviewDangerousWorktree(worktreePath)) {
        return
      }
      cleanupWorkspaceRoot(worktreePath, removeRoot)
    }
  )

  ipcMain.handle('worktrees:forget', async (_event, worktreePath: string) => {
    const preview = await loadPreviewDangerousWorktrees()
    if (preview?.isPreviewDangerousWorktree(worktreePath)) {
      return
    }
    forgetWorkspaceWorktree(worktreePath)
  })

  ipcMain.handle('paths:protected', async () => {
    return {
      platform: process.platform,
      paths: listProtectedPaths()
    }
  })

  ipcMain.handle('paths:exists', (_event, targetPath: string) => {
    return Boolean(targetPath.trim()) && existsSync(resolve(targetPath))
  })

  ipcMain.handle('apps:detect', async () => {
    return detectApps()
  })

  ipcMain.handle('open:ide', async (_event, targetPath: string, appId?: string) => {
    await openIde(targetPath, appId)
  })

  ipcMain.handle('open:terminal', async (_event, targetPath: string, appId?: string) => {
    await openTerminal(targetPath, appId)
  })

  ipcMain.handle('open:reveal', async (_event, targetPath: string) => {
    await revealPath(targetPath)
  })

  ipcMain.handle('settings:get', async () => {
    return getSettings()
  })

  ipcMain.handle('settings:set', async (event, settings: Settings) => {
    const previousLanguage = getSettings().language
    const next = setSettings(settings, true)
    if (next.language !== previousLanguage) {
      setupAppMenu()
    }
    notifySettingsChanged(event.sender.id)
    return next
  })

  ipcMain.handle('settings:setLanguage', async (event, language: Settings['language']) => {
    const next = setSettings({ ...getSettings(), language }, true)
    setupAppMenu()
    notifySettingsChanged(event.sender.id)
    return next
  })

  ipcMain.handle('settings:close', () => {
    closeSettingsWindow()
  })

  ipcMain.handle('settings:resize', (_event, height: number) => {
    resizeSettingsWindow(height)
  })

  ipcMain.handle('apps:pick', async (event) => {
    const window = senderWindow(event)
    const filters =
      process.platform === 'darwin'
        ? [{ name: 'Applications', extensions: ['app'] }]
        : [{ name: 'Applications', extensions: ['exe'] }]
    const result = window
      ? await dialog.showOpenDialog(window, {
          title: t('dialog.pickApp'),
          properties: ['openFile'],
          filters
        })
      : await dialog.showOpenDialog({
          title: t('dialog.pickApp'),
          properties: ['openFile'],
          filters
        })

    if (result.canceled || result.filePaths.length === 0) {
      return null
    }

    const appPath = result.filePaths[0]
    return {
      id: `custom:${appPath}`,
      name: basename(appPath, extname(appPath)),
      path: appPath
    }
  })

  ipcMain.handle('settings:pickDirectory', async (event, defaultPath?: string) => {
    const window = senderWindow(event)
    const currentPath = defaultPath?.trim() ? resolve(defaultPath) : ''
    const openPath = currentPath
      ? existsSync(currentPath)
        ? currentPath
        : existsSync(dirname(currentPath))
          ? dirname(currentPath)
          : undefined
      : undefined
    const options = {
      title: t('dialog.pickDirectory'),
      properties: ['openDirectory', 'createDirectory'] as Array<
        'openDirectory' | 'createDirectory'
      >,
      defaultPath: openPath
    }
    const result = window
      ? await dialog.showOpenDialog(window, options)
      : await dialog.showOpenDialog(options)

    if (result.canceled || result.filePaths.length === 0) {
      return null
    }
    return result.filePaths[0]
  })
}
