<script setup lang="ts">
import { computed, h, nextTick, reactive, ref, watch } from 'vue'
import type { SelectGroupOption, SelectOption } from 'naive-ui'
import type {
  BranchInfo,
  WorktreeMemberRecord,
  WorktreeSharedConfig,
  WorktreeSource
} from '../../../shared/types.ts'
import { confirmDialog, message } from '../feedback.ts'
import { useWorkspaceStore } from '../stores/workspace.ts'

type MemberForm = {
  repoPath: string
  source: WorktreeSource
  branch: string
  remoteBranch: string
  startPoint: string
  defaultBranch: string
  branches: BranchInfo[]
}

const props = defineProps<{
  modelValue: boolean
}>()

const emit = defineEmits<{
  'update:modelValue': [value: boolean]
  created: [path: string]
  manageRepos: []
}>()

const workspace = useWorkspaceStore()
const loading = ref(false)
const submitting = ref(false)
const pathTouched = ref(false)
const tab = ref<'create' | 'existing'>('create')
const selectedRepos = ref<string[]>([])
const members = ref<MemberForm[]>([])
const existingMembers = ref<WorktreeMemberRecord[]>([])
const showConfig = ref(false)
const configConfirmed = ref(false)
const restoringConfig = ref(false)
const customizedRepos = ref<string[]>([])
const lastShared = ref({
  source: 'new' as WorktreeSource,
  branch: '',
  remoteBranch: '',
  startPoint: 'DEFAULT'
})
const sharedSyncing = ref(false)
const configSnapshot = ref<{
  members: MemberForm[]
  customizedRepos: string[]
  shared: {
    source: WorktreeSource
    branch: string
    remoteBranch: string
    startPoint: string
  }
} | null>(null)
const importing = computed(() => tab.value === 'existing')
const groupedRepos = computed(() => {
  const sections = workspace.groups.map((group) => ({
    id: group.id,
    name: group.name,
    repos: workspace.repos.filter((repo) => repo.groupId === group.id)
  }))
  const ungrouped = workspace.repos.filter(
    (repo) => !repo.groupId || !workspace.groups.some((group) => group.id === repo.groupId)
  )
  return [{ id: '', name: '未分组', repos: ungrouped }, ...sections].filter(
    (section) => section.repos.length > 0
  )
})
const repoOptions = computed<Array<SelectOption | SelectGroupOption>>(() => {
  if (workspace.groups.length === 0) {
    return workspace.repos.map((repo) => ({
      label: repo.name,
      value: repo.path
    }))
  }

  return groupedRepos.value.map((section) => ({
    type: 'group',
    key: section.id || 'ungrouped',
    label: section.name,
    children: section.repos.map((repo) => ({
      label: repo.name,
      value: repo.path
    })),
    render: ({ node, option }) =>
      h(
        'div',
        {
          class: 'repo-group-header',
          onMousedown: (event: MouseEvent) => {
            event.preventDefault()
            event.stopPropagation()
          },
          onClick: (event: MouseEvent) => {
            event.preventDefault()
            event.stopPropagation()
            toggleGroupRepos(String(option.key ?? ''))
          }
        },
        [node]
      )
  }))
})

const form = reactive({
  name: '',
  targetPath: ''
})

const shared = reactive({
  source: 'new' as WorktreeSource,
  branch: '',
  remoteBranch: '',
  startPoint: 'DEFAULT'
})

const firstRepoPath = computed(() => selectedRepos.value[0])

function memberReady(member: MemberForm): boolean {
  if (occupied(member)) {
    return false
  }
  if (member.source === 'local') {
    return Boolean(member.branch)
  }
  if (member.source === 'remote') {
    return Boolean(member.remoteBranch && member.branch.trim())
  }
  return Boolean(member.branch.trim() && member.startPoint)
}

const canConfirmConfig = computed(
  () => members.value.length > 0 && members.value.every((member) => memberReady(member))
)

const canSubmit = computed(() => {
  if (!form.name.trim() || !form.targetPath.trim() || loading.value) {
    return false
  }
  if (importing.value) {
    return existingMembers.value.length > 0
  }
  return configConfirmed.value && canConfirmConfig.value
})

function buildSharedConfig(): WorktreeSharedConfig {
  if (members.value.length === 1) {
    const member = members.value[0]
    return {
      source: member.source,
      branch: member.branch,
      remoteBranch: member.remoteBranch,
      startPoint:
        member.source === 'new' && member.startPoint === member.defaultBranch
          ? 'DEFAULT'
          : member.startPoint
    }
  }

  return {
    source: shared.source,
    branch: shared.branch,
    remoteBranch: shared.remoteBranch,
    startPoint: shared.startPoint
  }
}

