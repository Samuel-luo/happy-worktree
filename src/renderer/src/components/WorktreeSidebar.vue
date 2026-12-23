<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { ChevronDownOutline, ChevronForwardOutline } from '@vicons/ionicons5'
import { confirmDialog, errorMessage, message } from '../feedback.ts'
import { useWorkspaceStore } from '../stores/workspace.ts'
const tab = defineModel<'worktree' | 'repo'>('tab', { default: 'worktree' })

const emit = defineEmits<{
  create: []
  addRepo: []
}>()

const { t } = useI18n()
const workspace = useWorkspaceStore()
const showingRepos = computed(() => tab.value === 'repo')
const creatingGroup = ref(false)
const groupName = ref('')
const renamingGroupId = ref<string | null>(null)
const renamingGroupName = ref('')
const collapsedGroupIds = ref<string[]>([])
const canSaveGroup = computed(() => Boolean(groupName.value.trim()))
const canSaveRenameGroup = computed(() => Boolean(renamingGroupName.value.trim()))

const groupedRepos = computed(() => {
  const sections = workspace.groups.map((group) => ({
    id: group.id,
    name: group.name,
    repos: workspace.repos.filter((repo) => repo.groupId === group.id)
  }))
  const ungrouped = workspace.repos.filter(
    (repo) => !repo.groupId || !workspace.groups.some((group) => group.id === repo.groupId)
  )
  return [{ id: '', name: t('common.ungrouped'), repos: ungrouped }, ...sections].filter(
    (section) => section.repos.length > 0
  )
})

async function removeRepo(repoPath: string, repoName: string): Promise<void> {
  const confirmed = await confirmDialog({
    title: t('sidebar.removeRepoTitle'),
    content: t('sidebar.removeRepoContent', { name: repoName }),
    positiveText: t('common.remove'),
    danger: true
  })
  if (!confirmed) {
    return
  }

  try {
    await workspace.removeRepo(repoPath)
  } catch (error) {
    message.error(errorMessage(error))
  }
}

async function saveGroup(): Promise<void> {
  if (!canSaveGroup.value) {
    return
  }
  try {
    await workspace.createGroup(groupName.value)
    creatingGroup.value = false
    groupName.value = ''
  } catch (error) {
    message.error(errorMessage(error))
  }
}

function groupKey(groupId: string): string {
  return groupId || 'ungrouped'
}

function isGroupCollapsed(groupId: string): boolean {
  return collapsedGroupIds.value.includes(groupKey(groupId))
}

function toggleGroup(groupId: string): void {
  const id = groupKey(groupId)
  collapsedGroupIds.value = collapsedGroupIds.value.includes(id)
    ? collapsedGroupIds.value.filter((item) => item !== id)
    : [...collapsedGroupIds.value, id]
}

function startRenameGroup(groupId: string, name: string): void {
  renamingGroupId.value = groupId
  renamingGroupName.value = name
}

async function saveRenameGroup(): Promise<void> {
  const groupId = renamingGroupId.value
  if (!groupId || !canSaveRenameGroup.value) {
    return
  }
  try {
    await workspace.renameGroup(groupId, renamingGroupName.value)
    renamingGroupId.value = null
  } catch (error) {
    message.error(errorMessage(error))
  }
}

async function removeGroup(groupId: string, name: string): Promise<void> {
  const confirmed = await confirmDialog({
    title: t('sidebar.deleteGroupTitle'),
    content: t('sidebar.deleteGroupContent', { name }),
    positiveText: t('common.delete'),
    danger: true
  })
  if (!confirmed) {
    return
  }
  try {
    await workspace.removeGroup(groupId)
  } catch (error) {
    message.error(errorMessage(error))
  }
}
</script>

