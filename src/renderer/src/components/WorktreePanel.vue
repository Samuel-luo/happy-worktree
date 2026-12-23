<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { CreateOutline } from '@vicons/ionicons5'
import AddWorktreeMembersDialog from './AddWorktreeMembersDialog.vue'
import DangerousPath from './DangerousPath.vue'
import DeleteWorktreeDialog from './DeleteWorktreeDialog.vue'
import { confirmDialog, errorMessage, message } from '../feedback.ts'
import { useSettingsStore } from '../stores/settings.ts'
import { useWorkspaceStore } from '../stores/workspace.ts'
import type { WorktreeView } from '../../../shared/types.ts'

const props = defineProps<{
  mode: 'worktree' | 'repo'
}>()

const { t } = useI18n()
const workspace = useWorkspaceStore()
const settings = useSettingsStore()
const renaming = ref(false)
const renameValue = ref('')
const deleting = ref(false)
const deleteForce = ref(false)
const deleteFinished = ref(false)
const deleteTarget = ref<WorktreeView | null>(null)
const addingMembers = ref(false)
const canSaveRename = computed(() => Boolean(renameValue.value.trim()))
const deletingSelected = computed(
  () =>
    props.mode === 'worktree' &&
    Boolean(deleteTarget.value) &&
    workspace.selectedWorktree?.path === deleteTarget.value?.path
)
const worktreeLocked = computed(
  () => Boolean(workspace.selectedWorktree?.missing) || deletingSelected.value
)
const rootMember = computed(() => {
  const worktree = workspace.selectedWorktree
  if (!worktree) {
    return null
  }
  return worktree.members.find((member) => member.checkoutPath === worktree.path) ?? null
})
const deleteHintItems = computed(() => {
  const items = [t('panel.deleteGitWorktrees'), t('panel.deleteLocalBranches')]
  if (
    workspace.selectedWorktree &&
    !workspace.selectedWorktree.members.some(
      (member) => member.checkoutPath === workspace.selectedWorktree?.path
    )
  ) {
    items.push(t('panel.handleWorktreeDir'))
  }
  items.push(t('panel.forgetRecord'))
  return items
})

const defaultIdeName = computed(
  () => settings.apps.ides.find((item) => item.id === settings.settings.defaultIde)?.name ?? 'IDE'
)
const defaultTerminalName = computed(
  () =>
    settings.apps.terminals.find((item) => item.id === settings.settings.defaultTerminal)?.name ??
    t('common.terminal')
)
const otherIdeOptions = computed(() =>
  settings.apps.ides
    .filter((item) => item.id !== settings.settings.defaultIde)
    .map((item) => ({ label: item.name, key: item.id }))
)
const otherTerminalOptions = computed(() =>
  settings.apps.terminals
    .filter((item) => item.id !== settings.settings.defaultTerminal)
    .map((item) => ({ label: item.name, key: item.id }))
)
const groupOptions = computed(() => [
  { label: t('common.ungrouped'), value: '' },
  ...workspace.groups.map((group) => ({ label: group.name, value: group.id }))
])

function confirmPathLabel(path: string, worktreePath: string): string {
  return path === worktreePath ? t('panel.worktreePathLabel', { path }) : path
}

async function changeRepoGroup(groupId: string): Promise<void> {
  if (!workspace.selectedRepo) {
    return
  }
  try {
    await workspace.setRepoGroup(workspace.selectedRepo.path, groupId || undefined)
  } catch (error) {
    message.error(errorMessage(error))
  }
}

async function refresh(): Promise<void> {
  if (deletingSelected.value) {
    return
  }
  try {
    await settings.load()
    await workspace.loadRepos()
    await workspace.loadWorktrees()
  } catch (error) {
    message.error(errorMessage(error))
  }
}

async function openIde(path: string, appId?: string): Promise<void> {
  if (deletingSelected.value) {
    return
  }
  try {
    await window.api.openIde(path, appId)
  } catch (error) {
    message.error(errorMessage(error))
  }
}

async function openTerminal(path: string, appId?: string): Promise<void> {
  if (deletingSelected.value) {
    return
  }
  try {
    await window.api.openTerminal(path, appId)
  } catch (error) {
    message.error(errorMessage(error))
  }
}

async function reveal(path: string): Promise<void> {
  if (deletingSelected.value) {
    return
  }
  try {
    await window.api.reveal(path)
  } catch (error) {
    message.error(errorMessage(error))
  }
}

function startRename(): void {
  if (!workspace.selectedWorktree || deletingSelected.value) {
    return
  }
  renameValue.value = workspace.selectedWorktree.name
  renaming.value = true
}