function memberSummary(member: MemberForm): string {
  if (member.source === 'local') {
    return member.branch ? `本地分支 ${member.branch}` : '未选择本地分支'
  }
  if (member.source === 'remote') {
    return member.branch ? `远程分支 ${member.branch}` : '未选择远程分支'
  }
  return member.branch ? `新建分支 ${member.branch}（起点 ${member.startPoint}）` : '未填写分支名'
}

function groupRepoPaths(groupKey: string): string[] {
  const groupId = groupKey === 'ungrouped' ? '' : groupKey
  return (
    groupedRepos.value.find((section) => section.id === groupId)?.repos.map((repo) => repo.path) ??
    []
  )
}

function isGroupFullySelected(groupKey: string): boolean {
  const paths = groupRepoPaths(groupKey)
  return paths.length > 0 && paths.every((path) => selectedRepos.value.includes(path))
}

function toggleGroupRepos(groupKey: string): void {
  const paths = groupRepoPaths(groupKey)
  if (paths.length === 0) {
    return
  }
  if (isGroupFullySelected(groupKey)) {
    selectedRepos.value = selectedRepos.value.filter((path) => !paths.includes(path))
    return
  }
  selectedRepos.value = [...new Set([...selectedRepos.value, ...paths])]
}

function errorMessage(error: unknown): string {
  if (error instanceof Error) {
    return error.message.replace(/^Error invoking remote method '[^']+': Error: /, '')
  }
  return '操作失败'
}

function close(): void {
  showConfig.value = false
  emit('update:modelValue', false)
}

function rememberShared(): void {
  lastShared.value = { ...shared }
}

function markCustomized(repoPath: string): void {
  if (!customizedRepos.value.includes(repoPath)) {
    customizedRepos.value = [...customizedRepos.value, repoPath]
  }
}

function openConfig(): void {
  rememberShared()
  configSnapshot.value = {
    members: members.value.map((member) => ({ ...member })),
    customizedRepos: [...customizedRepos.value],
    shared: { ...shared }
  }
  showConfig.value = true
}

function cancelConfig(): void {
  const snapshot = configSnapshot.value
  if (snapshot) {
    restoringConfig.value = true
    Object.assign(shared, snapshot.shared)
    members.value = snapshot.members.map((member) => ({ ...member }))
    customizedRepos.value = [...snapshot.customizedRepos]
    rememberShared()
    restoringConfig.value = false
  }
  showConfig.value = false
}

function confirmConfig(): void {
  if (!canConfirmConfig.value) {
    return
  }
  configConfirmed.value = true
  showConfig.value = false
}

function localBranches(member: MemberForm): BranchInfo[] {
  return member.branches.filter((item) => item.kind === 'local')
}

function remoteBranches(member: MemberForm): BranchInfo[] {
  return member.branches.filter((item) => item.kind === 'remote')
}

function occupied(member: MemberForm): string | null {
  const current =
    member.source === 'remote'
      ? member.branches.find((item) => item.name === member.remoteBranch)
      : member.branches.find((item) => item.kind === 'local' && item.name === member.branch)
  return current?.usedBy ?? null
}

function localBranchOptions(member: MemberForm): Array<{ label: string; value: string }> {
  return localBranches(member).map((branch) => ({
    label: branch.usedBy ? `${branch.name}（已占用）` : branch.name,
    value: branch.name
  }))
}

function remoteBranchOptions(member: MemberForm): Array<{ label: string; value: string }> {
  return remoteBranches(member).map((branch) => ({
    label: branch.usedBy ? `${branch.name}（已占用）` : branch.name,
    value: branch.name
  }))
}

function startPointOptions(member: MemberForm): Array<{ label: string; value: string }> {
  return [
    { label: 'HEAD', value: 'HEAD' },
    ...localBranches(member).map((branch) => ({ label: branch.name, value: branch.name }))
  ]
}

function commonBranches(kind: 'local' | 'remote'): BranchInfo[] {
  if (members.value.length === 0) {
    return []
  }
  const [first, ...rest] = members.value
  return first.branches.filter(
    (branch) =>
      branch.kind === kind &&
      rest.every((member) =>
        member.branches.some((item) => item.kind === kind && item.name === branch.name)
      )
  )
}

