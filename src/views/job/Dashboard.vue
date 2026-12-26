<template>
  <div class="job-dashboard-page">
    <el-card>
      <template #header>
        <div class="dash-header">
          <span>调度概览</span>
          <div class="dash-actions">
            <el-checkbox v-model="includeOnce" @change="loadAll">含内部一次性任务</el-checkbox>
            <el-button type="primary" :loading="loading" @click="loadAll">刷新</el-button>
          </div>
        </div>
      </template>

      <div v-loading="loading">
        <div class="stat-grid">
          <div class="stat-card">
            <span class="stat-name">任务总数</span>
            <span class="stat-value">{{ overview.job.total ?? 0 }}</span>
            <span class="stat-sub">运行 {{ overview.job.running ?? 0 }} / 停止 {{ overview.job.stopped ?? 0 }}</span>
          </div>
          <div class="stat-card is-muted">
            <span class="stat-name">内部一次性任务</span>
            <span class="stat-value">{{ overview.job.onceCount ?? 0 }}</span>
            <span class="stat-sub">业务侧登记，到点执行后自停</span>
          </div>
          <div class="stat-card">
            <span class="stat-name">今日触发</span>
            <span class="stat-value">{{ overview.today.triggerCount ?? 0 }}</span>
            <span class="stat-sub">进行中 {{ overview.today.runningCount ?? 0 }}</span>
          </div>
          <div class="stat-card is-success">
            <span class="stat-name">今日成功</span>
            <span class="stat-value">{{ overview.today.successCount ?? 0 }}</span>
            <span class="stat-sub">按执行回执统计</span>
          </div>
          <div class="stat-card is-danger">
            <span class="stat-name">今日失败</span>
            <span class="stat-value">{{ overview.today.failCount ?? 0 }}</span>
            <span class="stat-sub">失败告警暂未接入</span>
          </div>
          <div class="stat-card">
            <span class="stat-name">在线执行器</span>
            <span class="stat-value">{{ overview.executor.onlineCount ?? 0 }}</span>
            <span class="stat-sub">分组 {{ overview.executor.groupCount ?? 0 }} 个</span>
          </div>
        </div>

        <el-card class="trend-card" shadow="never">
          <template #header>
            <div class="dash-header">
              <span>近 7 天执行趋势</span>
              <div class="trend-legend">
                <span><i class="legend-dot" />成功</span>
                <span><i class="legend-dot is-fail" />失败</span>
                <span><i class="legend-dot is-running" />进行中</span>
              </div>
            </div>
          </template>
          <div v-if="hasTrend" class="trend">
            <div v-for="(day, idx) in trend.days" :key="day" class="trend-col">
              <div class="trend-bar-group">
                <div class="trend-bar" :style="{ height: barHeight(trend.suc[idx]) }" :title="`成功 ${trend.suc[idx]}`" />
                <div
                  class="trend-bar is-fail"
                  :style="{ height: barHeight(trend.fail[idx]) }"
                  :title="`失败 ${trend.fail[idx]}`"
                />
                <div
                  class="trend-bar is-running"
                  :style="{ height: barHeight(trend.running[idx]) }"
                  :title="`进行中 ${trend.running[idx]}`"
                />
              </div>
              <span class="trend-label">{{ day.slice(5) }}</span>
            </div>
          </div>
          <el-empty v-else description="近 7 天暂无执行数据" :image-size="60" />
        </el-card>

        <el-table v-loading="loading" :data="overview.jobs" border style="width: 100%">
          <el-table-column label="任务描述" min-width="170" show-overflow-tooltip>
            <template #default="{ row }">
              {{ row.jobDesc }}
              <el-tag v-if="row.glueRemark === 'once-job'" size="small" type="info" class="once-tag">一次性</el-tag>
            </template>
          </el-table-column>
          <el-table-column label="执行器" min-width="110" show-overflow-tooltip>
            <template #default="{ row }">{{ row.groupTitle || groupTitle(row.jobGroup) }}</template>
          </el-table-column>
          <el-table-column prop="executorHandler" label="JobHandler" min-width="130" show-overflow-tooltip />
          <el-table-column label="状态" width="90">
            <template #default="{ row }">
              <el-tag :type="row.triggerStatus === 1 ? 'success' : 'info'" size="small">
                {{ row.triggerStatus === 1 ? '运行中' : '已停止' }}
              </el-tag>
            </template>
          </el-table-column>
          <el-table-column label="最近执行" min-width="180" show-overflow-tooltip>
            <template #default="{ row }">
              <span>{{ formatTime(row.lastTriggerTime) }}</span>
              <el-tag v-if="row.lastHandleCode === 200" type="success" size="small" class="once-tag">成功</el-tag>
              <el-tag v-else-if="row.lastHandleCode === 500" type="danger" size="small" class="once-tag">失败</el-tag>
              <el-tag v-else-if="row.lastHandleCode === 0" type="warning" size="small" class="once-tag">执行中</el-tag>
              <span v-if="row.lastDuration >= 0" class="stat-sub"> · {{ formatDuration(row.lastDuration) }}</span>
            </template>
          </el-table-column>
          <el-table-column label="下次触发" width="150">
            <template #default="{ row }">
              {{ row.triggerStatus === 1 ? formatTime(row.triggerNextTime) : '—' }}
            </template>
          </el-table-column>
          <el-table-column label="操作" width="120" fixed="right">
            <template #default="{ row }">
              <el-button link type="primary" @click="goInfo(row)">任务</el-button>
              <el-button link type="primary" @click="goLog(row)">日志</el-button>
            </template>
          </el-table-column>
        </el-table>
      </div>
    </el-card>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { jobDashboardApi, jobGroupApi } from '@/api/job'
