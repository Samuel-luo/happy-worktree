<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import type { AddRepoError } from '../../../shared/types.ts'
import { errorMessage, message } from '../feedback.ts'
import { useWorkspaceStore } from '../stores/workspace.ts'

const props = defineProps<{
  modelValue: boolean
}>()

const emit = defineEmits<{
  'update:modelValue': [value: boolean]
  added: []
}>()

const { t } = useI18n()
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
  { label: t('common.ungrouped'), value: '' },
  ...workspace.groups.map((group) => ({ label: group.name, value: group.id }))
])
const canClone = computed(() =>
  Boolean(form.url.trim() && form.parentDir.trim() && form.name.trim())
)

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
        result.added.length === 1
          ? t('addRepo.addedOne')
          : t('addRepo.addedMany', { count: result.added.length })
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
    const directory = await window.api.pickDirectory(form.parentDir)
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
    message.success(t('addRepo.cloned'))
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
    :title="t('addRepo.title')"
    style="width: 560px"
    :mask-closable="false"
    @update:show="(show: boolean) => !show && close()"
  >
    <n-tabs v-model:value="tab" type="segment" size="small">
      <n-tab name="local">{{ t('addRepo.local') }}</n-tab>
      <n-tab name="clone">{{ t('addRepo.clone') }}</n-tab>
    </n-tabs>

    <div v-if="tab === 'local'" class="local">
      <div v-if="workspace.repos.length > 0" class="added">
        <div class="added-title">{{ t('addRepo.addedRepos') }}</div>
        <n-list class="added-list" bordered>
          <n-list-item v-for="repo in workspace.repos" :key="repo.path">
            <div class="added-name">{{ repo.name }}</div>
            <div class="added-path">{{ repo.path }}</div>
          </n-list-item>
        </n-list>
      </div>
      <n-button type="primary" :loading="submitting" @click="addLocal">{{
        t('addRepo.pickLocal')
      }}</n-button>
    </div>

    <n-form v-else label-placement="top">
      <n-form-item :label="t('addRepo.remoteUrl')">
        <n-input v-model:value="form.url" placeholder="https://github.com/org/repo.git" />
      </n-form-item>
      <n-form-item :label="t('addRepo.saveTo')">
        <div class="path-row">
          <n-input v-model:value="form.parentDir" />
          <n-button @click="pickDirectory">{{ t('common.select') }}</n-button>
        </div>
      </n-form-item>
      <n-form-item :label="t('addRepo.dirName')">
        <n-input :value="form.name" @update:value="onNameInput" />
      </n-form-item>
      <n-form-item :label="t('common.group')">
        <n-select v-model:value="form.groupId" :options="groupOptions" :to="true" />
      </n-form-item>
    </n-form>

    <template #footer>
      <div class="footer">
        <n-button @click="close">{{ t('common.cancel') }}</n-button>
        <n-button
          v-if="tab === 'clone'"
          type="primary"
          :loading="submitting"
          :disabled="!canClone"
          @click="clone"
        >
          {{ t('addRepo.clone') }}
        </n-button>
      </div>
    </template>
  </n-modal>

  <n-modal
    :show="showAddErrors"
    preset="card"
    :title="t('addRepo.failedTitle')"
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
        <n-button type="primary" @click="closeAddErrors">{{ t('addRepo.gotIt') }}</n-button>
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
