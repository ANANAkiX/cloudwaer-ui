<script setup lang="ts">
import { computed } from 'vue'
import type { DashboardSummary } from '@/api/dashboard'

const props = defineProps<{
  summary: DashboardSummary | null
  loading: boolean
}>()

const total = computed(() => props.summary?.totalUsers ?? 0)

const trend = computed(() => props.summary?.userTrend ?? [])

/** 后端 Long 可能序列化为字符串，统一转数字再运算 */
const trendSum = computed(() => trend.value.reduce((s, d) => s + Number(d.count || 0), 0))

const maxCount = computed(() => Math.max(1, ...trend.value.map(d => Number(d.count || 0))))

const dayLabel = (date: string): string => {
  // 2026-12-17 → 17
  const parts = date.split('-')
  return parts.length === 3 ? parts[2] : date
}
</script>

<template>
  <div v-loading="loading" class="kpi-body">
    <div class="kpi-main">
      <div class="kpi-label">用户数</div>
      <div class="kpi-value-row">
        <span class="kpi-value">{{ total }}</span>
        <span class="kpi-unit">人</span>
      </div>
      <div class="kpi-sub">近 7 日新增 {{ trendSum }}</div>
    </div>
    <div class="kpi-bars" title="近 7 日新增用户">
      <template v-if="trend.length">
        <div
          v-for="(d, i) in trend"
          :key="d.date"
          class="kpi-bar"
          :class="{ 'is-today': i === trend.length - 1 }"
          :style="{ height: Math.max(4, (Number(d.count || 0) / maxCount) * 100) + '%' }"
        >
          <span v-if="d.count > 0" class="kpi-bar-tip">{{ d.count }}</span>
        </div>
      </template>
      <div class="kpi-bar-labels" v-if="trend.length">
        <span v-for="d in trend" :key="'l' + d.date">{{ dayLabel(d.date) }}</span>
      </div>
    </div>
  </div>
</template>
