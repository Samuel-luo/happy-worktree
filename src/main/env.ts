import { delimiter } from 'path'

export function withUserPath(env: NodeJS.ProcessEnv = process.env): NodeJS.ProcessEnv {
  const extras =
    process.platform === 'darwin'
      ? ['/opt/homebrew/bin', '/usr/local/bin', `${env.HOME ?? ''}/.local/bin`]
      : process.platform === 'win32'
        ? [
            `${env.LOCALAPPDATA ?? ''}\\Programs\\cursor\\resources\\app\\bin`,
            `${env.LOCALAPPDATA ?? ''}\\Programs\\Microsoft VS Code\\bin`,
            `${env.ProgramFiles ?? ''}\\Git\\cmd`
          ]
        : ['/usr/local/bin']

  return {
    ...env,
    PATH: [...extras.filter(Boolean), env.PATH ?? ''].join(delimiter)
  }
}
