<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { darkTheme, zhCN, type GlobalThemeOverrides } from 'naive-ui'
import type { UpdateState } from '../../shared/update.ts'

const themeOverrides: GlobalThemeOverrides = {
  common: {
    primaryColor: '#8aa37a',
    primaryColorHover: '#a3b894',
    primaryColorPressed: '#738a66',
    primaryColorSuppl: '#8aa37a'
  }
}

const state = ref<UpdateState>({
  phase: 'checking',
  currentVersion: '',
  version: '',
  percent: 0,
  message: '正在检查更新…',
  manual: true
})

const showProgress = computed(() =>
  ['available', 'downloading', 'extracting', 'downloaded', 'installing'].includes(state.value.phase)
)
const canConfirm = computed(() =>
  ['available', 'downloading', 'extracting', 'downloaded'].includes(state.value.phase)
)
const confirmText = computed(() => (state.value.phase === 'downloaded' ? '安装并重启' : '更新'))
const cancelText = computed(() =>
  ['not-available', 'error', 'unsupported'].includes(state.value.phase) ? '关闭' : '取消'
)

function applyState(next: UpdateState): void {
  state.value = next
}

async function confirm(): Promise<void> {
  await window.api.confirmUpdate()
}

async function cancel(): Promise<void> {
  await window.api.cancelUpdate()
}

let stop: (() => void) | undefined

onMounted(() => {
  stop = window.api.onUpdateState(applyState)
  void window.api.getUpdateState().then(applyState)
})

onUnmounted(() => {
  stop?.()
})
</script>

<template>
  <n-config-provider :theme="darkTheme" :theme-overrides="themeOverrides" :locale="zhCN">
    <main class="panel">
      <h1>检查更新</h1>
      <p class="status">{{ state.message }}</p>
      <p v-if="state.currentVersion" class="meta">当前版本 {{ state.currentVersion }}</p>
      <n-progress
        v-if="showProgress"
        type="line"
        :percentage="state.percent"
        :show-indicator="true"
        processing
      />
      <div class="actions">
        <n-button @click="cancel">{{ cancelText }}</n-button>
        <n-button v-if="canConfirm" type="primary" @click="confirm">{{ confirmText }}</n-button>
      </div>
    </main>
  </n-config-provider>
</template>

<style scoped>
.panel {
  display: flex;
  flex-direction: column;
  gap: 12px;
  height: 100%;
  padding: 22px 24px;
}

h1 {
  margin: 0;
  font-size: 20px;
  font-weight: 500;
}

.status,
.meta {
  margin: 0;
}

.meta {
  color: #9a968e;
}

.actions {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  margin-top: auto;
}
</style>
