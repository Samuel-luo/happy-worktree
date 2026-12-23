import { h } from 'vue'
import { createDiscreteApi, darkTheme, NAlert, zhCN } from 'naive-ui'

const { message, dialog } = createDiscreteApi(['message', 'dialog'], {
  configProviderProps: {
    theme: darkTheme,
    locale: zhCN,
    themeOverrides: {
      Button: {
        textColorError: '#fff',
        textColorHoverError: '#fff',
        textColorPressedError: '#fff',
        textColorFocusError: '#fff',
        textColorDisabledError: '#fff'
      }
    }
  }
})

export { message }

export function confirmDialog(options: {
  title: string
  content?: string
  items?: Array<
    string | { title: string; details: Array<string | { text: string; danger?: boolean }> }
  >
  warnings?: Array<{ title: string; details: Array<string | { text: string; danger?: boolean }> }>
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
                                    style: `color:${typeof detail !== 'string' && detail.danger ? '#e0a15a' : '#9a968e'};font-size:12px;overflow-wrap:anywhere;`
                                  },
                                  typeof detail === 'string' ? detail : detail.text
                                )
                              )
                            ])
                      )
                    )
                  : null,
                ...(options.warnings ?? []).map((warning) =>
                  h(
                    NAlert,
                    { type: 'warning', showIcon: true, style: 'margin-top: 8px;' },
                    {
                      default: () =>
                        h('div', [
                          h('div', warning.title),
                          ...warning.details.map((detail) =>
                            h(
                              'div',
                              {
                                style: `color:${typeof detail !== 'string' && detail.danger ? '#e0a15a' : '#9a968e'};font-size:12px;overflow-wrap:anywhere;`
                              },
                              typeof detail === 'string' ? detail : detail.text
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
      negativeText: options.negativeText ?? '取消',
      onPositiveClick: () => finish(true),
      onNegativeClick: () => finish(false),
      onClose: () => finish(null)
    })
  })
}
