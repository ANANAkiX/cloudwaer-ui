<script setup lang="ts">
import { computed } from 'vue'
import type { DashboardSummary } from '@/api/dashboard'

const props = defineProps<{
  summary: DashboardSummary | null
  loading: boolean
}>()

const online = computed(() => props.summary?.onlineUsers ?? 0)
</script>

<template>
  <div v-loading="loading" class="kpi-body">
    <div class="kpi-main">
      <div class="kpi-label">在线数</div>
      <div class="kpi-value-row">
        <span class="kpi-value">{{ online }}</span>
        <span class="kpi-live">实时</span>
      </div>
      <div class="kpi-sub">有效 Token 会话</div>
    </div>
  </div>
</template>
