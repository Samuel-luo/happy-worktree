<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useWorkspaceStore } from '../stores/workspace.ts'
import type { WorktreeView } from '../../../shared/types.ts'

type StepStatus = 'pending' | 'running' | 'success' | 'failed' | 'skipped' | 'waiting'

type DeleteStep = {
  id: string
  title: string
  status: StepStatus
  error: string
  details: string[]
  kind: 'worktree' | 'branch' | 'root' | 'forget'
  checkoutPath?: string
  branch?: string
}

const props = defineProps<{
  modelValue: boolean
  worktree: WorktreeView
  force: boolean
}>()

const emit = defineEmits<{
  'update:modelValue': [value: boolean]
  completed: []
}>()

const workspace = useWorkspaceStore()

const steps = ref<DeleteStep[]>([])
const running = ref(false)
const finished = ref(false)
const started = ref(false)
const leftoverChoice = ref<boolean | null>(null)

const failedStep = computed(() => steps.value.find((step) => step.status === 'failed') ?? null)
const waitingStep = computed(() => steps.value.find((step) => step.status === 'waiting') ?? null)

function errorMessage(error: unknown): string {
  if (error instanceof Error) {
    return error.message.replace(/^Error invoking remote method '[^']+': Error: /, '')
  }
  return '操作失败'
}

function statusText(status: StepStatus): string {
  if (status === 'running') return '进行中'
  if (status === 'success') return '完成'
  if (status === 'failed') return '失败'
  if (status === 'skipped') return '已跳过'
  if (status === 'waiting') return '待确认'
  return '等待'
}

function statusType(status: StepStatus): 'default' | 'info' | 'success' | 'error' | 'warning' {
  if (status === 'running') return 'info'
  if (status === 'success') return 'success'
  if (status === 'failed') return 'error'
  if (status === 'skipped' || status === 'waiting') return 'warning'
  return 'default'
}

function updateStep(index: number, patch: Partial<DeleteStep>): void {
  const current = steps.value[index]
  if (!current) {
    return
  }
  steps.value[index] = { ...current, ...patch }
}

function buildSteps(): DeleteStep[] {
  const next: DeleteStep[] = []
  for (const member of props.worktree.members) {
    next.push({
      id: `worktree:${member.checkoutPath}`,
      title: `删除 ${member.repoName} 的 worktree`,
      status: 'pending',
      error: '',
      details: [member.checkoutPath],
      kind: 'worktree',
      checkoutPath: member.checkoutPath,
      branch: member.branch
    })
    next.push({
      id: `branch:${member.checkoutPath}`,
      title: `删除 ${member.repoName} 的分支 ${member.branch}`,
      status: 'pending',
      error: '',
      details: [member.repoName],
      kind: 'branch',
      checkoutPath: member.checkoutPath,
      branch: member.branch
    })
  }
  if (!props.worktree.members.some((member) => member.checkoutPath === props.worktree.path)) {
    next.push({
      id: 'root',
      title: '处理 worktree 目录',
      status: 'pending',
      error: '',
      details: [props.worktree.path],
      kind: 'root'
    })
  }
  next.push({
    id: 'forget',
    title: '从列表移除记录',
    status: 'pending',
    error: '',
    details: [props.worktree.path],
    kind: 'forget'
  })
  return next
}

async function runStep(index: number): Promise<void> {
  const step = steps.value[index]
  if (!step) {
    return
  }

  updateStep(index, { status: 'running', error: '' })

  try {
    if (step.kind === 'worktree' && step.checkoutPath) {
      const result = await window.api.removeWorktreeMember(
        props.worktree.path,
        step.checkoutPath,
        props.force
      )
      const branchIndex = steps.value.findIndex(
        (item) => item.kind === 'branch' && item.checkoutPath === step.checkoutPath
      )
      const branchStep = steps.value[branchIndex]
      if (branchStep) {
        updateStep(branchIndex, {
          branch: result.branch,
          title: `删除 ${branchStep.details[0]} 的分支 ${result.branch}`
        })
      }
    } else if (step.kind === 'branch' && step.checkoutPath) {
      await window.api.removeWorktreeMemberBranch(
        props.worktree.path,
        step.checkoutPath,
        step.branch ?? ''
      )
    } else if (step.kind === 'root') {
      const leftovers = await window.api.listWorktreeLeftovers(props.worktree.path)
      if (leftovers.length > 0 && leftoverChoice.value === null) {
        updateStep(index, {
          status: 'waiting',
          details: [props.worktree.path, ...leftovers],
          error: ''
        })
        return
      }
      await window.api.cleanupWorktreeRoot(props.worktree.path, leftoverChoice.value === true)
    } else if (step.kind === 'forget') {
      await window.api.forgetWorktree(props.worktree.path)
    }
    updateStep(index, { status: 'success', error: '' })
  } catch (error) {
    updateStep(index, { status: 'failed', error: errorMessage(error) })
  }
}

