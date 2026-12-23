export type AppLanguage = 'zh' | 'en'

export function isAppLanguage(value: unknown): value is AppLanguage {
  return value === 'zh' || value === 'en'
}
