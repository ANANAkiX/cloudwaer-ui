<template>
  <div class="sentinel-page">
    <el-card>
      <template #header>
        <div class="card-header">
          <span>实时监控</span>
          <div class="card-actions">
            <el-input v-model="searchKey" placeholder="过滤资源" clearable style="width: 160px" />
            <el-select v-model="timeRange" style="width: 110px" @change="loadAll">
              <el-option label="近 1 分钟" :value="1" />
              <el-option label="近 5 分钟" :value="5" />
              <el-option label="近 15 分钟" :value="15" />
            </el-select>
            <el-switch v-model="autoRefresh" active-text="自动刷新" @change="toggleAuto" />
            <el-button type="primary" :loading="loading" @click="loadAll">刷新</el-button>
          </div>
        </div>
      </template>

      <div class="chips">
        <button v-for="(app, i) in apps" :key="app" type="button" class="chip"
          :class="{ off: !enabled[app] }" :style="chipStyle(app, i)" @click="toggleApp(app)">
          <span class="dot" />
          {{ app }}
        </button>
      </div>

      <div v-show="visibleSeries.length || loading" ref="wrapRef" class="chart-wrap">
        <svg class="chart" :viewBox="`0 0 ${W} ${H}`" width="100%" :style="{ height: H + 'px' }">
          <!-- 网格与坐标轴 -->
          <line v-for="tick in yTicks" :key="'g' + tick.v" :x1="padL" :y1="tick.y" :x2="W - padR" :y2="tick.y"
            stroke="var(--border)" stroke-width="0.5" />
          <text v-for="tick in yTicks" :key="'yl' + tick.v" :x="padL - 8" :y="tick.y + 4" font-size="11"
            fill="var(--muted)" text-anchor="end">{{ tick.v }}</text>
          <text :x="padL" :y="padT - 2" font-size="11" fill="var(--muted)">QPS</text>
          <text v-for="tick in xTicks" :key="'xl' + tick.x" :x="tick.x" :y="H - 18" font-size="11"
            fill="var(--muted)" :text-anchor="tick.anchor">{{ tick.label }}</text>

          <!-- 折线 -->
          <g v-for="s in visibleSeries" :key="s.app + '|' + s.resource">
            <polyline :points="linePoints(s)" fill="none" :stroke="s.color" stroke-width="1.5"
              :stroke-dasharray="s.dash || undefined" stroke-linejoin="round" />
            <circle v-for="(p, pi) in s.points" :key="pi" :cx="xOf(p.t)" :cy="yOf(p.pass)" r="3"
              :fill="s.color" @mouseenter="showTip($event, s, p)" @mouseleave="tip = null" />
          </g>
        </svg>

        <div v-if="tip" class="chart-tip" :style="{ left: tip.left + 'px', top: tip.top + 'px' }">
          <div class="tip-title">{{ tip.s.resource }}</div>
          <div class="tip-row">{{ tip.s.app }}</div>
          <div class="tip-row">通过 QPS：{{ tip.p.pass }}　拒绝：{{ tip.p.block }}　RT：{{ tip.p.rt ?? '-' }}ms</div>
          <div class="tip-time">{{ formatTime(tip.p.t) }}</div>
        </div>
      </div>

      <el-empty v-if="!loading && !visibleSeries.length" empty-text="暂无数据" />
    </el-card>
  </div>
</template>

<script setup lang="ts">
import { ref, reactive, computed, onMounted, onUnmounted } from 'vue'
import { listApps, metricTop, type MetricVo } from '@/api/sentinel'

interface Pt {
  t: number
  pass: number
  block: number
  rt?: number
}

interface Series {
  app: string
  resource: string
  color: string
  dash: string
  points: Pt[]
}

const PALETTE = ['#185FA5', '#0F6E56', '#534AB7', '#993C1D', '#3B6D11', '#854F0B']
const DASH = ['', '4 3', '2 3', '6 3 2 3']

const H = 420
const padL = 48
const padR = 16
const padT = 20
const padB = 34
/** 画布宽度跟随容器实际像素（避免 viewBox 居中缩放导致两侧留白） */
const W = ref(1000)
const innerW = computed(() => W.value - padL - padR)
const innerH = H - padT - padB

const apps = ref<string[]>([])
const enabled = reactive<Record<string, boolean>>({})
const series = ref<Series[]>([])
const loading = ref(false)
const timeRange = ref(5)
const searchKey = ref('')
const autoRefresh = ref(false)
/** 数据窗口（加载时固定，坐标轴与数据对齐，避免实时 now 漂移） */
const winStart = ref<number | null>(null)
const winEnd = ref<number | null>(null)
let timer: number | undefined
let ro: ResizeObserver | undefined

const wrapRef = ref<HTMLElement | null>(null)
const tip = ref<{ left: number; top: number; s: Series; p: Pt } | null>(null)

const visibleSeries = computed(() =>
  series.value.filter(s => enabled[s.app] && (!searchKey.value || s.resource.includes(searchKey.value)))
)

const tStart = computed(() => winStart.value || Date.now() - timeRange.value * 60000)
const tEnd = computed(() => winEnd.value || Date.now())

