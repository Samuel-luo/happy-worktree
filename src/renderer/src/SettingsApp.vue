<script setup lang="ts">
import { onMounted, ref } from 'vue'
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
