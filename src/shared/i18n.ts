import { messages } from './messages.ts'
import type { AppLanguage } from './locale.ts'

export type MessageTree = typeof messages.zh

function lookup(tree: unknown, key: string): string | undefined {
  let current: unknown = tree
  for (const part of key.split('.')) {
    if (!current || typeof current !== 'object' || !(part in current)) {
      return undefined
    }
    current = (current as Record<string, unknown>)[part]
  }
  return typeof current === 'string' ? current : undefined
}

export function translate(
  language: AppLanguage,
  key: string,
  params?: Record<string, string | number>
): string {
  const template = lookup(messages[language], key) ?? lookup(messages.en, key) ?? key
  if (!params) {
    return template
  }
  return template.replace(/\{(\w+)\}/g, (_, name: string) => String(params[name] ?? ''))
}
