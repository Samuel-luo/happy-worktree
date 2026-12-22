<script setup lang="ts">
import { computed, reactive, watch } from 'vue'
import type { Settings } from '../../../shared/types.ts'
import { message } from '../feedback.ts'
import { useSettingsStore } from '../stores/settings.ts'

const emit = defineEmits<{
  close: []
}>()

const settingsStore = useSettingsStore()
const form = reactive<Settings>({
  ...settingsStore.settings,
  customIdes: [...settingsStore.settings.customIdes],
  customTerminals: [...settingsStore.settings.customTerminals]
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
const canSave = computed(() => {
  if (!form.defaultIde || !form.defaultTerminal) {
    return false
  }
  if (form.pathMode === 'root' && !form.worktreeRoot.trim()) {
    return false
  }
  return true
})

function errorMessage(error: unknown): string {
  if (error instanceof Error) {
    return error.message.replace(/^Error invoking remote method '[^']+': Error: /, '')
  }
  return '操作失败'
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
    const directory = await window.api.pickDirectory()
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
      message.error('这个应用已经添加过了')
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

async function save(): Promise<void> {
  if (!canSave.value) {
    return
  }
  try {
    await settingsStore.save({
      ...form,
      customIdes: [...form.customIdes],
      customTerminals: [...form.customTerminals]
    })
    await settingsStore.load()
    message.success('设置已保存')
    emit('close')
  } catch (error) {
    message.error(errorMessage(error))
  }
}

watch(
  () => settingsStore.settings,
  (value) => {
    Object.assign(form, value)
    form.customIdes = [...(value.customIdes ?? [])]
    form.customTerminals = [...(value.customTerminals ?? [])]
    ensureSelectedApps()
  },
  { immediate: true }
)

watch([ideOptions, terminalOptions], () => {
  ensureSelectedApps()
})
</script>

<template>
  <main class="panel">
    <header class="header">
      <div>
        <h1>设置</h1>
        <p>默认打开方式和 worktree 目录规则</p>
      </div>
      <n-button @click="emit('close')">返回</n-button>
    </header>

    <n-form label-placement="top" class="form">
      <n-form-item label="默认 IDE">
        <div class="root-row">
          <n-select v-model:value="form.defaultIde" :options="ideSelectOptions" :to="true" />
          <n-button @click="addApp('ide')">添加</n-button>
          <n-button v-if="selectedIdeCustom" @click="removeApp('ide')">移除</n-button>
        </div>
      </n-form-item>

      <n-form-item label="默认终端">
        <div class="root-row">
          <n-select
            v-model:value="form.defaultTerminal"
            :options="terminalSelectOptions"
            :to="true"
          />
          <n-button @click="addApp('terminal')">添加</n-button>
          <n-button v-if="selectedTerminalCustom" @click="removeApp('terminal')">移除</n-button>
        </div>
      </n-form-item>

      <n-form-item label="目录规则">
        <n-radio-group v-model:value="form.pathMode">
          <n-radio value="sibling">仓库同级目录</n-radio>
          <n-radio value="root">统一父目录</n-radio>
        </n-radio-group>
      </n-form-item>

      <n-form-item v-if="form.pathMode === 'root'" label="父目录">
        <div class="root-row">
          <n-input v-model:value="form.worktreeRoot" />
          <n-button @click="pickRoot">选择</n-button>
        </div>
      </n-form-item>

      <n-button type="primary" :disabled="!canSave" @click="save">保存</n-button>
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

.root-row {
  display: flex;
  gap: 8px;
  width: 100%;
}
</style>