function branchUsedBy(kind: 'local' | 'remote', name: string): string | null {
  const used = members.value
    .map((member) => {
      const branch = member.branches.find((item) => item.kind === kind && item.name === name)
      if (!branch?.usedBy) {
        return null
      }
      const repoName =
        workspace.repos.find((repo) => repo.path === member.repoPath)?.name ?? member.repoPath
      return `${repoName}`
    })
    .filter((item): item is string => Boolean(item))
  return used.length > 0 ? used.join('、') : null
}

function sharedLocalBranchOptions(): Array<{ label: string; value: string }> {
  return [
    { label: '各仓库主分支', value: 'DEFAULT' },
    ...commonBranches('local').map((branch) => {
      const usedBy = branchUsedBy('local', branch.name)
      return {
        label: usedBy ? `${branch.name}（已占用）` : branch.name,
        value: branch.name
      }
    })
  ]
}

function sharedRemoteBranchOptions(): Array<{ label: string; value: string }> {
  return commonBranches('remote').map((branch) => {
    const usedBy = branchUsedBy('remote', branch.name)
    return {
      label: usedBy ? `${branch.name}（已占用）` : branch.name,
      value: branch.name
    }
  })
}

function sharedStartPointOptions(): Array<{ label: string; value: string }> {
  return [
    { label: '各仓库主分支', value: 'DEFAULT' },
    { label: 'HEAD', value: 'HEAD' },
    ...commonBranches('local').map((branch) => ({ label: branch.name, value: branch.name }))
  ]
}

function resolveMemberBranch(member: MemberForm, branch: string): string {
  return branch === 'DEFAULT' ? member.defaultBranch : branch
}

function resolveMemberStartPoint(member: MemberForm, startPoint: string): string {
  const resolved = startPoint === 'DEFAULT' ? member.defaultBranch : startPoint
  return startPointOptions(member).some((item) => item.value === resolved) ? resolved : 'HEAD'
}

function applySharedTo(member: MemberForm): MemberForm {
  member.source = shared.source
  member.branch = resolveMemberBranch(
    member,
    shared.branch || (shared.source === 'new' ? form.name : shared.branch)
  )
  member.remoteBranch = shared.remoteBranch
  member.startPoint = resolveMemberStartPoint(member, shared.startPoint)
  return member
}

function applyShared(overwriteCustomized: boolean): void {
  members.value = members.value.map((member) => {
    if (!overwriteCustomized && customizedRepos.value.includes(member.repoPath)) {
      return member
    }
    return applySharedTo({
      ...member,
      branches: member.branches
    })
  })
  if (overwriteCustomized) {
    customizedRepos.value = []
  }
}

async function syncSharedToMembers(): Promise<void> {
  if (restoringConfig.value || sharedSyncing.value) {
    return
  }

  const hasCustomized = members.value.some((member) =>
    customizedRepos.value.includes(member.repoPath)
  )
  if (!hasCustomized) {
    applyShared(true)
    rememberShared()
    return
  }

  sharedSyncing.value = true
  const choice = await confirmDialog({
    title: '同步统一配置',
    content: '部分仓库已经单独修改。请选择如何同步这次统一配置。',
    positiveText: '覆盖',
    negativeText: '不覆盖'
  })
  sharedSyncing.value = false

  if (choice === null) {
    restoringConfig.value = true
    Object.assign(shared, lastShared.value)
    restoringConfig.value = false
    return
  }

  applyShared(choice)
  rememberShared()
}

async function refreshSuggestion(): Promise<void> {
  if (!form.name || pathTouched.value) {
    return
  }
  form.targetPath = await window.api.suggestPath(form.name, firstRepoPath.value)
}

async function loadMember(repoPath: string): Promise<MemberForm> {
  const { branches, defaultBranch } = await window.api.listBranches(repoPath)
  return {
    repoPath,
    source: 'new',
    branch: form.name,
    remoteBranch: '',
    startPoint: defaultBranch,
    defaultBranch,
    branches
  }
}

async function syncMembers(repoPaths: string[]): Promise<void> {
  loading.value = true
  try {
    const next: MemberForm[] = []
    for (const repoPath of repoPaths) {
      const existing = members.value.find((item) => item.repoPath === repoPath)
      const member = existing ?? (await loadMember(repoPath))
      next.push(!existing && repoPaths.length > 1 ? applySharedTo(member) : member)
    }
    members.value = next
    await refreshSuggestion()
  } catch (error) {
    message.error(errorMessage(error))
  } finally {
    loading.value = false
  }
}