import type { JobOverviewRow } from '@/api/job'
import '@/styles/job-dashboard.css'

const router = useRouter()
const loading = ref(false)
const includeOnce = ref(false)

const overview = reactive<{
  job: { total: number; running: number; stopped: number; onceCount: number }
  today: { triggerCount: number; successCount: number; failCount: number; runningCount: number }
  executor: { groupCount: number; onlineCount: number }
  jobs: JobOverviewRow[]
}>({
  job: { total: 0, running: 0, stopped: 0, onceCount: 0 },
  today: { triggerCount: 0, successCount: 0, failCount: 0, runningCount: 0 },
  executor: { groupCount: 0, onlineCount: 0 },
  jobs: []
})

const trend = reactive<{ days: string[]; suc: number[]; fail: number[]; running: number[] }>({
  days: [],
  suc: [],
  fail: [],
  running: []
})

const groups = ref<Array<{ id?: number; title: string }>>([])

const maxTrend = computed(() => {
  const all = [...trend.suc, ...trend.fail, ...trend.running]
  return all.length ? Math.max(...all, 1) : 1
})

const hasTrend = computed(() => [...trend.suc, ...trend.fail, ...trend.running].some(v => (v ?? 0) > 0))

const barHeight = (v?: number) => `${Math.round((((v ?? 0) as number) / maxTrend.value) * 100)}%`

const groupTitle = (id: number) => groups.value.find(g => g.id === id)?.title || `#${id}`

const pad = (n: number) => String(n).padStart(2, '0')

const formatTime = (v?: number | string) => {
  if (v === undefined || v === null || v === '') return '—'
  const d = typeof v === 'number' ? new Date(v) : new Date(String(v).replace(' ', 'T'))
  if (Number.isNaN(d.getTime())) return String(v)
  if (typeof v === 'number' && v <= 0) return '—'
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`
}

const formatDuration = (sec?: number) => {
  if (sec === undefined || sec === null || sec < 0) return '—'
  if (sec < 60) return `${sec}s`
  const m = Math.floor(sec / 60)
  return `${m}m${pad(sec % 60)}s`
}

const loadOverview = async () => {
  const res = await jobDashboardApi.overview(includeOnce.value)
  Object.assign(overview.job, res.job || {})
  Object.assign(overview.today, res.today || {})
  Object.assign(overview.executor, res.executor || {})
  overview.jobs = res.jobs || []
  const t = res.trend
  if (t) {
    trend.days = t.days || []
    trend.suc = t.suc || []
    trend.fail = t.fail || []
    trend.running = t.running || []
  }
}

const loadGroups = async () => {
  const res = await jobGroupApi.list()
  groups.value = (res.data || []) as Array<{ id?: number; title: string }>
}

const loadAll = async () => {
  loading.value = true
  try {
    await loadOverview()
  } catch (e: any) {
    ElMessage.error(e?.message || '加载概览失败')
  } finally {
    loading.value = false
  }
}

const goInfo = (row: JobOverviewRow) => {
  router.push({ path: '/job/info', query: { jobId: String(row.id) } })
}

const goLog = (row: JobOverviewRow) => {
  router.push({ path: '/job/log', query: { jobId: String(row.id) } })
}

onMounted(async () => {
  await loadGroups().catch(() => {})
  await loadAll()
})
</script>
