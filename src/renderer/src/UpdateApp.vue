<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { darkTheme, type GlobalThemeOverrides } from 'naive-ui'
import { useI18n } from 'vue-i18n'
import type { UpdateState } from '../../shared/update.ts'
import { naiveDateLocale, naiveLocale } from './i18n.ts'

const { t } = useI18n()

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
  message: '',
  manual: true,
  background: false
})

const downloading = computed(() => ['downloading', 'extracting'].includes(state.value.phase))
const downloaded = computed(() => state.value.phase === 'downloaded')
const checking = computed(() => state.value.phase === 'checking')
const canCheck = computed(
  () => !['downloading', 'extracting', 'downloaded', 'installing'].includes(state.value.phase)
)
const confirmLoading = computed(() =>
  ['downloading', 'extracting', 'installing'].includes(state.value.phase)
)
const showProgress = computed(() =>
  ['downloading', 'extracting', 'downloaded', 'installing'].includes(state.value.phase)
)
const canConfirm = computed(() =>
  ['available', 'downloading', 'extracting', 'downloaded', 'installing'].includes(state.value.phase)
)
const confirmText = computed(() =>
  downloaded.value ? t('update.installRestart') : t('update.update')
)
const cancelText = computed(() => {
  if (downloading.value) {
    return t('update.cancelDownload')
  }
  if (downloaded.value) {
    return t('update.cancelUpdate')
  }
  if (['not-available', 'error', 'unsupported'].includes(state.value.phase)) {
    return t('common.close')
  }
  return t('common.cancel')
})
const statusText = computed(() => {
  if (state.value.phase === 'downloading') {
    return t('update.downloading')
  }
  if (state.value.phase === 'extracting') {
    return t('update.extracting')
  }
  return state.value.message || t('update.checking')
})

function applyState(next: UpdateState): void {
  state.value = next
}

async function fitWindow(): Promise<void> {
  await nextTick()
  const panel = document.querySelector('.panel')
  if (!(panel instanceof HTMLElement)) {
    return
  }
  const height = Math.ceil(panel.getBoundingClientRect().height)
  if (height > 0) {
    await window.api.resizeUpdateWindow(height)
  }
}

async function confirm(): Promise<void> {
  if (confirmLoading.value) {
    return
  }
  await window.api.confirmUpdate()
}

async function cancel(): Promise<void> {
  await window.api.cancelUpdate()
}

async function background(): Promise<void> {
  await window.api.backgroundUpdate()
}

async function check(): Promise<void> {
  if (!canCheck.value || checking.value) {
    return
  }
  await window.api.checkForUpdates()
}

let stop: (() => void) | undefined

watch(
  state,
  () => {
    void fitWindow()
  },
  { deep: true }
)

onMounted(() => {
  stop = window.api.onUpdateState(applyState)
  void window.api.getUpdateState().then((next) => {
    applyState(next)
    void fitWindow()
  })
})

onUnmounted(() => {
  stop?.()
})
</script>

<template>
  <n-config-provider
    :theme="darkTheme"
    :theme-overrides="themeOverrides"
    :locale="naiveLocale"
    :date-locale="naiveDateLocale"
  >
    <main class="panel">
      <h1>{{ t('update.title') }}</h1>
      <p class="status">{{ statusText }}</p>
      <p v-if="state.currentVersion" class="meta">
        {{ t('update.currentVersion', { version: state.currentVersion }) }}
      </p>
      <n-progress
        v-if="showProgress"
        type="line"
        :percentage="state.percent"
        :show-indicator="true"
      />
      <div class="actions">
        <n-button @click="cancel">{{ cancelText }}</n-button>
        <n-button v-if="canCheck" :loading="checking" :disabled="checking" @click="check">
          {{ t('update.check') }}
        </n-button>
        <n-button v-if="downloading" @click="background">{{ t('update.background') }}</n-button>
        <n-button v-if="downloaded" @click="background">{{ t('update.later') }}</n-button>
        <n-button
          v-if="canConfirm"
          type="primary"
          :loading="confirmLoading"
          :disabled="confirmLoading"
          @click="confirm"
        >
          {{ confirmText }}
        </n-button>
      </div>
    </main>
  </n-config-provider>
</template>

<style>
html,
body,
#app {
  height: auto;
}
</style>

<style scoped>
.panel {
  display: flex;
  flex-direction: column;
  gap: 12px;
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

.panel :deep(.n-progress .n-progress-graph-line-fill) {
  transition: none;
}

.actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 8px;
}
</style>
