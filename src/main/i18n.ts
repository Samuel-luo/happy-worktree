import { translate } from '../shared/i18n.ts'
import { getSettings } from './store/config.ts'

export function t(key: string, params?: Record<string, string | number>): string {
  return translate(getSettings().language, key, params)
}
