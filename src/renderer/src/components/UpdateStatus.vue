<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import type { UpdateState } from '../../../shared/update.ts'

const { t } = useI18n()

const state = ref<UpdateState>({
  phase: 'idle',
  currentVersion: '',
  version: '',
  percent: 0,
  message: '',
  manual: false,
  background: false
})

const visible = computed(
  () =>
    state.value.background &&
    ['downloading', 'extracting', 'downloaded', 'error'].includes(state.value.phase)
)
const canCancel = computed(() => ['downloading', 'extracting'].includes(state.value.phase))
const statusText = computed(() => {
  if (state.value.phase === 'downloading') {
    return t('update.downloadingPercent', { percent: state.value.percent })
  }
  if (state.value.phase === 'extracting') {
    return t('update.extractingPercent', { percent: state.value.percent })
  }
  if (state.value.phase === 'downloaded') {
    return t('update.downloadedShort')
  }
  return state.value.message || t('update.failed')
})

function applyState(next: UpdateState): void {
  state.value = next
}

async function openUpdate(): Promise<void> {
  await window.api.openUpdateWindow()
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
  <div v-if="visible" class="status">
    <button class="summary" type="button" @click="openUpdate">
      <span>{{ statusText }}</span>
      <n-progress
        v-if="canCancel"
        class="bar"
        type="line"
        :percentage="state.percent"
        :show-indicator="false"
        :height="6"
      />
    </button>
    <n-button text size="small" @click="openUpdate">{{ t('update.view') }}</n-button>
    <n-button v-if="canCancel" text size="small" @click="cancel">{{
      t('update.cancelDownload')
    }}</n-button>
  </div>
</template>

<style scoped>
.status {
  display: flex;
  grid-column: 1 / -1;
  align-items: center;
  gap: 12px;
  min-height: 32px;
  padding: 4px 14px;
  border-top: 1px solid #2a2e31;
  background: #16181a;
}

.summary {
  display: flex;
  flex: 1;
  align-items: center;
  gap: 12px;
  min-width: 0;
  padding: 0;
  border: 0;
  background: transparent;
  color: inherit;
  text-align: left;
  cursor: pointer;
}

.summary span {
  flex: none;
  color: #d5d2cb;
  font-size: 13px;
}

.bar {
  flex: 1;
  min-width: 80px;
}

.status :deep(.n-progress .n-progress-graph-line-fill) {
  transition: none;
}
</style>