async function runFrom(startIndex: number): Promise<void> {
  running.value = true
  finished.value = false
  for (let index = startIndex; index < steps.value.length; index += 1) {
    const step = steps.value[index]
    if (!step || step.status === 'success' || step.status === 'skipped') {
      continue
    }
    await runStep(index)
    const current = steps.value[index]
    if (!current || current.status === 'failed' || current.status === 'waiting') {
      running.value = false
      return
    }
  }
  running.value = false
  finished.value = true
  emit('completed')
}

async function retryFailed(): Promise<void> {
  const index = steps.value.findIndex((step) => step.status === 'failed')
  if (index < 0 || running.value) {
    return
  }
  await runFrom(index)
}

async function skipFailed(): Promise<void> {
  const index = steps.value.findIndex((step) => step.status === 'failed')
  if (index < 0 || running.value) {
    return
  }
  updateStep(index, { status: 'skipped' })
  await runFrom(index + 1)
}

async function resolveLeftover(removeRoot: boolean): Promise<void> {
  const index = steps.value.findIndex((step) => step.status === 'waiting')
  if (index < 0 || running.value) {
    return
  }
  leftoverChoice.value = removeRoot
  await runFrom(index)
}

function close(): void {
  emit('update:modelValue', false)
}

watch(
  () => props.modelValue,
  (show) => {
    if (!show || started.value) {
      return
    }
    started.value = true
    leftoverChoice.value = null
    finished.value = false
    steps.value = buildSteps()
    void runFrom(0)
  },
  { immediate: true }
)
</script>

<template>
  <n-modal
    :show="modelValue"
    preset="card"
    :title="`删除 ${worktree.name}`"
    style="width: 560px"
    :mask-closable="false"
    @update:show="(show: boolean) => !show && close()"
  >
    <div class="steps">
      <article v-for="step in steps" :key="step.id" class="step">
        <div class="step-head">
          <div class="step-title">{{ step.title }}</div>
          <n-tag size="small" :bordered="false" :type="statusType(step.status)">
            {{ statusText(step.status) }}
          </n-tag>
        </div>
        <div
          v-for="detail in step.details"
          :key="detail"
          class="step-detail"
          :class="{ danger: workspace.isDangerousPath(detail) }"
        >
          {{ detail }}
          <span v-if="workspace.isDangerousPath(detail)"> · 系统目录或危险路径</span>
        </div>
        <n-alert v-if="step.status === 'failed'" type="error" :show-icon="true" class="step-alert">
          {{ step.error }}
        </n-alert>
        <n-alert
          v-else-if="step.status === 'waiting'"
          type="warning"
          :show-icon="true"
          class="step-alert"
        >
          删除 Git worktree 后还会留下其他文件。是否强制删除这个 worktree 目录？
        </n-alert>
      </article>
    </div>

    <template #footer>
      <div class="footer">
        <n-button @click="close">关闭</n-button>
        <template v-if="failedStep">
          <n-button :disabled="running" @click="skipFailed">跳过</n-button>
          <n-button type="primary" :disabled="running" @click="retryFailed">重试</n-button>
        </template>
        <template v-else-if="waitingStep">
          <n-button :disabled="running" @click="resolveLeftover(false)">保留目录</n-button>
          <n-button type="error" :disabled="running" @click="resolveLeftover(true)">
            强制删除
          </n-button>
        </template>
      </div>
    </template>
  </n-modal>
</template>

<style scoped>
.steps {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.step {
  padding: 12px;
  border: 1px solid #2e3236;
  border-radius: 10px;
  background: #222528;
}

.step-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.step-title {
  min-width: 0;
  overflow-wrap: anywhere;
}

.step-detail {
  margin-top: 4px;
  color: #9a968e;
  font-size: 12px;
  overflow-wrap: anywhere;
}

.step-detail.danger {
  color: #e0a15a;
}

.step-alert {
  margin-top: 8px;
}

.footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}
</style>