async function saveRename(): Promise<void> {
  const worktree = workspace.selectedWorktree
  if (!worktree || !canSaveRename.value || deletingSelected.value) {
    return
  }
  try {
    await workspace.renameWorktree(worktree.path, renameValue.value)
    renaming.value = false
  } catch (error) {
    message.error(errorMessage(error))
  }
}

function openDeleteProgress(): void {
  if (!deleteTarget.value) {
    return
  }
  deleting.value = true
}

async function clearDeleteSession(): Promise<void> {
  deleting.value = false
  deleteFinished.value = false
  deleteTarget.value = null
  await workspace.loadWorktrees()
}

async function removeWorktree(): Promise<void> {
  const worktree = workspace.selectedWorktree
  if (!worktree) {
    return
  }
  if (deleteTarget.value) {
    if (deleteTarget.value.path === worktree.path) {
      openDeleteProgress()
      return
    }
    message.error(t('panel.deletingOther'))
    return
  }

  try {
    const issues = worktree.missing ? [] : await window.api.listWorktreeIssues(worktree.path)
    const dirty = issues.some((issue) => issue.reason === 'dirty')
    const dangerousPaths = [
      worktree.path,
      ...worktree.members.map((member) => member.checkoutPath)
    ].filter(
      (path, index, paths) => workspace.isDangerousPath(path) && paths.indexOf(path) === index
    )
    if (issues.length > 0 || dangerousPaths.length > 0) {
      const warnings: Array<{
        title: string
        details: Array<{ text: string; danger: boolean }>
      }> = (['dirty', 'missing'] as const).flatMap((reason) => {
        const grouped = issues.filter((issue) => issue.reason === reason)
        if (grouped.length === 0) {
          return []
        }
        return [
          {
            title: t(`issues.${reason}`),
            details: grouped.map((issue) => ({
              text: confirmPathLabel(issue.path, worktree.path),
              danger: workspace.isDangerousPath(issue.path)
            }))
          }
        ]
      })
      if (dangerousPaths.length > 0) {
        warnings.push({
          title: t('panel.dangerousPath'),
          details: dangerousPaths.map((path) => ({
            text: confirmPathLabel(path, worktree.path),
            danger: true
          }))
        })
      }
      const confirmed = await confirmDialog({
        title: t('panel.deleteTitle', { name: worktree.name }),
        warnings,
        positiveText: dirty ? t('common.forceDelete') : t('common.delete'),
        danger: true
      })
      if (!confirmed) {
        return
      }
    }

    deleteTarget.value = worktree
    deleteForce.value = dirty
    deleteFinished.value = false
    deleting.value = true
  } catch (error) {
    message.error(errorMessage(error))
  }
}

function onDeleteDialogVisible(show: boolean): void {
  deleting.value = show
  if (!show && deleteFinished.value) {
    void clearDeleteSession()
  }
}

function onDeleteCompleted(): void {
  deleteFinished.value = true
  if (!deleting.value) {
    void clearDeleteSession()
  }
}

async function onMembersAdded(): Promise<void> {
  addingMembers.value = false
  await workspace.loadWorktrees()
}

watch(
  () => workspace.selectedPath,
  () => {
    renaming.value = false
    addingMembers.value = false
  }
)

watch(deletingSelected, (locked) => {
  if (locked) {
    renaming.value = false
  }
})
</script>

