export type UpdatePhase =
  | 'idle'
  | 'checking'
  | 'available'
  | 'downloading'
  | 'extracting'
  | 'downloaded'
  | 'installing'
  | 'not-available'
  | 'error'
  | 'unsupported'

export type UpdateState = {
  phase: UpdatePhase
  currentVersion: string
  version: string
  percent: number
  message: string
  manual: boolean
  background: boolean
}
