import { computed, h } from 'vue'
import { createDiscreteApi, darkTheme, NAlert } from 'naive-ui'
import DangerousPath from './components/DangerousPath.vue'
import { naiveDateLocale, naiveLocale, t } from './i18n.ts'

const { message, dialog } = createDiscreteApi(['message', 'dialog'], {
  configProviderProps: computed(() => ({
    theme: darkTheme,
    locale: naiveLocale.value,
    dateLocale: naiveDateLocale.value,
    themeOverrides: {
      Button: {
        textColorError: '#fff',
        textColorHoverError: '#fff',
        textColorPressedError: '#fff',
        textColorFocusError: '#fff',
        textColorDisabledError: '#fff'
      }
    }
  }))
})

export { message }

export function errorMessage(error: unknown): string {
  if (error instanceof Error) {
    return error.message.replace(/^Error invoking remote method '[^']+': Error: /, '')
  }
  return t('common.operationFailed')
}

export function confirmDialog(options: {
  title: string
  content?: string
  items?: Array<
    string | { title: string; details: Array<string | { text: string; danger?: boolean }> }
  >
  warnings?: Array<{
    title: string
    details: Array<string | { text: string; danger?: boolean }>
  }>
  positiveText: string
  negativeText?: string
  danger?: boolean
}): Promise<boolean | null> {
  return new Promise((resolve) => {
    let settled = false
    const finish = (value: boolean | null): void => {
      if (settled) {
        return
      }
      settled = true
      resolve(value)
    }

    const showDialog = options.danger ? dialog.error : dialog.warning
    showDialog({
      title: options.title,
      content:
        options.items?.length || options.warnings?.length
          ? () =>
              h('div', [
                options.content ? h('p', { style: 'margin: 0 0 8px;' }, options.content) : null,
                options.items?.length
                  ? h(
                      'ul',
                      { style: 'margin: 0; padding-left: 18px;' },
                      options.items.map((item) =>
                        typeof item === 'string'
                          ? h('li', { style: 'margin: 4px 0; overflow-wrap: anywhere;' }, item)
                          : h('li', { style: 'margin: 4px 0; overflow-wrap: anywhere;' }, [
                              h('div', item.title),
                              ...item.details.map((detail) =>
                                h(
                                  'div',
                                  {
                                    style: `color:${typeof detail !== 'string' && detail.danger ? '#e5484d' : '#9a968e'};font-size:12px;overflow-wrap:anywhere;`
                                  },
                                  [
                                    h(DangerousPath, {
                                      text: typeof detail === 'string' ? detail : detail.text,
                                      dangerous:
                                        typeof detail !== 'string' && Boolean(detail.danger)
                                    })
                                  ]
                                )
                              )
                            ])
                      )
                    )
                  : null,
                ...(options.warnings ?? []).map((warning, index) =>
                  h(
                    NAlert,
                    {
                      type: 'warning',
                      showIcon: true,
                      style:
                        index === 0 && !options.content && !options.items?.length
                          ? undefined
                          : 'margin-top: 8px;'
                    },
                    {
                      default: () =>
                        h('div', [
                          h('div', warning.title),
                          h(
                            'ul',
                            { style: 'margin: 4px 0 0; padding-left: 16px;' },
                            warning.details.map((detail) =>
                              h(
                                'li',
                                {
                                  style: `color:${typeof detail !== 'string' && detail.danger ? '#e5484d' : '#9a968e'};font-size:12px;overflow-wrap:anywhere;`
                                },
                                [
                                  h(DangerousPath, {
                                    text: typeof detail === 'string' ? detail : detail.text,
                                    dangerous: typeof detail !== 'string' && Boolean(detail.danger)
                                  })
                                ]
                              )
                            )
                          )
                        ])
                    }
                  )
                )
              ])
          : (options.content ?? ''),
      positiveText: options.positiveText,
      positiveButtonProps: options.danger ? { type: 'error' } : undefined,
      negativeText: options.negativeText ?? t('common.cancel'),
      onPositiveClick: () => finish(true),
      onNegativeClick: () => finish(false),
      onClose: () => finish(null)
    })
  })
}
