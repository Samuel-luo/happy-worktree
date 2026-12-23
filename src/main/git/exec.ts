import { execFile } from 'child_process'
import { promisify } from 'util'
import { withUserPath } from '../env.ts'
import { t } from '../i18n.ts'

const execFileAsync = promisify(execFile)

export async function runGit(cwd: string, args: string[]): Promise<string> {
  try {
    const { stdout } = await execFileAsync('git', args, {
      cwd,
      env: withUserPath(),
      windowsHide: true,
      maxBuffer: 10 * 1024 * 1024
    })
    return stdout.replace(/\s+$/, '')
  } catch (error) {
    const err = error as NodeJS.ErrnoException & { stderr?: string }
    if (err.code === 'ENOENT') {
      throw new Error(t('errors.gitMissing'), { cause: error })
    }
    throw new Error((err.stderr || err.message).trim(), { cause: error })
  }
}

export async function runGitAllowFail(cwd: string, args: string[]): Promise<string | null> {
  try {
    return await runGit(cwd, args)
  } catch {
    return null
  }
}
