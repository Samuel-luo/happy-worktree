<script setup lang="ts">
import { AlertCircle } from '@vicons/ionicons5'
import { NIcon, NTooltip } from 'naive-ui'
import { t } from '../i18n.ts'

defineProps<{
  text: string
  dangerous?: boolean
}>()
</script>

<template>
  <span class="dangerous-path" :class="{ danger: dangerous }">
    <span>{{ text }}</span>
    <n-tooltip v-if="dangerous" trigger="hover">
      <template #trigger>
        <n-icon class="icon" :component="AlertCircle" :size="14" />
      </template>
      {{ t('dangerousPathHint') }}
    </n-tooltip>
  </span>
</template>

<style scoped>
.dangerous-path {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  max-width: 100%;
  overflow-wrap: anywhere;
}

.dangerous-path.danger {
  color: #e5484d;
}

.icon {
  display: inline-flex;
  flex: none;
  align-items: center;
  color: #e5484d;
  cursor: default;
}
</style>
