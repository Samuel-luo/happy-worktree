function canonPath(value: string, platform: string): string {
  const win = platform === 'win32'
  let next = value.replace(/\\/g, '/')
  if (win) {
    next = next.toLowerCase()
  }
  if (next.length > 1) {
    next = next.replace(/\/+$/, '')
  }
  return next
}

export function isDangerousPath(
  targetPath: string,
  protectedPaths: string[],
  platform: string
): boolean {
  if (!targetPath.trim() || protectedPaths.length === 0) {
    return false
  }

  const current = canonPath(targetPath, platform)
  return protectedPaths.some((item) => current === canonPath(item, platform))
}
