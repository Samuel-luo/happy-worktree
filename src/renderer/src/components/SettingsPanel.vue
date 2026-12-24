<script setup lang="ts">
import { computed, onMounted, onUnmounted, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { InformationCircleOutline } from '@vicons/ionicons5'
import type { Settings } from '../../../shared/types.ts'
import { confirmDialog, errorMessage, message } from '../feedback.ts'
import { useSettingsStore } from '../stores/settings.ts'

const { t } = useI18n()
const settingsStore = useSettingsStore()
const prompting = ref(false)
const defaultPathNameRule = '{branch}'
const form = reactive<Settings>({
  ...settingsStore.settings,
  customIdes: [...settingsStore.settings.customIdes],
  customTerminals: [...settingsStore.settings.customTerminals],
  pathNameRule: settingsStore.settings.pathNameRule?.trim() || defaultPathNameRule
})

const ideOptions = computed(() => [
  ...settingsStore.apps.ides.filter((item) => !item.custom),
  ...form.customIdes.map((item) => ({
    id: item.id,
    name: item.name,
    available: true,
    custom: true
  }))
])

const terminalOptions = computed(() => [
  ...settingsStore.apps.terminals.filter((item) => !item.custom),
  ...form.customTerminals.map((item) => ({
    id: item.id,
    name: item.name,
    available: true,
    custom: true
  }))
])

const ideSelectOptions = computed(() =>
  ideOptions.value.map((item) => ({ label: item.name, value: item.id }))
)
const terminalSelectOptions = computed(() =>
  terminalOptions.value.map((item) => ({ label: item.name, value: item.id }))
)

const selectedIdeCustom = computed(() =>
  form.customIdes.some((item) => item.id === form.defaultIde)
)
const selectedTerminalCustom = computed(() =>
  form.customTerminals.some((item) => item.id === form.defaultTerminal)
)
const isDirty = computed(() => !isSameSettings(form, settingsStore.settings))
const canSave = computed(() => {
  if (!isDirty.value) {
    return false
  }
  if (!form.defaultIde || !form.defaultTerminal) {
    return false
  }
  if (form.pathMode === 'root' && !form.worktreeRoot.trim()) {
    return false
  }
  if (!form.pathNameRule.trim()) {
    return false
  }
  return true
})

function sameCustomApps(left: Settings['customIdes'], right: Settings['customIdes']): boolean {
  return (
    left.length === right.length &&
    left.every(
      (item, index) =>
        item.id === right[index]?.id &&
        item.name === right[index]?.name &&
        item.path === right[index]?.path
    )
  )
}

function isSameSettings(left: Settings, right: Settings): boolean {
  return (
    left.defaultIde === right.defaultIde &&
    left.customIdeCommand === right.customIdeCommand &&
    left.defaultTerminal === right.defaultTerminal &&
    left.language === right.language &&
    left.pathMode === right.pathMode &&
    left.worktreeRoot === right.worktreeRoot &&
    left.pathNameRule === right.pathNameRule &&
    sameCustomApps(left.customIdes, right.customIdes) &&
    sameCustomApps(left.customTerminals, right.customTerminals)
  )
}

function ensureSelectedApps(): void {
  if (!ideOptions.value.some((item) => item.id === form.defaultIde)) {
    form.defaultIde = ideOptions.value[0]?.id ?? ''
  }
  if (!terminalOptions.value.some((item) => item.id === form.defaultTerminal)) {
    form.defaultTerminal = terminalOptions.value[0]?.id ?? ''
  }
}

async function pickRoot(): Promise<void> {
  try {
    const directory = await window.api.pickDirectory(form.worktreeRoot)
    if (directory) {
      form.worktreeRoot = directory
    }
  } catch (error) {
    message.error(errorMessage(error))
  }
}

async function addApp(kind: 'ide' | 'terminal'): Promise<void> {
  try {
    const app = await window.api.pickApplication()
    if (!app) {
      return
    }

    const list = kind === 'ide' ? form.customIdes : form.customTerminals
    if (list.some((item) => item.path === app.path)) {
      message.error(t('settings.appAlreadyAdded'))
      return
    }

    list.push(app)
    if (kind === 'ide') {
      form.defaultIde = app.id
    } else {
      form.defaultTerminal = app.id
    }
  } catch (error) {
    message.error(errorMessage(error))
  }
}

function removeApp(kind: 'ide' | 'terminal'): void {
  if (kind === 'ide') {
    form.customIdes = form.customIdes.filter((item) => item.id !== form.defaultIde)
  } else {
    form.customTerminals = form.customTerminals.filter((item) => item.id !== form.defaultTerminal)
  }
  ensureSelectedApps()
}

async function save(): Promise<boolean> {
  if (!canSave.value) {
    return false
  }
  try {
    await settingsStore.save({
      ...form,
      customIdes: [...form.customIdes],
      customTerminals: [...form.customTerminals]
    })
    await settingsStore.load()
    message.success(t('settings.saved'))
    await window.api.closeSettingsWindow()
    return true
  } catch (error) {
    message.error(errorMessage(error))
    return false
  }
}

async function leave(): Promise<void> {
  if (prompting.value) {
    return
  }
  if (!isDirty.value) {
    await window.api.closeSettingsWindow()
    return
  }
  prompting.value = true
  try {
    const choice = await confirmDialog({
      title: t('settings.unsavedTitle'),
      content: t('settings.unsavedContent'),
      positiveText: t('common.save'),
      negativeText: t('settings.discard')
    })
    if (choice === true) {
      await save()
      return
    }
    if (choice === false) {
      await window.api.closeSettingsWindow()
    }
  } finally {
    prompting.value = false
  }
}

watch(
  () => settingsStore.settings,
  (value) => {
    Object.assign(form, value)
    form.customIdes = [...(value.customIdes ?? [])]
    form.customTerminals = [...(value.customTerminals ?? [])]
    form.pathNameRule = value.pathNameRule?.trim() || defaultPathNameRule
    ensureSelectedApps()
  },
  { immediate: true }
)

watch([ideOptions, terminalOptions], () => {
  ensureSelectedApps()
})

let stopRequestClose: (() => void) | undefined

onMounted(() => {
  stopRequestClose = window.api.onSettingsRequestClose(() => {
    void leave()
  })
})

onUnmounted(() => {
  stopRequestClose?.()
})
</script>

<template>
  <main class="panel">
    <header class="header">
      <div>
        <h1>{{ t('settings.title') }}</h1>
        <p>{{ t('settings.subtitle') }}</p>
      </div>
    </header>

    <n-form label-placement="top" class="form">
      <n-form-item :label="t('settings.language')">
        <n-radio-group v-model:value="form.language">
          <n-radio value="zh">{{ t('settings.languageZh') }}</n-radio>
          <n-radio value="en">{{ t('settings.languageEn') }}</n-radio>
        </n-radio-group>
      </n-form-item>

      <n-form-item :label="t('settings.defaultIde')">
        <div class="root-row">
          <n-select v-model:value="form.defaultIde" :options="ideSelectOptions" :to="true" />
          <n-button @click="addApp('ide')">{{ t('common.add') }}</n-button>
          <n-button v-if="selectedIdeCustom" @click="removeApp('ide')">{{
            t('common.remove')
          }}</n-button>
        </div>
      </n-form-item>

      <n-form-item :label="t('settings.defaultTerminal')">
        <div class="root-row">
          <n-select
            v-model:value="form.defaultTerminal"
            :options="terminalSelectOptions"
            :to="true"
          />
          <n-button @click="addApp('terminal')">{{ t('common.add') }}</n-button>
          <n-button v-if="selectedTerminalCustom" @click="removeApp('terminal')">
            {{ t('common.remove') }}
          </n-button>
        </div>
      </n-form-item>

      <n-form-item>
        <template #label>
          <span class="label-with-hint">
            {{ t('settings.pathMode') }}
            <n-tooltip trigger="hover">
              <template #trigger>
                <span class="hint-trigger">
                  <n-icon class="hint-icon" :component="InformationCircleOutline" :size="16" />
                </span>
              </template>
              <div class="hint-text">{{ t('settings.pathModeHint') }}</div>
            </n-tooltip>
          </span>
        </template>
        <n-radio-group v-model:value="form.pathMode">
          <n-radio value="sibling">{{ t('settings.sibling') }}</n-radio>
          <n-radio value="root">{{ t('settings.root') }}</n-radio>
        </n-radio-group>
      </n-form-item>

      <n-form-item v-if="form.pathMode === 'root'" :label="t('settings.parentDir')">
        <div class="root-row">
          <n-input v-model:value="form.worktreeRoot" />
          <n-button @click="pickRoot">{{ t('common.select') }}</n-button>
        </div>
      </n-form-item>

      <n-form-item>
        <template #label>
          <span class="label-with-hint">
            {{ t('settings.pathNameRule') }}
            <n-tooltip trigger="hover">
              <template #trigger>
                <span class="hint-trigger">
                  <n-icon class="hint-icon" :component="InformationCircleOutline" :size="16" />
                </span>
              </template>
              <div class="hint-text">
                <div>{{ t('settings.pathNameRuleVars') }}</div>
                <ul class="hint-list">
                  <li>branch{{ t('settings.pathNameRuleBranch') }}</li>
                  <li>branch[n]{{ t('settings.pathNameRuleBranchIndex') }}</li>
                  <li>repo{{ t('settings.pathNameRuleRepo') }}</li>
                </ul>
                <div>{{ t('settings.pathNameRuleWrap') }}</div>
                <div>{{ t('settings.pathNameRuleChars') }}</div>
              </div>
            </n-tooltip>
          </span>
        </template>
        <n-input v-model:value="form.pathNameRule" :placeholder="defaultPathNameRule" />
      </n-form-item>

      <div class="actions">
        <n-button @click="leave">{{ t('common.cancel') }}</n-button>
        <n-button type="primary" :disabled="!canSave" @click="save">{{
          t('common.save')
        }}</n-button>
      </div>
    </n-form>
  </main>
</template>

<style scoped>
.panel {
  height: 100%;
  min-height: 0;
  overflow: auto;
  scrollbar-gutter: stable;
  padding: 22px 24px;
}

.header {
  display: flex;
  justify-content: space-between;
  gap: 16px;
  margin-bottom: 20px;
}

h1 {
  margin: 0 0 6px;
  font-size: 22px;
  font-weight: 500;
}

.header p {
  margin: 0;
  color: #9a968e;
}

.form {
  max-width: 520px;
}

.actions {
  display: flex;
  gap: 8px;
}

.label-with-hint {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  line-height: 1;
}

.hint-trigger {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  line-height: 1;
}

.hint-icon {
  display: inline-flex;
  align-items: center;
  color: #9a968e;
  cursor: default;
  line-height: 1;
}

.hint-text {
  max-width: 320px;
  white-space: pre-line;
}

.hint-list {
  margin: 6px 0;
  padding-left: 18px;
}

.root-row {
  display: flex;
  gap: 8px;
  width: 100%;
}
</style>