function onRemoteChange(remoteBranch: string): void {
  shared.remoteBranch = remoteBranch
  shared.branch = remoteBranch.split('/').slice(1).join('/')
}

function onMemberRemoteChange(member: MemberForm, remoteBranch: string): void {
  member.remoteBranch = remoteBranch
  member.branch = remoteBranch.split('/').slice(1).join('/')
  markCustomized(member.repoPath)
}

async function inspectTarget(): Promise<void> {
  if (!importing.value || !form.targetPath) {
    existingMembers.value = []
    return
  }
  try {
    existingMembers.value = await window.api.inspectWorktree(form.targetPath)
  } catch (error) {
    existingMembers.value = []
    message.error(errorMessage(error))
  }
}

async function pickDirectory(): Promise<void> {
  try {
    const directory = await window.api.pickDirectory()
    if (!directory) {
      return
    }
    pathTouched.value = true
    form.targetPath = directory
    if (!form.name) {
      form.name =
        directory
          .replace(/[\\/]$/, '')
          .split(/[\\/]/)
          .pop() ?? ''
    }
    await inspectTarget()
  } catch (error) {
    message.error(errorMessage(error))
  }
}

async function submit(): Promise<void> {
  if (!canSubmit.value) {
    return
  }
  if (!importing.value) {
    const blocked = members.value.find((member) => occupied(member))
    if (blocked) {
      message.error(`这个分支已在 ${occupied(blocked)} 中使用`)
      return
    }
  } else {
    const missing = [
      ...new Set(
        existingMembers.value
          .map((member) => member.repoPath)
          .filter((repoPath) => !workspace.repos.some((repo) => repo.path === repoPath))
      )
    ]
    if (missing.length > 0) {
      const names = missing.map(
        (repoPath) =>
          repoPath
            .replace(/[\\/]$/, '')
            .split(/[\\/]/)
            .pop() ?? repoPath
      )
      const choice = await confirmDialog({
        title: '补充基础仓库',
        content: '当前仓库列表里没有以下仓库。是否自动补充到仓库列表？',
        items: names.map((name) => `仓库：${name}`),
        positiveText: '补充',
        negativeText: '不补充'
      })
      if (choice === null) {
        return
      }
      if (choice) {
        try {
          await workspace.addRepoPaths(missing)
        } catch (error) {
          message.error(errorMessage(error))
          return
        }
      }
    }
  }

  submitting.value = true
  try {
    const created = await window.api.createWorktree({
      name: form.name,
      targetPath: form.targetPath,
      members: importing.value
        ? []
        : members.value.map((member) => ({
            repoPath: member.repoPath,
            source: member.source,
            branch: member.branch,
            remoteBranch: member.remoteBranch,
            startPoint: member.startPoint
          })),
      existing: importing.value,
      sharedConfig: importing.value ? undefined : buildSharedConfig()
    })
    message.success(importing.value ? 'worktree 已添加' : 'worktree 已创建')
    emit('created', created.path)
  } catch (error) {
    message.error(errorMessage(error))
  } finally {
    submitting.value = false
  }
}

watch(
  () => props.modelValue,
  (open) => {
    if (!open) {
      return
    }
    tab.value = 'create'
    pathTouched.value = false
    form.name = ''
    form.targetPath = ''
    selectedRepos.value = []
    members.value = []
    existingMembers.value = []
    showConfig.value = false
    configConfirmed.value = false
    customizedRepos.value = []
    shared.source = 'new'
    shared.branch = ''
    shared.remoteBranch = ''
    shared.startPoint = 'DEFAULT'
    rememberShared()
  }
)

watch(tab, () => {
  pathTouched.value = tab.value === 'existing'
  form.name = ''
  form.targetPath = ''
  selectedRepos.value = []
  members.value = []
  existingMembers.value = []
  showConfig.value = false
  configConfirmed.value = false
  customizedRepos.value = []
  shared.source = 'new'
  shared.branch = ''
  shared.remoteBranch = ''
  shared.startPoint = 'DEFAULT'
  rememberShared()
})

watch(selectedRepos, (repoPaths) => {
  configConfirmed.value = false
  void syncMembers(repoPaths)
})

watch(
  () => form.name,
  (name, previous) => {
    if (shared.source === 'new' && (!shared.branch || shared.branch === previous)) {
      shared.branch = name
    }
    void refreshSuggestion()
  }
)

