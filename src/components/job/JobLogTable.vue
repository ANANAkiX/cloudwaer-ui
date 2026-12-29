<template>
  <div class="job-log-table">
    <el-table v-loading="loading" :data="rows" border style="width: 100%">
      <el-table-column prop="id" label="日志ID" width="100" />
      <el-table-column prop="jobId" label="任务ID" width="90" />
      <el-table-column label="执行器地址" min-width="190">
        <template #default="{ row }">{{ row.executorAddress || '-' }}</template>
      </el-table-column>
      <el-table-column prop="executorHandler" label="JobHandler" min-width="180" />
      <el-table-column label="调度时间" width="170">
        <template #default="{ row }">{{ formatTime(row.triggerTime) }}</template>
      </el-table-column>
      <el-table-column label="调度结果" width="110">
        <template #default="{ row }">
          <el-tag :type="row.triggerCode === 200 ? 'success' : 'danger'" size="small">
            {{ row.triggerCode === 200 ? '成功' : '失败' }}
          </el-tag>
        </template>
      </el-table-column>
      <el-table-column label="执行结果" width="110">
        <template #default="{ row }">
          <el-tag v-if="row.handleCode === 200" type="success" size="small">成功</el-tag>
          <el-tag v-else-if="row.handleCode === 0" type="info" size="small">未执行</el-tag>
          <el-tag v-else type="danger" size="small">失败</el-tag>
        </template>
      </el-table-column>
      <el-table-column label="操作" width="150" fixed="right">
        <template #default="{ row }">
          <el-button v-if="canDetail" link type="primary" @click="openDetail(row)">执行日志</el-button>
          <el-button v-if="canOperate && row.handleCode === 0" link type="danger" @click="handleKill(row)">
            终止
          </el-button>
        </template>
      </el-table-column>
    </el-table>

    <div v-if="showPagination" class="log-pagination">
      <el-pagination
        v-model:current-page="query.current"
        v-model:page-size="query.size"
        :total="total"
        :page-sizes="[10, 20, 50]"
        layout="total, sizes, prev, pager, next, jumper"
        @current-change="loadData"
        @size-change="loadData"
      />
    </div>

    <el-dialog v-model="detailVisible" :title="`执行日志 · ${detailTitle}`" width="980px" top="6vh">
      <JobLogViewer :content="logContent" :loading="logLoading" :empty-text="emptyText" />
      <template #footer>
        <el-button @click="detailVisible = false">关闭</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { onMounted, reactive, ref, watch } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { jobLogApi, type JobLogItem } from '@/api/job'
import { checkButtonPermission } from '@/utils/permission'
import JobLogViewer from './JobLogViewer.vue'

const props = withDefaults(
  defineProps<{
    /** 固定某个任务的日志（概览页内嵌时传） */
    jobId?: number
    jobGroup?: number
    logStatus?: number
    pageSize?: number
    /** 是否展示「终止」这类操作按钮 */
    showActions?: boolean
    showPagination?: boolean
  }>(),
  {
    jobId: undefined,
    jobGroup: undefined,
    logStatus: undefined,
    pageSize: 10,
    showActions: true,
    showPagination: true
  }
)

/** 后端返回的是 UTC 的 ISO 字符串，转本地时区展示（不能直接截字符串） */
const formatTime = (val?: string | null) => {
  if (!val) return '-'
  const d = new Date(val)
  if (Number.isNaN(d.getTime())) return String(val)
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`
}

const canDetail = checkButtonPermission('jobLog', 'job:log:detail')
const canOperate = checkButtonPermission('jobLog', 'job:log:operate')

const loading = ref(false)
const rows = ref<JobLogItem[]>([])
const total = ref(0)

const detailVisible = ref(false)
const detailTitle = ref('')
const detailFallback = ref('')
const logContent = ref('')
const logLoading = ref(false)

const emptyText = ref('暂无日志内容')

const query = reactive({
  current: 1,
  size: props.pageSize
})

const loadData = async () => {
  loading.value = true
  try {
    const res = await jobLogApi.page({
      current: query.current,
      size: query.size,
      jobGroup: props.jobGroup,
      jobId: props.jobId,
      logStatus: props.logStatus
    })
    rows.value = res.data || []
    total.value = res.recordsTotal || 0
    if (!rows.value.length) emptyText.value = '暂无日志记录'
  } finally {
    loading.value = false
  }
}

const stripHtml = (s?: string) => (s || '').replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, '')

const openDetail = async (row: JobLogItem) => {
  detailVisible.value = true
  detailTitle.value = `${row.id} · ${row.executorHandler || `#${row.jobId}`}`
  logLoading.value = true
  logContent.value = ''
  emptyText.value = '执行器未返回日志内容'
  try {
    const res = await jobLogApi.detailCat(row.id, 0)
    logContent.value = res?.logContent || ''
    if (!logContent.value) {
      emptyText.value = '执行器未返回日志（可能执行器不在线，任务未真正执行）'
    }
  } catch {
    // 执行器不在线时上游会抛异常，这里回退展示该次调度的结果信息
    emptyText.value = '未取到执行器日志'
    logContent.value = [
      '未取到执行器日志（执行器可能不在线，任务未真正执行）。',
      '',
      '调度结果：' + (stripHtml(row.triggerMsg) || '-'),
      '执行结果：' + (stripHtml(row.handleMsg) || '-')
    ].join('\n')
  } finally {
    logLoading.value = false
  }
}

const handleKill = async (row: JobLogItem) => {
  await ElMessageBox.confirm('确认终止本次执行？', '提示', { type: 'warning' })
  await jobLogApi.kill(row.id)
  ElMessage.success('已终止')
  await loadData()
}

watch(
  () => [props.jobId, props.jobGroup, props.logStatus],
  () => {
    query.current = 1
    loadData()
  }
)

onMounted(loadData)
</script>
