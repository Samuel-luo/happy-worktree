import { app } from 'electron'
import type { AppLanguage } from '../shared/locale.ts'

export function detectLanguage(): AppLanguage {
  return app.getLocaleCountryCode() === 'CN' ? 'zh' : 'en'
}
