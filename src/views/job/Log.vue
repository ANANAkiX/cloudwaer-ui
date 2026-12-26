<template>
  <div class="job-log-page">
    <el-card>
      <template #header>
        <div class="card-header">
          <span>执行日志</span>
          <div class="card-actions">
            <el-select v-model="query.jobGroup" placeholder="执行器" clearable style="width: 170px" @change="onGroupChange">
              <el-option v-for="g in groups" :key="g.id" :label="g.title" :value="g.id as number" />
            </el-select>
            <el-select v-model="query.jobId" placeholder="任务" clearable style="width: 200px">
              <el-option v-for="j in jobs" :key="j.id" :label="`${j.id} · ${j.jobDesc}`" :value="j.id as number" />
            </el-select>
            <el-select v-model="query.logStatus" placeholder="执行状态" clearable style="width: 130px">
              <el-option label="成功" :value="1" />
              <el-option label="失败" :value="2" />
              <el-option label="进行中" :value="3" />
            </el-select>
            <el-button type="primary" @click="loadData">查询</el-button>
            <el-button v-if="canClear" @click="handleClear">清理日志</el-button>
          </div>
        </div>
      </template>

      <el-table v-loading="loading" :data="tableData" border style="width: 100%">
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

      <div class="pagination-container">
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
    </el-card>

    <el-dialog v-model="detailVisible" title="执行日志" width="980px" top="6vh">
      <div class="log-toolbar">
        <span class="log-meta">{{ logMeta }}</span>
        <div class="log-actions">
          <el-checkbox v-model="logWrap" size="small">自动换行</el-checkbox>
          <el-button size="small" @click="copyLog">复制</el-button>
        </div>
      </div>
      <div class="log-view" :class="{ 'is-wrap': logWrap }">
        <div v-for="(line, idx) in logLines" :key="idx" class="log-line" :class="line.kind">
          <span v-if="line.time" class="log-time">{{ line.time }}</span>
          <span class="log-text">
            <span v-if="line.tag" class="log-tag">{{ line.tag }}</span>
            <span v-for="(part, i) in line.parts" :key="i" :class="part.cls">{{ part.text }}</span>
          </span>
        </div>
        <div v-if="!logLines.length" class="log-empty">（无日志内容）</div>
      </div>
      <template #footer>
        <el-button @click="detailVisible = false">关闭</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { jobGroupApi, jobInfoApi, jobLogApi, type JobGroup, type JobInfo, type JobLogItem } from '@/api/job'
import { checkButtonPermission } from '@/utils/permission'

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
const canClear = checkButtonPermission('jobLog', 'job:log:clear')

const loading = ref(false)
const detailVisible = ref(false)
const logContent = ref('')
const tableData = ref<JobLogItem[]>([])
const groups = ref<JobGroup[]>([])
const jobs = ref<JobInfo[]>([])
const total = ref(0)

const query = reactive({
  current: 1,
  size: 10,
  jobGroup: undefined as number | undefined,
  jobId: undefined as number | undefined,
  logStatus: undefined as number | undefined
})

const loadData = async () => {
  loading.value = true
  try {
    const res = await jobLogApi.page(query)
    tableData.value = res.data || []
    total.value = res.recordsTotal || 0
  } finally {
    loading.value = false
  }
}

const onGroupChange = async (groupId?: number) => {
  query.jobId = undefined
  jobs.value = groupId ? await jobLogApi.jobsByGroup(groupId) : []
}

const stripHtml = (s?: string) => (s || '').replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, '')

const logWrap = ref(true)

type LogPart = { text: string; cls: string }

type ParsedLine = { time?: string; tag?: string; msg: string; kind?: string; parts: LogPart[] }

const LEVEL_CLASS: Record<string, string> = {
  ERROR: 'lv-error',
  WARN: 'lv-warn',
  INFO: 'lv-info',
  DEBUG: 'lv-debug'
}

/** 把一行正文切成带颜色的小段：日志级别、handleCode、handleMsg、Result 标签 */
const highlight = (msg: string): LogPart[] => {
  const parts: LogPart[] = []
  const re = /(ERROR|WARN|INFO|DEBUG)|(handleCode=(\d+))|(handleMsg\s*=\s*[^,]*)|(Result:)|(Param:)/g
  let last = 0
  let m: RegExpExecArray | null
  while ((m = re.exec(msg)) !== null) {
    if (m.index > last) parts.push({ text: msg.slice(last, m.index), cls: '' })
    if (m[1]) parts.push({ text: m[1], cls: LEVEL_CLASS[m[1]] || '' })
    else if (m[2]) parts.push({ text: m[2], cls: m[3] === '200' ? 'code-ok' : 'code-bad' })
    else if (m[4]) parts.push({ text: m[4], cls: 'kv' })
    else if (m[5]) parts.push({ text: m[5], cls: 'label' })
    else if (m[6]) parts.push({ text: m[6], cls: 'label' })
    last = re.lastIndex
  }
  if (last < msg.length) parts.push({ text: msg.slice(last), cls: '' })
  return parts
}

