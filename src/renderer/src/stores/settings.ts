import { defineStore } from 'pinia'
import { ref } from 'vue'
import type { DetectedApps, Settings } from '../../../shared/types.ts'

const emptySettings: Settings = {
  defaultIde: 'cursor',
  customIdeCommand: '',
  defaultTerminal: 'terminal',
  customIdes: [],
  customTerminals: [],
  pathMode: 'sibling',
  worktreeRoot: '',
  pathNameRule: '{branch}',
  language: 'en'
}

export const useSettingsStore = defineStore('settings', () => {
  const settings = ref<Settings>({ ...emptySettings })
  const apps = ref<DetectedApps>({ ides: [], terminals: [] })

  async function load(): Promise<void> {
    settings.value = await window.api.getSettings()
    apps.value = await window.api.detectApps()
  }

  async function save(next: Settings): Promise<void> {
    settings.value = await window.api.saveSettings(next)
  }

  async function saveLanguage(language: Settings['language']): Promise<void> {
    settings.value = await window.api.saveLanguage(language)
    apps.value = await window.api.detectApps()
  }

  return {
    settings,
    apps,
    load,
    save,
    saveLanguage
  }
})
