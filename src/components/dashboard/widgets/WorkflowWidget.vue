<script setup lang="ts">
import { computed } from 'vue'
import {
  Check,
  Document,
  Tickets,
  User,
  VideoPlay,
  Warning
} from '@element-plus/icons-vue'
import type { WorkflowDashboardSummary } from '@/api/dashboard'

const props = defineProps<{
  workflow: WorkflowDashboardSummary | null
  loading: boolean
}>()

const tiles = computed(() => {
  const w = props.workflow
  return [
    { label: '待办', value: w?.todoCount ?? 0, icon: Tickets, color: 'c-blue' },
    { label: '我的申请', value: w?.myApplyCount ?? 0, icon: Document, color: 'c-green' },
    { label: '我发起的', value: w?.initiatedCount ?? 0, icon: User, color: 'c-orange' },
    { label: '运行中', value: w?.runningCount ?? 0, icon: VideoPlay, color: 'c-purple' },
    { label: '今日完成', value: w?.todayDoneCount ?? 0, icon: Check, color: 'c-teal' },
    { label: '超时', value: w?.timeoutCount ?? 0, icon: Warning, color: 'c-red' }
  ]
})
</script>

<template>
  <div v-loading="loading" class="wf-tiles">
    <div v-for="t in tiles" :key="t.label" class="wf-tile">
      <div class="wf-tile-icon" :class="t.color">
        <el-icon><component :is="t.icon" /></el-icon>
      </div>
      <div class="wf-tile-text">
        <div class="wf-tile-value">{{ t.value }}</div>
        <div class="wf-tile-label">{{ t.label }}</div>
      </div>
    </div>
  </div>
</template>
