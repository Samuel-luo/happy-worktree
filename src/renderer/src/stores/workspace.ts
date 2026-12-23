import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { isDangerousPath as matchDangerousPath } from '../../../shared/dangerous-path.ts'
import type {
  AddRepoResult,
  CloneRepoPayload,
  RepoGroup,
  RepoView,
  WorktreeView
} from '../../../shared/types.ts'

export const useWorkspaceStore = defineStore('workspace', () => {
  const repos = ref<RepoView[]>([])
  const groups = ref<RepoGroup[]>([])
  const worktrees = ref<WorktreeView[]>([])
  const selectedPath = ref('')
  const selectedRepoPath = ref('')
  const loadingRepos = ref(false)
  const loadingWorktrees = ref(false)
  const protectedPaths = ref<string[]>([])
  const pathPlatform = ref('darwin')

  const selectedWorktree = computed(
    () => worktrees.value.find((item) => item.path === selectedPath.value) ?? null
  )

  const selectedRepo = computed(
    () => repos.value.find((item) => item.path === selectedRepoPath.value) ?? null
  )

  function isDangerousPath(targetPath: string): boolean {
    return matchDangerousPath(targetPath, protectedPaths.value, pathPlatform.value)
  }

  async function loadProtectedPaths(): Promise<void> {
    const result = await window.api.listProtectedPaths()
    protectedPaths.value = result.paths
    pathPlatform.value = result.platform
  }

  async function loadRepos(): Promise<void> {
    loadingRepos.value = true
    try {
      repos.value = await window.api.listRepos()
      groups.value = await window.api.listGroups()
      if (!repos.value.some((item) => item.path === selectedRepoPath.value)) {
        selectedRepoPath.value = repos.value[0]?.path ?? ''
      }
    } finally {
      loadingRepos.value = false
    }
  }

  async function addRepo(): Promise<AddRepoResult> {
    try {
      const result = await window.api.addRepo()
      if (result.added.length > 0) {
        selectedRepoPath.value = result.added[result.added.length - 1].path
      }
      return result
    } finally {
      await loadRepos()
      await loadWorktrees()
    }
  }

  async function addRepoPaths(repoPaths: string[]): Promise<void> {
    await window.api.addRepoPaths(repoPaths)
    await loadRepos()
  }

  async function removeRepo(repoPath: string): Promise<void> {
    await window.api.removeRepo(repoPath)
    await loadRepos()
  }

  async function cloneRepo(payload: CloneRepoPayload): Promise<RepoView> {
    const repo = await window.api.cloneRepo(payload)
    await loadRepos()
    selectedRepoPath.value = repo.path
    return repo
  }

  async function setRepoGroup(repoPath: string, groupId?: string): Promise<void> {
    await window.api.setRepoGroup(repoPath, groupId)
    await loadRepos()
  }

  async function createGroup(name: string): Promise<void> {
    await window.api.createGroup(name)
    await loadRepos()
  }

  async function renameGroup(groupId: string, name: string): Promise<void> {
    await window.api.renameGroup(groupId, name)
    await loadRepos()
  }

  async function removeGroup(groupId: string): Promise<void> {
    await window.api.removeGroup(groupId)
    await loadRepos()
  }

  function selectRepo(repoPath: string): void {
    selectedRepoPath.value = repoPath
  }

  async function loadWorktrees(): Promise<void> {
    loadingWorktrees.value = true
    try {
      worktrees.value = await window.api.listWorktrees()
      if (!worktrees.value.some((item) => item.path === selectedPath.value)) {
        selectedPath.value = worktrees.value[0]?.path ?? ''
      }
    } finally {
      loadingWorktrees.value = false
    }
  }

  function selectWorktree(worktreePath: string): void {
    selectedPath.value = worktreePath
  }

  async function renameWorktree(worktreePath: string, name: string): Promise<void> {
    await window.api.renameWorktree(worktreePath, name)
    await loadWorktrees()
  }

  return {
    repos,
    groups,
    worktrees,
    selectedPath,
    selectedRepoPath,
    selectedWorktree,
    selectedRepo,
    loadingRepos,
    loadingWorktrees,
    isDangerousPath,
    loadProtectedPaths,
    loadRepos,
    addRepo,
    addRepoPaths,
    cloneRepo,
    setRepoGroup,
    createGroup,
    renameGroup,
    removeGroup,
    removeRepo,
    selectRepo,
    loadWorktrees,
    selectWorktree,
    renameWorktree
  }
})
