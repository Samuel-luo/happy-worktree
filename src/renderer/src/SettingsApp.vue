<script setup lang="ts">
import { nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { darkTheme, type GlobalThemeOverrides } from 'naive-ui'
import SettingsPanel from './components/SettingsPanel.vue'
import { errorMessage, message } from './feedback.ts'
import { naiveDateLocale, naiveLocale } from './i18n.ts'
import { useSettingsStore } from './stores/settings.ts'

const settings = useSettingsStore()
const ready = ref(false)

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

let fitting = false
let resizeObserver: ResizeObserver | undefined

async function fitWindow(): Promise<void> {
  if (fitting) {
    return
  }
  fitting = true
  try {
    await nextTick()
    const panel = document.querySelector('.panel')
    if (!(panel instanceof HTMLElement)) {
      return
    }
    const previousMinHeight = panel.style.minHeight
    const previousHeight = panel.style.height
    panel.style.minHeight = '0px'
    panel.style.height = 'auto'
    const height = Math.ceil(panel.getBoundingClientRect().height)
    panel.style.minHeight = previousMinHeight
    panel.style.height = previousHeight
    const nextHeight = Math.min(height, window.screen.availHeight - 48)
    if (nextHeight > 0 && Math.abs(window.innerHeight - nextHeight) > 1) {
      await window.api.resizeSettingsWindow(nextHeight)
    }
  } finally {
    fitting = false
  }
}

watch(ready, (value) => {
  if (!value) {
    return
  }
  void fitWindow().then(() => {
    const panel = document.querySelector('.panel')
    if (!(panel instanceof HTMLElement)) {
      return
    }
    resizeObserver?.disconnect()
    resizeObserver = new ResizeObserver(() => {
      void fitWindow()
    })
    for (const child of panel.children) {
      resizeObserver.observe(child)
    }
  })
})

onMounted(() => {
  void settings
    .load()
    .then(() => {
      ready.value = true
    })
    .catch((error: unknown) => {
      message.error(errorMessage(error))
    })
})

onUnmounted(() => {
  resizeObserver?.disconnect()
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
    <SettingsPanel v-if="ready" />
  </n-config-provider>
</template>

<style scoped>
.provider {
  height: 100%;
  overflow: hidden;
}
</style>