watch(
  () => shared.source,
  (source) => {
    if (restoringConfig.value) {
      return
    }
    shared.remoteBranch = ''
    if (source === 'new') {
      shared.branch = form.name
      shared.startPoint = 'DEFAULT'
      return
    }
    shared.branch = source === 'local' ? 'DEFAULT' : ''
  }
)

watch(
  shared,
  () => {
    if (restoringConfig.value || sharedSyncing.value) {
      return
    }
    void nextTick(() => {
      void syncSharedToMembers()
    })
  },
  { deep: true }
)

watch(
  () => form.targetPath,
  () => {
    void inspectTarget()
  }
)
</script>

<template>
  <n-modal
    :show="modelValue"
    preset="card"
    title="新建 worktree"
    style="width: 640px"
    :mask-closable="false"
    @update:show="(show: boolean) => !show && close()"
  >
    <n-tabs v-model:value="tab" type="segment" size="small">
      <n-tab name="create">新建</n-tab>
      <n-tab name="existing">添加已有</n-tab>
    </n-tabs>
    <n-spin :show="loading">
      <n-form label-placement="top">
        <n-form-item label="名称">
          <n-input v-model:value="form.name" placeholder="例如 feature-login" />
        </n-form-item>

        <n-form-item label="目录">
          <div class="path-row">
            <n-input v-model:value="form.targetPath" @update:value="pathTouched = true" />
            <n-button @click="pickDirectory">选择</n-button>
          </div>
        </n-form-item>

        <n-form-item v-if="importing" label="已有仓库">
          <div v-if="existingMembers.length === 0" class="hint">
            选择目录后会识别其中的 Git worktree。
          </div>
          <div v-else class="repos">
            <div v-for="member in existingMembers" :key="member.checkoutPath" class="member">
              <div class="member-title">{{ member.branch }}</div>
              <div class="hint">{{ member.checkoutPath }}</div>
            </div>
          </div>
        </n-form-item>

        <n-form-item v-else label="基础仓库">
          <div v-if="workspace.repos.length === 0" class="hint">
            先添加基础仓库，再创建 worktree。
            <n-button text type="primary" @click="emit('manageRepos')">去添加</n-button>
          </div>
          <n-select
            v-else
            v-model:value="selectedRepos"
            multiple
            filterable
            placeholder="选择基础仓库"
            :options="repoOptions"
            :to="true"
          />
        </n-form-item>

        <n-form-item v-if="!importing && members.length > 0" label="仓库配置">
          <div class="config-summary">
            <div class="config-summary-head">
              <div class="config-summary-status">
                <n-tag
                  :type="configConfirmed ? 'success' : 'warning'"
                  size="small"
                  :bordered="false"
                >
                  {{ configConfirmed ? '已配置' : '未配置' }}
                </n-tag>
                <span class="hint">已选 {{ members.length }} 个仓库</span>
              </div>
              <n-button
                :type="configConfirmed ? 'default' : 'primary'"
                :disabled="loading"
                @click="openConfig"
              >
                {{ configConfirmed ? '修改配置' : '去配置' }}
              </n-button>
            </div>
            <div v-if="configConfirmed" class="config-summary-list">
              <div v-for="member in members" :key="member.repoPath" class="config-summary-row">
                <span class="config-summary-name">
                  {{ workspace.repos.find((repo) => repo.path === member.repoPath)?.name }}
                </span>
                <span class="hint">{{ memberSummary(member) }}</span>
              </div>
            </div>
          </div>
        </n-form-item>
      </n-form>
    </n-spin>

    <template #footer>
      <div class="footer">
        <n-button @click="close">取消</n-button>
        <n-button type="primary" :loading="submitting" :disabled="!canSubmit" @click="submit">
          {{ importing ? '添加' : '创建' }}
        </n-button>
      </div>
    </template>
  </n-modal>

  <n-modal
    :show="showConfig"
    preset="card"
    title="配置仓库"
    style="width: 640px"
    :mask-closable="false"
    @update:show="(show: boolean) => !show && showConfig && cancelConfig()"
  >
    <n-form label-placement="top">
      <section v-if="members.length > 1" class="member">
        <div class="member-title">统一配置</div>
        <n-form-item label="分支来源">
          <n-radio-group v-model:value="shared.source">
            <n-radio-button value="new">新建分支</n-radio-button>
            <n-radio-button value="local">本地分支</n-radio-button>
            <n-radio-button value="remote">远程分支</n-radio-button>
          </n-radio-group>
        </n-form-item>
        <n-form-item v-if="shared.source === 'local'" label="本地分支">
          <n-select
            v-model:value="shared.branch"
            filterable
            placeholder="选择本地分支"
            :options="sharedLocalBranchOptions()"
            :to="true"
          />
        </n-form-item>
        <n-form-item v-if="shared.source === 'remote'" label="远程分支">
          <n-select
            :value="shared.remoteBranch"
            filterable
            placeholder="选择远程分支"
            :options="sharedRemoteBranchOptions()"
            :to="true"
            @update:value="onRemoteChange"
          />
        </n-form-item>
        <n-form-item v-if="shared.source !== 'local'" label="分支名">
          <n-input v-model:value="shared.branch" placeholder="例如 feature/login" />
        </n-form-item>
        <n-form-item v-if="shared.source === 'new'" label="起点">
          <n-select
            v-model:value="shared.startPoint"
            filterable
            :options="sharedStartPointOptions()"
            :to="true"
          />
        </n-form-item>
      </section>

      <section v-for="member in members" :key="member.repoPath" class="member">
        <div class="member-title">
          {{ workspace.repos.find((repo) => repo.path === member.repoPath)?.name }}
        </div>
        <n-form-item label="分支来源">
          <n-radio-group
            v-model:value="member.source"
            @update:value="() => markCustomized(member.repoPath)"
          >
            <n-radio-button value="new">新建分支</n-radio-button>
            <n-radio-button value="local">本地分支</n-radio-button>
            <n-radio-button value="remote">远程分支</n-radio-button>
          </n-radio-group>
        </n-form-item>
        <n-form-item v-if="member.source === 'local'" label="本地分支">
          <n-select
            v-model:value="member.branch"
            filterable
            placeholder="选择本地分支"
            :options="localBranchOptions(member)"
            :to="true"
            @update:value="() => markCustomized(member.repoPath)"
          />
        </n-form-item>
        <n-form-item v-if="member.source === 'remote'" label="远程分支">
          <n-select
            :value="member.remoteBranch"
            filterable
            placeholder="选择远程分支"
            :options="remoteBranchOptions(member)"
            :to="true"
            @update:value="(value: string) => onMemberRemoteChange(member, value)"
          />
        </n-form-item>
        <n-form-item v-if="member.source !== 'local'" label="分支名">
          <n-input
            v-model:value="member.branch"
            placeholder="例如 feature/login"
            @update:value="() => markCustomized(member.repoPath)"
          />
        </n-form-item>
        <n-form-item v-if="member.source === 'new'" label="起点">
          <n-select
            v-model:value="member.startPoint"
            filterable
            :options="startPointOptions(member)"
            :to="true"
            @update:value="() => markCustomized(member.repoPath)"
          />
        </n-form-item>
        <p v-if="occupied(member)" class="warn">这个分支已在 {{ occupied(member) }} 中使用</p>
      </section>
    </n-form>

    <template #footer>
      <div class="footer">
        <n-button @click="cancelConfig">取消</n-button>
        <n-button type="primary" :disabled="!canConfirmConfig" @click="confirmConfig"
          >确定</n-button
        >
      </div>
    </template>
  </n-modal>
</template>

<style scoped>
.path-row,
.footer {
  display: flex;
  gap: 8px;
  width: 100%;
}

.n-tabs {
  margin-bottom: 16px;
}

.footer {
  justify-content: flex-end;
}

.repos {
  display: flex;
  flex-direction: column;
  gap: 6px;
  width: 100%;
}

.member {
  margin-bottom: 16px;
  padding: 12px;
  border: 1px solid #2e3236;
  border-radius: 8px;
}

.member-title {
  margin-bottom: 10px;
}

.hint,
.warn {
  color: #9a968e;
  font-size: 13px;
}

.repo-group-header {
  width: 100%;
  cursor: pointer;
}

.config-summary {
  display: flex;
  flex-direction: column;
  gap: 12px;
  width: 100%;
  padding: 12px 14px;
  border: 1px solid #2e3236;
  border-radius: 8px;
  background: #222528;
}

.config-summary-head,
.config-summary-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  width: 100%;
}

.config-summary-status {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}

.config-summary-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding-top: 10px;
  border-top: 1px solid #2e3236;
}

.config-summary-name {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.warn {
  margin: -6px 0 0;
  color: #d7a39c;
}
</style>
