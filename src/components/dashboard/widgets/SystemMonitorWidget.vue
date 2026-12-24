<script setup lang="ts">
import { computed } from 'vue'
import type { DashboardSummary, SentinelDashboardSummary } from '@/api/dashboard'

const props = defineProps<{
  summary: DashboardSummary | null
  sentinel: SentinelDashboardSummary | null
  loading: boolean
}>()

const stats = computed(() => [
  { label: '网关路由', value: props.summary?.gatewayRoutes ?? 0 },
  { label: '在线服务', value: props.sentinel?.appCount ?? 0 },
  { label: '流控规则', value: props.sentinel?.flowRuleCount ?? 0 },
  { label: '未读消息', value: props.summary?.unreadMessages ?? 0 }
])

const points = computed(() => props.sentinel?.qpsPoints ?? [])

/** 折线图坐标（viewBox 0 0 320 96，内边距 8） */
const chart = computed(() => {
  const pts = points.value
  if (pts.length < 2) return null
  const xs = pts.map(p => p.timestamp)
  const minT = Math.min(...xs)
  const maxT = Math.max(...xs)
  const spanT = maxT - minT || 1
  const maxQ = Math.max(1, ...pts.map(p => p.qps))
  const maxR = Math.max(1, ...pts.map(p => p.rt))
  const pad = 8
  const w = 320 - pad * 2
  const h = 96 - pad * 2
  const mapX = (t: number) => pad + ((t - minT) / spanT) * w
  const mapYQ = (q: number) => pad + h - (q / maxQ) * h
  const mapYR = (r: number) => pad + h - (r / maxR) * h
  const qpsLine = pts.map(p => `${mapX(p.timestamp).toFixed(1)},${mapYQ(p.qps).toFixed(1)}`).join(' ')
  const rtLine = pts.map(p => `${mapX(p.timestamp).toFixed(1)},${mapYR(p.rt).toFixed(1)}`).join(' ')
  return { qpsLine, rtLine, maxQ: Math.round(maxQ), maxR: Math.round(maxR) }
})
</script>

<template>
  <div v-loading="loading">
    <div class="monitor-stats">
      <div v-for="s in stats" :key="s.label" class="monitor-stat">
        <div class="monitor-stat-label">{{ s.label }}</div>
        <div class="monitor-stat-value">{{ s.value }}</div>
      </div>
    </div>

    <div class="monitor-chart-head">
      <span>Sentinel QPS / RT（近 5 分钟）</span>
      <span v-if="chart" class="monitor-legend">
        <span><i class="lg-qps" />QPS ≤ {{ chart.maxQ }}</span>
        <span><i class="lg-rt" />RT ≤ {{ chart.maxR }}ms</span>
      </span>
    </div>

    <svg v-if="chart" class="monitor-chart" viewBox="0 0 320 96" preserveAspectRatio="none">
      <polyline
        :points="chart.qpsLine"
        fill="none"
        stroke="var(--el-color-primary)"
        stroke-width="2"
        vector-effect="non-scaling-stroke"
      />
      <polyline
        :points="chart.rtLine"
        fill="none"
        stroke="var(--el-color-success)"
        stroke-width="1.5"
        stroke-dasharray="4 3"
        vector-effect="non-scaling-stroke"
      />
    </svg>
    <div v-else class="monitor-empty">暂无 Sentinel 指标（等待流量上报）</div>
  </div>
</template>
