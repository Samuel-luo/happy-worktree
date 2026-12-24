<script setup lang="ts">
import { ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import DangerousPath from './DangerousPath.vue'
import { useWorkspaceStore } from '../stores/workspace.ts'
import { errorMessage } from '../feedback.ts'
import type { WorktreeView } from '../../../shared/types.ts'

type StepStatus = 'pending' | 'running' | 'success' | 'failed' | 'skipped' | 'waiting'

type DeleteStep = {
  id: string
  title: string
  status: StepStatus
  error: string
  details: string[]
  leftovers: string[]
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

const { t } = useI18n()
const workspace = useWorkspaceStore()

const steps = ref<DeleteStep[]>([])
const running = ref(false)
const finished = ref(false)
const started = ref(false)
const leftoverChoice = ref<boolean | null>(null)

function statusText(status: StepStatus): string {
  if (status === 'running') return t('delete.running')
  if (status === 'success') return t('delete.success')
  if (status === 'failed') return t('delete.failed')
  if (status === 'skipped') return t('delete.skipped')
  if (status === 'waiting') return t('delete.waiting')
  return t('delete.pending')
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
      title: t('delete.removeMemberWorktree', { name: member.repoName }),
      status: 'pending',
      error: '',
      details: [member.checkoutPath],
      leftovers: [],
      kind: 'worktree',
      checkoutPath: member.checkoutPath,
      branch: member.branch
    })
    next.push({
      id: `branch:${member.checkoutPath}`,
      title: t('delete.removeMemberBranch', { name: member.repoName, branch: member.branch }),
      status: 'pending',
      error: '',
      details: [member.repoName],
      leftovers: [],
      kind: 'branch',
      checkoutPath: member.checkoutPath,
      branch: member.branch
    })
  }
  if (!props.worktree.members.some((member) => member.checkoutPath === props.worktree.path)) {
    next.push({
      id: 'root',
      title: t('delete.handleRoot'),
      status: 'pending',
      error: '',
      details: [props.worktree.path],
      leftovers: [],
      kind: 'root'
    })
  }
  next.push({
    id: 'forget',
    title: t('delete.forget'),
    status: 'pending',
    error: '',
    details: [props.worktree.path],
    leftovers: [],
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
          title: t('delete.removeMemberBranch', {
            name: branchStep.details[0],
            branch: result.branch
          })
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
          leftovers,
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
    :title="t('delete.title', { name: worktree.name })"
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
          <DangerousPath :text="detail" :dangerous="workspace.isDangerousPath(detail)" />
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
          <div>{{ t('delete.leftover') }}</div>
          <div
            v-for="leftover in step.leftovers"
            :key="leftover"
            class="step-leftover"
            :class="{ danger: workspace.isDangerousPath(leftover) }"
          >
            <DangerousPath :text="leftover" :dangerous="workspace.isDangerousPath(leftover)" />
          </div>
        </n-alert>
        <div v-if="step.status === 'failed'" class="step-actions">
          <n-button :disabled="running" @click="skipFailed">{{ t('common.skip') }}</n-button>
          <n-button type="primary" :disabled="running" @click="retryFailed">{{
            t('common.retry')
          }}</n-button>
        </div>
        <div v-else-if="step.status === 'waiting'" class="step-actions">
          <n-button :disabled="running" @click="resolveLeftover(false)">{{
            t('delete.keepDir')
          }}</n-button>
          <n-button type="error" :disabled="running" @click="resolveLeftover(true)">
            {{ t('common.forceDelete') }}
          </n-button>
        </div>
      </article>
    </div>

    <template #footer>
      <div class="footer">
        <n-button @click="close">{{ t('common.close') }}</n-button>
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
  color: #e5484d;
}

.step-alert {
  margin-top: 8px;
}

.step-leftover {
  margin-top: 4px;
  color: #9a968e;
  font-size: 12px;
  overflow-wrap: anywhere;
}

.step-leftover.danger {
  color: #e5484d;
}

.step-actions {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  margin-top: 10px;
}

.footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}
</style>