<template>
  <aside class="sidebar">
    <n-tabs v-model:value="tab" type="segment" size="small">
      <n-tab name="worktree">worktree</n-tab>
      <n-tab name="repo">base repo</n-tab>
    </n-tabs>
    <div v-if="!showingRepos" class="list">
      <button
        v-for="worktree in workspace.worktrees"
        :key="worktree.path"
        class="item"
        :class="{ active: worktree.path === workspace.selectedPath, missing: worktree.missing }"
        type="button"
        @click="workspace.selectWorktree(worktree.path)"
      >
        <span class="name">{{ worktree.name }}</span>
      </button>
    </div>
    <div v-else class="list">
      <section v-for="section in groupedRepos" :key="section.id || 'ungrouped'" class="group">
        <div v-if="section.id && renamingGroupId === section.id" class="group-create">
          <n-input
            v-model:value="renamingGroupName"
            size="small"
            :placeholder="t('sidebar.groupName')"
            @keyup.enter="saveRenameGroup"
          />
          <n-button
            size="small"
            type="primary"
            :disabled="!canSaveRenameGroup"
            @click="saveRenameGroup"
          >
            {{ t('common.save') }}
          </n-button>
          <n-button size="small" @click="renamingGroupId = null">{{ t('common.cancel') }}</n-button>
        </div>
        <div
          v-else-if="section.id || groupedRepos.some((item) => item.id)"
          class="group-title"
          @click="toggleGroup(section.id)"
        >
          <span class="group-label">
            <span class="group-chevron">
              <n-icon
                :component="
                  isGroupCollapsed(section.id) ? ChevronForwardOutline : ChevronDownOutline
                "
                :size="12"
              />
            </span>
            <span class="group-name">{{ section.name }}</span>
          </span>
          <span v-if="section.id" class="group-actions">
            <button
              class="link"
              type="button"
              @click.stop="startRenameGroup(section.id, section.name)"
            >
              {{ t('common.rename') }}
            </button>
            <button class="link" type="button" @click.stop="removeGroup(section.id, section.name)">
              {{ t('common.delete') }}
            </button>
          </span>
        </div>
        <template v-if="!isGroupCollapsed(section.id)">
          <button
            v-for="repo in section.repos"
            :key="repo.path"
            class="item repo"
            :class="{ active: repo.path === workspace.selectedRepoPath, missing: repo.missing }"
            type="button"
            @click="workspace.selectRepo(repo.path)"
          >
            <span class="name">{{ repo.name }}</span>
            <span class="remove" @click.stop="removeRepo(repo.path, repo.name)">{{
              t('common.remove')
            }}</span>
          </button>
        </template>
      </section>
      <div v-if="creatingGroup" class="group-create">
        <n-input
          v-model:value="groupName"
          size="small"
          :placeholder="t('sidebar.groupName')"
          @keyup.enter="saveGroup"
        />
        <n-button size="small" type="primary" :disabled="!canSaveGroup" @click="saveGroup">
          {{ t('common.save') }}
        </n-button>
        <n-button size="small" @click="creatingGroup = false">{{ t('common.cancel') }}</n-button>
      </div>
    </div>
    <div class="actions">
      <n-button v-if="!showingRepos" type="primary" block @click="emit('create')">
        {{ t('sidebar.newWorktree') }}
      </n-button>
      <template v-else>
        <n-button type="primary" block @click="emit('addRepo')">{{
          t('sidebar.addRepo')
        }}</n-button>
        <n-button block @click="creatingGroup = true">{{ t('sidebar.newGroup') }}</n-button>
      </template>
    </div>
  </aside>
</template>

<style scoped>
.sidebar {
  display: flex;
  flex-direction: column;
  gap: 8px;
  height: 100%;
  min-height: 0;
  overflow: hidden;
  padding: 18px 14px;
  background: #16181a;
  border-right: 1px solid #2a2e31;
}

.sidebar :deep(.n-tabs) {
  flex: none;
}

.list {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 4px;
  width: calc(100% + 28px);
  min-height: 0;
  margin: 0 -14px;
  overflow: auto;
  padding: 0 14px;
}

.group {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.group-title {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  min-height: 22px;
  padding: 6px 4px 2px;
  color: #7d7972;
  font-size: 11px;
  line-height: 22px;
  cursor: pointer;
}

.group-label {
  display: flex;
  align-items: center;
  gap: 4px;
  min-width: 0;
  height: 22px;
}

.group-chevron {
  display: inline-flex;
  flex: none;
  align-items: center;
  justify-content: center;
  width: 12px;
  height: 22px;
}

.group-chevron :deep(.n-icon) {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 12px;
  height: 12px;
  line-height: 0;
}

.group-chevron :deep(.n-icon svg) {
  display: block;
  width: 12px;
  height: 12px;
}

.group-name {
  display: flex;
  align-items: center;
  height: 22px;
  line-height: 22px;
}

.group-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  height: 22px;
}

.link {
  display: inline-flex;
  align-items: center;
  height: 22px;
  padding: 0;
  border: 0;
  background: transparent;
  color: #9a968e;
  line-height: 22px;
  cursor: pointer;
}

.group-create {
  display: flex;
  gap: 6px;
  margin: 8px 0 4px;
}

.item {
  display: block;
  width: 100%;
  padding: 10px;
  border: 1px solid transparent;
  border-radius: 8px;
  background: transparent;
  color: inherit;
  text-align: left;
  cursor: pointer;
}

.item.repo {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.item:hover,
.item.active {
  background: #222528;
  border-color: #34383c;
}

.item.missing .name {
  color: #c17b72;
}

.name {
  display: block;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.remove {
  flex: none;
  color: #9a968e;
  font-size: 12px;
  cursor: pointer;
}

.remove:hover {
  color: #d5d2cb;
}

.actions {
  display: flex;
  flex: none;
  flex-direction: column;
  gap: 8px;
}
</style>
