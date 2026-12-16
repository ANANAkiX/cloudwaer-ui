<template>
  <div class="sentinel-page">
    <el-card>
      <template #header>
        <div class="card-header">
          <span>实时监控</span>
          <div class="card-actions">
            <el-select v-model="currentApp" placeholder="选择应用" style="width: 220px" @change="loadData">
              <el-option v-for="a in apps" :key="a" :label="a" :value="a" />
            </el-select>
            <el-input v-model="searchKey" placeholder="过滤资源" clearable style="width: 180px"
              @keyup.enter="loadData" @clear="loadData" />
            <el-switch v-model="autoRefresh" active-text="自动刷新" @change="toggleAuto" />
            <el-button type="primary" @click="loadData">刷新</el-button>
          </div>
        </div>
      </template>

      <el-table v-loading="loading" :data="rows" border style="width: 100%"
        empty-text="暂无数据">
        <el-table-column prop="resource" label="资源名" min-width="220" show-overflow-tooltip />
        <el-table-column label="最新通过 QPS" width="120" align="center">
          <template #default="{ row }">
            <span class="metric-num pass">{{ row.latest.passQps ?? 0 }}</span>
          </template>
        </el-table-column>
        <el-table-column label="最新拒绝 QPS" width="120" align="center">
          <template #default="{ row }">
            <span class="metric-num" :class="{ block: (row.latest.blockQps ?? 0) > 0 }">
              {{ row.latest.blockQps ?? 0 }}
            </span>
          </template>
        </el-table-column>
        <el-table-column label="最新 RT(ms)" width="110" align="center">
          <template #default="{ row }">{{ row.latest.rt ?? '-' }}</template>
        </el-table-column>
        <el-table-column label="趋势（通过/拒绝，近 5 分钟）" min-width="260">
          <template #default="{ row }">
            <div class="spark">
              <span v-for="(p, i) in row.points" :key="i" class="spark-cell"
                :class="{ hit: (p.blockQps ?? 0) > 0 }" :title="`通过 ${p.passQps ?? 0} / 拒绝 ${p.blockQps ?? 0}`" />
            </div>
          </template>
        </el-table-column>
      </el-table>
      <div class="pagination-container">
        <el-pagination v-model:current-page="pageIndex" :page-size="pageSize" :total="totalCount"
          layout="total, prev, pager, next, jumper" @current-change="loadData" />
      </div>
    </el-card>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted, onUnmounted } from 'vue'
import { listApps, metricTop, type MetricVo } from '@/api/sentinel'

interface MetricRow {
  resource: string
  latest: MetricVo
  points: MetricVo[]
}

const apps = ref<string[]>([])
const currentApp = ref('')
const searchKey = ref('')
const rows = ref<MetricRow[]>([])
const loading = ref(false)
const pageIndex = ref(1)
const pageSize = 6
const totalCount = ref(0)
const autoRefresh = ref(false)
let timer: number | undefined

const loadApps = async () => {
  apps.value = (await listApps()) || []
  if (!currentApp.value && apps.value.length) {
    currentApp.value = apps.value[0]
    await loadData()
  }
}

const loadData = async () => {
  if (!currentApp.value) return
  loading.value = true
  try {
    const data = await metricTop({
      app: currentApp.value,
      pageIndex: pageIndex.value,
      pageSize,
      desc: true,
      searchKey: searchKey.value || undefined
    })
    totalCount.value = data?.totalCount ?? 0
    const metric = data?.metric || {}
    rows.value = Object.entries(metric).map(([resource, points]) => {
      const list = (points ? [...(points as unknown as MetricVo[])] : []) as MetricVo[]
      const latest = list.length ? list[list.length - 1] : ({} as MetricVo)
      return { resource, latest, points: list.slice(-24) }
    })
  } finally {
    loading.value = false
  }
}

const toggleAuto = () => {
  if (autoRefresh.value) {
    timer = window.setInterval(loadData, 5000)
  } else if (timer) {
    window.clearInterval(timer)
    timer = undefined
  }
}

onMounted(loadApps)
onUnmounted(() => {
  if (timer) window.clearInterval(timer)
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

.pagination-container {
  margin-top: 20px;
  display: flex;
  justify-content: flex-end;
}

.metric-num {
  font-variant-numeric: tabular-nums;
  color: var(--ink);
}

.metric-num.pass {
  color: var(--accent);
}

.metric-num.block {
  color: var(--el-color-warning);
}

.spark {
  display: flex;
  gap: 3px;
  align-items: flex-end;
  height: 22px;
}

.spark-cell {
  flex: 1;
  height: 8px;
  border-radius: 2px;
  background: var(--accent-soft);
}

.spark-cell.hit {
  background: var(--el-color-warning);
}
</style>