<template>
  <main class="panel">
    <header class="header">
      <h1 v-if="props.mode === 'repo' && workspace.selectedRepo">
        {{ workspace.selectedRepo.name }}
      </h1>
      <div v-else-if="props.mode === 'worktree' && workspace.selectedWorktree" class="title-row">
        <n-input
          v-if="renaming"
          v-model:value="renameValue"
          size="small"
          @keyup.enter="saveRename"
        />
        <h1 v-else>{{ workspace.selectedWorktree.name }}</h1>
        <n-button
          v-if="renaming"
          size="small"
          type="primary"
          :disabled="!canSaveRename"
          @click="saveRename"
        >
          {{ t('common.save') }}
        </n-button>
        <n-button v-if="renaming" size="small" @click="renaming = false">{{
          t('common.cancel')
        }}</n-button>
        <button
          v-else
          class="rename"
          type="button"
          :aria-label="t('common.rename')"
          :disabled="deletingSelected"
          @click="startRename"
        >
          <n-icon :component="CreateOutline" />
        </button>
      </div>
      <div class="header-actions">
        <n-button :disabled="deletingSelected" @click="refresh">{{ t('common.refresh') }}</n-button>
      </div>
    </header>

    <section v-if="props.mode === 'repo' && workspace.selectedRepo" class="content">
      <div class="info-block">
        <div class="info-row">
          <span class="label">{{ t('common.path') }}</span>
          <span class="info-path">{{ workspace.selectedRepo.path }}</span>
        </div>
        <div class="info-row">
          <span class="label">{{ t('common.branch') }}</span>
          <span>{{
            workspace.selectedRepo.missing ? t('common.pathMissing') : workspace.selectedRepo.branch
          }}</span>
        </div>
        <div class="info-row">
          <span class="label">{{ t('common.status') }}</span>
          <span>{{
            workspace.selectedRepo.missing
              ? t('common.pathMissing')
              : workspace.selectedRepo.dirty
                ? t('common.dirty')
                : t('common.clean')
          }}</span>
        </div>
        <div class="info-row">
          <span class="label">{{ t('common.group') }}</span>
          <n-select
            :value="workspace.selectedRepo.groupId ?? ''"
            :options="groupOptions"
            :to="true"
            @update:value="(groupId: string) => changeRepoGroup(groupId)"
          />
        </div>
      </div>

      <div class="toolbar">
        <n-button-group>
          <n-button
            type="primary"
            :disabled="workspace.selectedRepo.missing"
            @click="openIde(workspace.selectedRepo.path)"
          >
            {{ defaultIdeName }}
          </n-button>
          <n-dropdown
            v-if="otherIdeOptions.length"
            trigger="click"
            :to="true"
            :options="otherIdeOptions"
            @select="(appId: string) => openIde(workspace.selectedRepo!.path, appId)"
          >
            <n-button type="primary" :disabled="workspace.selectedRepo.missing">▾</n-button>
          </n-dropdown>
        </n-button-group>
        <n-button-group>
          <n-button
            :disabled="workspace.selectedRepo.missing"
            @click="openTerminal(workspace.selectedRepo.path)"
          >
            {{ defaultTerminalName }}
          </n-button>
          <n-dropdown
            v-if="otherTerminalOptions.length"
            trigger="click"
            :to="true"
            :options="otherTerminalOptions"
            @select="(appId: string) => openTerminal(workspace.selectedRepo!.path, appId)"
          >
            <n-button :disabled="workspace.selectedRepo.missing">▾</n-button>
          </n-dropdown>
        </n-button-group>
        <n-button
          :disabled="workspace.selectedRepo.missing"
          @click="reveal(workspace.selectedRepo.path)"
        >
          {{ t('common.reveal') }}
        </n-button>
      </div>
    </section>

    <section v-else-if="props.mode === 'worktree' && workspace.selectedWorktree" class="content">
      <div class="info-block">
        <div class="info-row">
          <span class="label">{{ t('common.path') }}</span>
          <span class="info-path">
            <DangerousPath
              :text="workspace.selectedWorktree.path"
              :dangerous="workspace.isDangerousPath(workspace.selectedWorktree.path)"
            />
          </span>
        </div>
        <div v-if="rootMember" class="info-row">
          <span class="label">{{ t('common.repo') }}</span>
          <div class="title root-member">
            <span>{{ rootMember.repoName }}</span>
            <span class="tag">{{ rootMember.branch }}</span>
            <span v-if="rootMember.dirty" class="tag warn">{{ t('common.dirty') }}</span>
            <span v-if="rootMember.missing" class="tag warn">{{ t('common.missingDir') }}</span>
            <span class="meta">{{ rootMember.shortHead }}</span>
          </div>
        </div>
        <div v-else class="info-row">
          <span class="label">{{ t('common.repo') }}</span>
          <span>{{
            t('panel.repoCount', { count: workspace.selectedWorktree.members.length })
          }}</span>
        </div>
      </div>

      <div class="toolbar">
        <n-button-group>
          <n-button
            type="primary"
            :disabled="worktreeLocked"
            @click="openIde(workspace.selectedWorktree.path)"
          >
            {{ defaultIdeName }}
          </n-button>
          <n-dropdown
            v-if="otherIdeOptions.length"
            trigger="click"
            :to="true"
            :disabled="worktreeLocked"
            :options="otherIdeOptions"
            @select="(appId: string) => openIde(workspace.selectedWorktree!.path, appId)"
          >
            <n-button type="primary" :disabled="worktreeLocked">▾</n-button>
          </n-dropdown>
        </n-button-group>
        <n-button-group>
          <n-button
            :disabled="worktreeLocked"
            @click="openTerminal(workspace.selectedWorktree.path)"
          >
            {{ defaultTerminalName }}
          </n-button>
          <n-dropdown
            v-if="otherTerminalOptions.length"
            trigger="click"
            :to="true"
            :disabled="worktreeLocked"
            :options="otherTerminalOptions"
            @select="(appId: string) => openTerminal(workspace.selectedWorktree!.path, appId)"
          >
            <n-button :disabled="worktreeLocked">▾</n-button>
          </n-dropdown>
        </n-button-group>
        <n-button :disabled="worktreeLocked" @click="reveal(workspace.selectedWorktree.path)">
          {{ t('common.reveal') }}
        </n-button>
        <n-button :disabled="worktreeLocked" @click="addingMembers = true">{{
          t('panel.addRepo')
        }}</n-button>
        <n-tooltip :disabled="deletingSelected" trigger="hover">
          <template #trigger>
            <n-button
              type="error"
              @click="deletingSelected ? openDeleteProgress() : removeWorktree()"
            >
              <template v-if="deletingSelected && !deleteFinished" #icon>
                <n-spin :size="14" stroke="#fff" />
              </template>
              {{ deletingSelected ? t('panel.viewDeleteProgress') : t('common.delete') }}
            </n-button>
          </template>
          <div class="delete-hint">
            <div>{{ t('panel.deleteWill') }}</div>
            <ul>
              <li v-for="item in deleteHintItems" :key="item">{{ item }}</li>
            </ul>
          </div>
        </n-tooltip>
      </div>

      <div v-if="!rootMember" class="list">
        <article
          v-for="member in workspace.selectedWorktree.members"
          :key="member.checkoutPath"
          class="row"
        >
          <div class="info">
            <div class="title">
              <span>{{ member.repoName }}</span>
              <span class="tag">{{ member.branch }}</span>
              <span v-if="member.dirty" class="tag warn">{{ t('common.dirty') }}</span>
              <span v-if="member.missing" class="tag warn">{{ t('common.missingDir') }}</span>
            </div>
            <div class="path" :class="{ danger: workspace.isDangerousPath(member.checkoutPath) }">
              <DangerousPath
                :text="member.checkoutPath"
                :dangerous="workspace.isDangerousPath(member.checkoutPath)"
              />
            </div>
          </div>
          <div class="meta">{{ member.shortHead }}</div>
        </article>
      </div>
    </section>

    <AddWorktreeMembersDialog
      v-if="workspace.selectedWorktree"
      v-model="addingMembers"
      :worktree="workspace.selectedWorktree"
      @added="onMembersAdded"
    />

    <DeleteWorktreeDialog
      v-if="deleteTarget"
      :model-value="deleting"
      :worktree="deleteTarget"
      :force="deleteForce"
      @update:model-value="onDeleteDialogVisible"
      @completed="onDeleteCompleted"
    />
  </main>
