import './assets/main.css'

import { createApp } from 'vue'
import { createPinia } from 'pinia'
import naive from 'naive-ui'
import App from './App.vue'
import { applyLanguage, i18n } from './i18n.ts'

async function start(): Promise<void> {
  try {
    const settings = await window.api.getSettings()
    applyLanguage(settings.language)
  } catch {
    applyLanguage('en')
  }

  const app = createApp(App)
  app.use(createPinia())
  app.use(naive)
  app.use(i18n)
  app.mount('#app')
}

void start()