/** 上游执行日志是带 <br> 的整串文本，先还原成纯文本 */
const plainLog = (raw: string) =>
  (raw || '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')

/** 逐行拆解出时间、来源标签、内容，并按内容打标用于着色 */
const logLines = computed<ParsedLine[]>(() => {
  const text = plainLog(logContent.value)
  if (!text.trim()) return []
  const merged: string[] = []
  for (const raw of text.split('\n').map((l) => l.trimEnd()).filter((l) => l.length > 0)) {
    const prevIdx = merged.length - 1
    // 上游一行是「时间 [线程]-[行号]-[logger] <br> 正文」，转换后标签会单独成行，这里并回去
    if (prevIdx >= 0 && /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}\s+(\[[^\]]*\]-?){1,3}$/.test(merged[prevIdx])) {
      merged[prevIdx] = merged[prevIdx] + ' ' + raw.trim()
    } else {
      merged.push(raw)
    }
  }
  return merged
    .map((line) => {
      const withTime = line.match(/^(\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2})\s*(.*)$/)
      const time = withTime ? withTime[1] : undefined
      let body = withTime ? withTime[2] : line

      let tag = ''
      const withTag = body.match(/^((?:\[[^\]]*\]-?){1,3})\s*(.*)$/)
      if (withTag) {
        tag = withTag[1]
        body = withTag[2]
      }

      const kind = /job execute (start|end)|job callback finish|^-{3,}/.test(body)
        ? 'sep'
        : /handleCode=200/.test(body)
          ? 'ok'
          : /handleCode=(?!200)\d+/.test(body)
            ? 'bad'
            : ''
      return { time, tag, msg: body, kind, parts: highlight(body) }
    })
})

const logMeta = computed(() => (logLines.value.length ? `共 ${logLines.value.length} 行` : ''))

const copyLog = async () => {
  try {
    await navigator.clipboard.writeText(plainLog(logContent.value))
    ElMessage.success('已复制')
  } catch {
    ElMessage.warning('复制失败，请手动选择文本')
  }
}

const openDetail = async (row: JobLogItem) => {
  detailVisible.value = true
  logContent.value = '加载中…'
  try {
    const res = await jobLogApi.detailCat(row.id, 0)
    logContent.value = res?.logContent || '（执行器未返回日志）'
  } catch {
    // 执行器不在线时上游会抛异常，这里回退展示该次调度的结果信息
    logContent.value = [
      '未取到执行器日志（执行器可能不在线，任务未真正执行）。',
      '',
      '调度结果：' + (stripHtml(row.triggerMsg) || '-'),
      '执行结果：' + (stripHtml(row.handleMsg) || '-')
    ].join('\n')
  }
}

const handleKill = async (row: JobLogItem) => {
  await ElMessageBox.confirm('确认终止本次执行？', '提示', { type: 'warning' })
  await jobLogApi.kill(row.id)
  ElMessage.success('已终止')
  await loadData()
}

const handleClear = async () => {
  await ElMessageBox.confirm('确认清理日志（默认清理 1 个月前）？', '提示', { type: 'warning' })
  await jobLogApi.clear({ jobGroup: query.jobGroup, jobId: query.jobId, type: 1 })
  ElMessage.success('清理完成')
  await loadData()
}

onMounted(async () => {
  const res = await jobGroupApi.list()
  groups.value = res.data || []
  await loadData()
})
</script>

<style scoped>
.job-log-page {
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
.log-toolbar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 8px;
}
.log-meta {
  color: var(--muted);
  font-size: 12px;
}
.log-actions {
  display: flex;
  gap: 10px;
  align-items: center;
}
.log-view {
  height: 460px;
  overflow: auto;
  padding: 12px;
  border-radius: 6px;
  border: 1px solid var(--border);
  background: color-mix(in srgb, var(--ink) 4%, var(--card));
  color: var(--ink);
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 12px;
  line-height: 1.7;
}
.log-line {
  display: flex;
  gap: 8px;
  padding: 1px 0;
}
.log-time {
  flex: 0 0 auto;
  color: var(--muted);
}
.log-tag {
  margin-right: 6px;
  color: var(--el-color-primary);
}
.log-text {
  white-space: pre;
}
.log-view.is-wrap .log-text {
  white-space: pre-wrap;
  word-break: break-all;
}
.log-line.sep .log-text {
  color: var(--muted);
}
.log-line.sep .log-tag {
  color: var(--muted);
}
.lv-error {
  color: var(--el-color-danger);
  font-weight: 600;
}
.lv-warn {
  color: var(--el-color-warning);
  font-weight: 600;
}
.lv-info {
  color: var(--el-color-success);
  font-weight: 600;
}
.lv-debug {
  color: var(--el-color-info);
}
.code-ok {
  color: var(--el-color-success);
  font-weight: 600;
}
.code-bad {
  color: var(--el-color-danger);
  font-weight: 600;
}
.kv {
  color: var(--el-color-warning);
}
.label {
  color: var(--el-color-primary);
}
.log-empty {
  color: var(--muted);
}
</style>
