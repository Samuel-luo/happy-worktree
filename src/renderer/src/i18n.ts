import { createI18n } from 'vue-i18n'
import { dateEnUS, dateZhCN, enUS, zhCN } from 'naive-ui'
import { ref } from 'vue'
import { messages } from '../../shared/messages.ts'
import type { AppLanguage } from '../../shared/locale.ts'

export const i18n = createI18n({
  legacy: false,
  locale: 'en',
  fallbackLocale: 'en',
  messages
})

export const naiveLocale = ref(enUS)
export const naiveDateLocale = ref(dateEnUS)

export function applyLanguage(language: AppLanguage): void {
  i18n.global.locale.value = language
  naiveLocale.value = language === 'zh' ? zhCN : enUS
  naiveDateLocale.value = language === 'zh' ? dateZhCN : dateEnUS
}

export function t(key: string, params?: Record<string, string | number>): string {
  return i18n.global.t(key, params ?? {})
}