const yMax = computed(() => {
  const max = Math.max(0, ...visibleSeries.value.flatMap(s => s.points.map(p => p.pass)))
  if (max <= 0) return 1
  const step = max <= 10 ? 2 : max <= 50 ? 10 : 25
  return Math.max(step, Math.ceil(max / step) * step)
})

const yTicks = computed(() => {
  const n = 4
  return Array.from({ length: n + 1 }, (_, i) => {
    const v = Math.round((yMax.value / n) * i)
    return { v, y: yOf(v) }
  })
})

const xTicks = computed(() => {
  const n = 4
  const span = tEnd.value - tStart.value
  return Array.from({ length: n }, (_, i) => {
    const t = tStart.value + (span / (n - 1)) * i
    const d = new Date(t)
    const label = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
    const anchor = i === 0 ? 'start' : i === n - 1 ? 'end' : 'middle'
    const x = i === 0 ? xOf(t) + 4 : i === n - 1 ? xOf(t) - 4 : xOf(t)
    return { x, label, anchor }
  })
})

function xOf(t: number) {
  const span = Math.max(1, tEnd.value - tStart.value)
  return padL + ((t - tStart.value) / span) * innerW.value
}

function yOf(v: number) {
  return padT + (1 - v / yMax.value) * innerH
}

function linePoints(s: Series) {
  return s.points.map(p => `${xOf(p.t).toFixed(1)},${yOf(p.pass).toFixed(1)}`).join(' ')
}

function chipStyle(app: string, i: number) {
  const c = PALETTE[i % PALETTE.length]
  return {
    borderColor: c,
    color: c,
    background: enabled[app] ? `color-mix(in srgb, ${c} 12%, transparent)` : 'transparent'
  }
}

function toggleApp(app: string) {
  enabled[app] = !enabled[app]
}

function showTip(e: MouseEvent, s: Series, p: Pt) {
  const rect = wrapRef.value?.getBoundingClientRect()
  if (!rect) return
  tip.value = {
    left: e.clientX - rect.left + 14,
    top: e.clientY - rect.top - 12,
    s,
    p
  }
}

function formatTime(t: number) {
  const d = new Date(t)
  const p = (n: number) => String(n).padStart(2, '0')
  return `${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`
}

async function loadAll() {
  loading.value = true
  try {
    if (!apps.value.length) {
      apps.value = (await listApps()) || []
      for (const a of apps.value) {
        if (enabled[a] === undefined) enabled[a] = true
      }
    }
    const end = Date.now()
    const start = end - timeRange.value * 60000
    winStart.value = start
    winEnd.value = end
    const results = await Promise.all(
      apps.value.map(a =>
        metricTop({ app: a, pageIndex: 1, pageSize: 5, desc: true, startTime: start, endTime: end }).catch(
          () => null
        )
      )
    )
    const out: Series[] = []
    apps.value.forEach((app, i) => {
      const metric = results[i]?.metric || {}
      const color = PALETTE[i % PALETTE.length]
      let idx = 0
      for (const [resource, pts] of Object.entries(metric)) {
        const list = [...((pts as unknown as MetricVo[]) || [])].sort((a, b) => a.timestamp - b.timestamp)
        if (!list.length) continue
        out.push({
          app,
          resource,
          color,
          dash: DASH[idx % DASH.length],
          points: list.map(p => ({
            t: p.timestamp,
            pass: p.passQps || 0,
            block: p.blockQps || 0,
            rt: p.rt
          }))
        })
        idx++
      }
    })
    series.value = out
  } finally {
    loading.value = false
  }
}

function toggleAuto() {
  if (timer) {
    window.clearInterval(timer)
    timer = undefined
  }
  if (autoRefresh.value) {
    timer = window.setInterval(loadAll, 5000)
  }
}

onMounted(() => {
  loadAll().then(() => {
    if (wrapRef.value && wrapRef.value.clientWidth > 0) {
      W.value = wrapRef.value.clientWidth
    }
  })
  if (wrapRef.value) {
    ro = new ResizeObserver(entries => {
      const w = Math.round(entries[0].contentRect.width)
      if (w > 0) W.value = w
    })
    ro.observe(wrapRef.value)
  }
})
onUnmounted(() => {
  if (timer) window.clearInterval(timer)
  ro?.disconnect()
})
</script>

<style scoped>
.sentinel-page {
  padding: 0;
}

.card-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.card-actions {
  display: flex;
  gap: 10px;
  align-items: center;
}

.chips {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 14px;
}

.chip {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 4px 12px;
  border: 1px solid var(--border);
  border-radius: 13px;
  font-size: 12px;
  cursor: pointer;
  transition: opacity 0.15s;
}

.chip.off {
  opacity: 0.55;
}

.chip .dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: currentColor;
}

.chart-wrap {
  position: relative;
  width: 100%;
}

.chart {
  display: block;
}

.chart-tip {
  position: absolute;
  z-index: 3;
  min-width: 200px;
  padding: 10px 12px;
  background: var(--card);
  border: 1px solid var(--border);
  border-radius: 8px;
  pointer-events: none;
}

.tip-title {
  font-size: 13px;
  font-weight: 500;
  color: var(--ink);
  margin-bottom: 4px;
  word-break: break-all;
}

.tip-row,
.tip-time {
  font-size: 12px;
  color: var(--muted);
  line-height: 1.7;
}
</style>
