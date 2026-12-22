<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import type { AddRepoError } from '../../../shared/types.ts'
import { message } from '../feedback.ts'
import { useWorkspaceStore } from '../stores/workspace.ts'

const props = defineProps<{
  modelValue: boolean
}>()

const emit = defineEmits<{
  'update:modelValue': [value: boolean]
  added: []
}>()

const workspace = useWorkspaceStore()
const tab = ref<'local' | 'clone'>('local')
const submitting = ref(false)
const nameTouched = ref(false)
const addErrors = ref<AddRepoError[]>([])
const showAddErrors = ref(false)
const form = reactive({
  url: '',
  parentDir: '',
  name: '',
  groupId: ''
})

const groupOptions = computed(() => [
  { label: '未分组', value: '' },
  ...workspace.groups.map((group) => ({ label: group.name, value: group.id }))
])
const canClone = computed(() =>
  Boolean(form.url.trim() && form.parentDir.trim() && form.name.trim())
)

function errorMessage(error: unknown): string {
  if (error instanceof Error) {
    return error.message.replace(/^Error invoking remote method '[^']+': Error: /, '')
  }
  return '操作失败'
}

function close(): void {
  emit('update:modelValue', false)
}

function closeAddErrors(): void {
  showAddErrors.value = false
}

function nameFromUrl(url: string): string {
  const cleaned = url
    .trim()
    .replace(/[\\/]+$/, '')
    .replace(/\.git$/i, '')
  return cleaned.split(/[/:]/).pop() ?? ''
}

async function addLocal(): Promise<void> {
  submitting.value = true
  try {
    const result = await workspace.addRepo()
    if (result.errors.length > 0) {
      addErrors.value = result.errors
      showAddErrors.value = true
      return
    }
    if (result.added.length > 0) {
      message.success(
        result.added.length === 1 ? '仓库已添加' : `已添加 ${result.added.length} 个仓库`
      )
      emit('added')
    }
  } catch (error) {
    message.error(errorMessage(error))
  } finally {
    submitting.value = false
  }
}

function onNameInput(value: string): void {
  form.name = value
  nameTouched.value = value !== nameFromUrl(form.url)
}

async function pickDirectory(): Promise<void> {
  try {
    const directory = await window.api.pickDirectory()
    if (directory) {
      form.parentDir = directory
    }
  } catch (error) {
    message.error(errorMessage(error))
  }
}

async function clone(): Promise<void> {
  if (!canClone.value) {
    return
  }
  submitting.value = true
  try {
    await workspace.cloneRepo({
      url: form.url,
      parentDir: form.parentDir,
      name: form.name,
      groupId: form.groupId || undefined
    })
    message.success('仓库已克隆')
    emit('added')
  } catch (error) {
    message.error(errorMessage(error))
  } finally {
    submitting.value = false
  }
}

watch(
  () => props.modelValue,
  (open) => {
    if (!open) {
      return
    }
    tab.value = 'local'
    nameTouched.value = false
    addErrors.value = []
    showAddErrors.value = false
    form.url = ''
    form.parentDir = ''
    form.name = ''
    form.groupId = ''
  }
)

watch(
  () => form.url,
  (url) => {
    if (!nameTouched.value) {
      form.name = nameFromUrl(url)
    }
  }
)
</script>

<template>
  <n-modal
    :show="modelValue"
    preset="card"
    title="添加仓库"
    style="width: 560px"
    :mask-closable="false"
    @update:show="(show: boolean) => !show && close()"
  >
    <n-tabs v-model:value="tab" type="segment" size="small">
      <n-tab name="local">本地</n-tab>
      <n-tab name="clone">克隆</n-tab>
    </n-tabs>

    <div v-if="tab === 'local'" class="local">
      <div v-if="workspace.repos.length > 0" class="added">
        <div class="added-title">已添加的仓库</div>
        <n-list class="added-list" bordered>
          <n-list-item v-for="repo in workspace.repos" :key="repo.path">
            <div class="added-name">{{ repo.name }}</div>
            <div class="added-path">{{ repo.path }}</div>
          </n-list-item>
        </n-list>
      </div>
      <n-button type="primary" :loading="submitting" @click="addLocal">选择本地仓库</n-button>
    </div>

    <n-form v-else label-placement="top">
      <n-form-item label="远程地址">
        <n-input v-model:value="form.url" placeholder="https://github.com/org/repo.git" />
      </n-form-item>
      <n-form-item label="保存到">
        <div class="path-row">
          <n-input v-model:value="form.parentDir" />
          <n-button @click="pickDirectory">选择</n-button>
        </div>
      </n-form-item>
      <n-form-item label="目录名">
        <n-input :value="form.name" @update:value="onNameInput" />
      </n-form-item>
      <n-form-item label="分组">
        <n-select v-model:value="form.groupId" :options="groupOptions" :to="true" />
      </n-form-item>
    </n-form>

    <template #footer>
      <div class="footer">
        <n-button @click="close">取消</n-button>
        <n-button
          v-if="tab === 'clone'"
          type="primary"
          :loading="submitting"
          :disabled="!canClone"
          @click="clone"
        >
          克隆
        </n-button>
      </div>
    </template>
  </n-modal>

  <n-modal
    :show="showAddErrors"
    preset="card"
    title="未能添加的仓库"
    style="width: 480px"
    :mask-closable="false"
    @update:show="(show: boolean) => !show && closeAddErrors()"
  >
    <n-list class="added-list" bordered>
      <n-list-item v-for="item in addErrors" :key="`${item.name}-${item.reason}`">
        <div class="added-name">{{ item.name }}</div>
        <div class="added-path">{{ item.reason }}</div>
      </n-list-item>
    </n-list>
    <template #footer>
      <div class="footer">
        <n-button type="primary" @click="closeAddErrors">知道了</n-button>
      </div>
    </template>
  </n-modal>
</template>

<style scoped>
.n-tabs {
  margin-bottom: 16px;
}

.added {
  margin-bottom: 16px;
}

.added-title {
  margin-bottom: 8px;
  color: #9a968e;
  font-size: 13px;
}

.added-list {
  max-height: 220px;
  overflow: auto;
}

.added-name {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.added-path {
  overflow: hidden;
  color: #9a968e;
  font-size: 12px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.local {
  padding: 8px 0 4px;
}

.path-row,
.footer {
  display: flex;
  gap: 8px;
  width: 100%;
}

.footer {
  justify-content: flex-end;
}
</style>