</template>

<style scoped>
.panel {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-width: 0;
  min-height: 0;
  overflow: hidden;
  padding: 22px 24px;
}

.header {
  display: flex;
  flex: none;
  justify-content: space-between;
  align-items: center;
  gap: 16px;
  margin-bottom: 20px;
}

.content {
  flex: 1;
  min-height: 0;
  overflow: auto;
  scrollbar-gutter: stable;
}

h1 {
  margin: 0;
  overflow: hidden;
  font-size: 22px;
  font-weight: 500;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.path,
.meta {
  color: #9a968e;
}

.path.danger {
  color: #e5484d;
  overflow: visible;
  text-overflow: unset;
  white-space: normal;
}

.path {
  margin: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.info-block {
  display: flex;
  flex-direction: column;
  gap: 10px;
  margin-bottom: 16px;
  padding: 14px;
  border: 1px solid #2e3236;
  border-radius: 10px;
  background: #222528;
}

.info-row {
  display: grid;
  grid-template-columns: 72px minmax(0, 1fr);
  gap: 12px;
  align-items: start;
}

.label {
  color: #9a968e;
}

.info-path {
  overflow-wrap: anywhere;
}

.info-path.danger {
  color: #e5484d;
}

.header-actions,
.toolbar {
  display: flex;
  gap: 8px;
}

.header-actions {
  margin-left: auto;
}

.title-row {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}

.title-row .n-input {
  width: 240px;
}

.rename {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 0;
  border: 0;
  background: transparent;
  color: #9a968e;
  cursor: pointer;
}

.rename:hover {
  color: #d5d2cb;
}

.rename:disabled {
  cursor: not-allowed;
  opacity: 0.45;
}

.delete-hint ul {
  margin: 6px 0 0;
  padding-left: 18px;
}

.delete-hint li {
  margin: 2px 0;
}

.toolbar {
  margin-bottom: 14px;
}

.list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 72px;
  min-width: 0;
  gap: 12px;
  align-items: center;
  padding: 14px;
  border: 1px solid #2e3236;
  border-radius: 10px;
  background: #222528;
}

.title {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
  margin-bottom: 4px;
}

.title.root-member {
  margin-bottom: 0;
}

.tag {
  padding: 1px 6px;
  border-radius: 999px;
  background: #2c3428;
  color: #b7c7ab;
  font-size: 12px;
}

.tag.warn {
  background: #3a2c2a;
  color: #d7a39c;
}
</style>
