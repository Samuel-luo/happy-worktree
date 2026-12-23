<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue'
import { darkTheme, type GlobalThemeOverrides } from 'naive-ui'
import WorktreeSidebar from './components/WorktreeSidebar.vue'
import WorktreePanel from './components/WorktreePanel.vue'
import CreateWorktreeDialog from './components/CreateWorktreeDialog.vue'
import AddRepoDialog from './components/AddRepoDialog.vue'
import UpdateStatus from './components/UpdateStatus.vue'
import { errorMessage, message } from './feedback.ts'
import { applyLanguage, naiveDateLocale, naiveLocale } from './i18n.ts'
import { useSettingsStore } from './stores/settings.ts'
import { useWorkspaceStore } from './stores/workspace.ts'

const workspace = useWorkspaceStore()
const settings = useSettingsStore()
const creating = ref(false)
const addingRepo = ref(false)
const sidebarTab = ref<'worktree' | 'repo'>('worktree')

const themeOverrides: GlobalThemeOverrides = {
  common: {
    primaryColor: '#8aa37a',
    primaryColorHover: '#a3b894',
    primaryColorPressed: '#738a66',
    primaryColorSuppl: '#8aa37a'
  },
  Button: {
    textColorError: '#fff',
    textColorHoverError: '#fff',
    textColorPressedError: '#fff',
    textColorFocusError: '#fff',
    textColorDisabledError: '#fff'
  },
  Select: {
    peers: {
      InternalSelectMenu: {
        height: 'min(280px, calc(100vh - 16px))'
      }
    }
  }
}

async function boot(): Promise<void> {
  try {
    await settings.load()
    applyLanguage(settings.settings.language)
    await workspace.loadProtectedPaths()
    await workspace.loadRepos()
    await workspace.loadWorktrees()
  } catch (error) {
    message.error(errorMessage(error))
  }
}

async function onCreated(path: string): Promise<void> {
  creating.value = false
  await workspace.loadWorktrees()
  workspace.selectWorktree(path)
}

function openManageRepos(): void {
  creating.value = false
  sidebarTab.value = 'repo'
}

function onRepoAdded(): void {
  addingRepo.value = false
  sidebarTab.value = 'repo'
}

let stopSettingsChanged: (() => void) | undefined

onMounted(() => {
  void boot()
  stopSettingsChanged = window.api.onSettingsChanged(() => {
    void settings
      .load()
      .then(() => {
        applyLanguage(settings.settings.language)
      })
      .catch((error: unknown) => {
        message.error(errorMessage(error))
      })
  })
})

onUnmounted(() => {
  stopSettingsChanged?.()
})
</script>

<template>
  <n-config-provider
    class="provider"
    :theme="darkTheme"
    :theme-overrides="themeOverrides"
    :locale="naiveLocale"
    :date-locale="naiveDateLocale"
  >
    <div class="shell">
      <WorktreeSidebar
        v-model:tab="sidebarTab"
        @create="creating = true"
        @add-repo="addingRepo = true"
      />
      <WorktreePanel :mode="sidebarTab" />
      <CreateWorktreeDialog
        v-model="creating"
        @created="onCreated"
        @manage-repos="openManageRepos"
      />
      <AddRepoDialog v-model="addingRepo" @added="onRepoAdded" />
      <UpdateStatus />
    </div>
  </n-config-provider>
</template>

<style scoped>
.provider,
.shell {
  height: 100%;
  overflow: hidden;
}

.shell {
  display: grid;
  grid-template-columns: 240px 1fr;
  grid-template-rows: minmax(0, 1fr) auto;
}

.shell > * {
  min-width: 0;
  min-height: 0;
}
</style>
