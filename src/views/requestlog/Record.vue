<script setup lang="ts">
import { ref, reactive, computed, onMounted } from 'vue'
import {
  pageRequestLog,
  listRequestLogServices,
  exportRequestLog,
  type RequestLogItem,
  type RequestLogPage
} from '@/api/requestLog'
import { checkButtonPermission } from '@/utils/permission'
import { Search, Refresh, Download } from '@element-plus/icons-vue'
import { ElMessage } from 'element-plus'

const canExport = computed(() => checkButtonPermission('requestlogRecord', 'requestlog:record:export'))

const loading = ref(false)
const exporting = ref(false)
const tableData = ref<RequestLogItem[]>([])
const total = ref(0)
const serviceOptions = ref<string[]>([])

const query = reactive({
  current: 1,
  size: 10,
  keyword: '',
  service: '',
  level: '',
  timeRange: [] as Date[]
})

const levelOptions = [
  { label: 'debug（GET 成功）', value: 'debug' },
  { label: 'info（写操作成功）', value: 'info' },
  { label: 'error（业务失败）', value: 'error' },
  { label: 'exception（异常）', value: 'exception' }
]

const buildParams = () => {
  const params: Record<string, unknown> = {}
  if (query.keyword) params.keyword = query.keyword
  if (query.service) params.service = query.service
  if (query.level) params.level = query.level
  if (query.timeRange && query.timeRange.length === 2) {
    params.startTime = new Date(query.timeRange[0]).getTime()
    params.endTime = new Date(query.timeRange[1]).getTime()
  }
  return params
}

const fetchPage = async () => {
  loading.value = true
  try {
    const res = await pageRequestLog({
      current: query.current,
      size: query.size,
      ...buildParams()
    })
    const pr = res as RequestLogPage
    tableData.value = pr.records || []
    total.value = Number(pr.total || 0)
  } finally {
    loading.value = false
  }
}

const fetchServices = async () => {
  try {
    serviceOptions.value = (await listRequestLogServices()) || []
  } catch {
    serviceOptions.value = []
  }
}

const onSearch = () => {
  query.current = 1
  fetchPage()
}

const onReset = () => {
  query.keyword = ''
  query.service = ''
  query.level = ''
  query.timeRange = []
  query.current = 1
  fetchPage()
}

const onPageChange = (current: number) => {
  query.current = current
  fetchPage()
}

const onSizeChange = (size: number) => {
  query.size = size
  query.current = 1
  fetchPage()
}

const onExport = async () => {
  exporting.value = true
  try {
    await exportRequestLog(buildParams())
    ElMessage.success('导出成功')
  } finally {
    exporting.value = false
  }
}

const formatTime = (value: string | number | undefined): string => {
  if (value === undefined || value === null || value === '') return ''
  const d = typeof value === 'number' ? new Date(value) : new Date(value)
  if (isNaN(d.getTime())) return String(value)
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`
}

const levelTagType = (level: string): 'info' | 'success' | 'warning' | 'danger' | 'primary' => {
  switch (level) {
    case 'debug':
      return 'info'
    case 'info':
      return 'success'
    case 'error':
      return 'warning'
    case 'exception':
      return 'danger'
    default:
      return 'primary'
  }
}

onMounted(() => {
  fetchPage()
  fetchServices()
})
</script>

<template>
  <div class="requestlog-page">
    <el-card>
      <template #header>
        <div class="card-header">
          <span>请求日志</span>
          <div class="card-actions">
            <el-input
              v-model="query.keyword"
              placeholder="IP / 路径 / 类 / 方法 / 错误"
              clearable
              style="width: 220px"
              @keyup.enter="onSearch"
              @clear="onSearch"
            />
            <el-select
              v-model="query.service"
              placeholder="服务"
              clearable
              filterable
              style="width: 160px"
              @change="onSearch"
            >
              <el-option v-for="s in serviceOptions" :key="s" :label="s" :value="s" />
            </el-select>
            <el-select
              v-model="query.level"
              placeholder="级别"
              clearable
              style="width: 170px"
              @change="onSearch"
            >
              <el-option v-for="l in levelOptions" :key="l.value" :label="l.label" :value="l.value" />
            </el-select>
            <el-date-picker
              v-model="query.timeRange"
              type="datetimerange"
              range-separator="至"
              start-placeholder="开始时间"
              end-placeholder="结束时间"
              style="width: 340px"
              @change="onSearch"
            />
            <el-button type="primary" :icon="Search" @click="onSearch">搜索</el-button>
            <el-button :icon="Refresh" @click="onReset">重置</el-button>
            <el-button
              v-if="canExport"
              type="success"
              :icon="Download"
              :loading="exporting"
              @click="onExport"
            >导出 Excel</el-button>
          </div>
        </div>
      </template>

      <el-table v-loading="loading" :data="tableData" border style="width: 100%">
        <el-table-column label="请求时间" width="160">
          <template #default="{ row }">{{ formatTime(row.createTime) }}</template>
        </el-table-column>
        <el-table-column prop="service" label="服务" min-width="130" show-overflow-tooltip />
        <el-table-column prop="ip" label="IP" width="130" show-overflow-tooltip />
        <el-table-column prop="httpMethod" label="方法" width="80" align="center" />
        <el-table-column prop="uri" label="请求路径" min-width="220" show-overflow-tooltip />
        <el-table-column prop="className" label="类名" min-width="180" show-overflow-tooltip />
        <el-table-column prop="methodName" label="方法" width="140" show-overflow-tooltip />
        <el-table-column label="级别" width="100" align="center">
          <template #default="{ row }">
            <el-tag :type="levelTagType(row.level)" size="small">{{ row.level || '-' }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column label="结果" width="70" align="center">
          <template #default="{ row }">
            <el-tag :type="row.success ? 'success' : 'danger'" size="small">
              {{ row.success ? '成功' : '失败' }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="error" label="错误信息" min-width="200" show-overflow-tooltip />
      </el-table>

      <div class="pagination-container">
        <el-pagination
          v-model:current-page="query.current"
          v-model:page-size="query.size"
          :total="total"
          :page-sizes="[10, 20, 50, 100]"
          layout="total, sizes, prev, pager, next, jumper"
          @current-change="onPageChange"
          @size-change="onSizeChange"
        />
      </div>
    </el-card>
  </div>
</template>

<style scoped>
.requestlog-page {
  padding: 0;
}

.card-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  flex-wrap: wrap;
  gap: 10px;
}

.card-actions {
  display: flex;
  gap: 10px;
  align-items: center;
  flex-wrap: wrap;
}

.pagination-container {
  margin-top: 20px;
  display: flex;
  justify-content: flex-end;
}
</style>
