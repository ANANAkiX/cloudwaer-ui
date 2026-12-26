<template>
  <div class="job-info-page">
    <el-card>
      <template #header>
        <div class="card-header">
          <span>任务管理</span>
          <div class="card-actions">
            <el-select v-model="query.jobGroup" placeholder="执行器" clearable style="width: 180px">
              <el-option v-for="g in groups" :key="g.id" :label="g.title" :value="g.id as number" />
            </el-select>
            <el-input v-model="query.jobDesc" placeholder="任务描述" clearable style="width: 160px" />
            <el-input v-model="query.executorHandler" placeholder="JobHandler" clearable style="width: 180px" />
            <el-checkbox v-model="query.includeOnce">含内部一次性任务</el-checkbox>
            <el-button type="primary" @click="loadData">查询</el-button>
            <el-button v-if="canSave" type="success" @click="openDialog()">新增任务</el-button>
          </div>
        </div>
      </template>

      <el-table v-loading="loading" :data="tableData" border style="width: 100%">
        <el-table-column prop="id" label="ID" width="70" />
        <el-table-column prop="jobDesc" label="任务描述" min-width="160" />
        <el-table-column label="执行器" min-width="140">
          <template #default="{ row }">{{ groupTitle(row.jobGroup) }}</template>
        </el-table-column>
        <el-table-column prop="executorHandler" label="JobHandler" min-width="200" />
        <el-table-column label="调度配置" min-width="210">
          <template #default="{ row }">
            <template v-if="row.scheduleType !== 'NONE' && row.scheduleConf">
              <div>{{ describeSchedule(row.scheduleType, row.scheduleConf) || '无法识别的表达式' }}</div>
              <div class="expr-hint">{{ row.scheduleType === 'CRON' ? row.scheduleConf : `每 ${row.scheduleConf} 秒` }}</div>
            </template>
            <span v-else class="muted">未配置</span>
          </template>
        </el-table-column>
        <el-table-column label="状态" width="90">
          <template #default="{ row }">
            <el-tag :type="row.triggerStatus === 1 ? 'success' : 'info'" size="small">
              {{ row.triggerStatus === 1 ? '运行中' : '已停止' }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="操作" width="280" fixed="right">
          <template #default="{ row }">
            <el-button v-if="canOperate" link type="primary" @click="handleTrigger(row)">执行一次</el-button>
            <el-button v-if="canOperate" link :type="row.triggerStatus === 1 ? 'warning' : 'success'" @click="toggle(row)">
              {{ row.triggerStatus === 1 ? '停止' : '启动' }}
            </el-button>
            <el-button v-if="canUpdate" link type="primary" @click="openDialog(row)">编辑</el-button>
            <el-button v-if="canRemove" link type="danger" @click="handleRemove(row)">删除</el-button>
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

    <el-dialog v-model="dialogVisible" :title="form.id ? '编辑任务' : '新增任务'" width="820px">
      <el-form :model="form" label-width="120px">
        <el-form-item label="执行器" required>
          <el-select v-model="form.jobGroup" style="width: 100%">
            <el-option v-for="g in groups" :key="g.id" :label="g.title" :value="g.id as number" />
          </el-select>
        </el-form-item>
        <el-form-item label="任务描述" required>
          <el-input v-model="form.jobDesc" placeholder="如 博客文章热度校准" />
        </el-form-item>
        <el-form-item label="负责人">
          <el-input v-model="form.author" placeholder="默认当前用户" />
        </el-form-item>
        <el-form-item label="JobHandler" required>
          <el-select
            v-model="form.executorHandler"
            filterable
            allow-create
            default-first-option
            :loading="handlersLoading"
            placeholder="选择执行器已注册的任务，或直接输入"
            style="width: 100%"
          >
            <el-option v-for="h in handlerOptions" :key="h" :label="h" :value="h" />
          </el-select>
          <div v-if="!handlersLoading && !handlerOptions.length" class="expr-hint">
            该执行器尚未上报 handler（服务未接入执行器或刚启动），可直接输入
          </div>
        </el-form-item>
        <el-form-item label="调度类型">
          <el-radio-group v-model="form.scheduleType">
            <el-radio value="CRON">CRON</el-radio>
            <el-radio value="FIX_RATE">固定频率</el-radio>
            <el-radio value="NONE">不调度</el-radio>
          </el-radio-group>
        </el-form-item>
        <el-form-item v-if="form.scheduleType === 'CRON'" label="CRON 表达式">
          <div class="cron-editor">
            <CronElementPlus v-model="form.scheduleConf" format="quartz" locale="zh-CN" />
            <div class="expr-hint">表达式：{{ form.scheduleConf || '未生成' }}</div>
          </div>
        </el-form-item>
        <el-form-item v-if="form.scheduleType === 'FIX_RATE'" label="间隔（秒）">
          <el-input v-model="form.scheduleConf" placeholder="300" />
        </el-form-item>
        <el-form-item v-if="form.scheduleConf" label="执行预览">
          <span class="preview-text">
            {{ describeSchedule(form.scheduleType, form.scheduleConf) || '无法识别该表达式，请检查写法' }}
          </span>
        </el-form-item>
        <el-form-item label="调度过期策略">
          <el-select v-model="form.misfireStrategy" style="width: 100%">
            <el-option label="立即补跑一次（推荐：调度中心恢复后不丢任务）" value="FIRE_ONCE_NOW" />
            <el-option label="忽略（错过不补）" value="DO_NOTHING" />
          </el-select>
        </el-form-item>
        <el-form-item label="任务参数">
          <el-input v-model="form.executorParam" type="textarea" :rows="2" />
        </el-form-item>
        <el-form-item label="阻塞处理">
          <el-select v-model="form.executorBlockStrategy" style="width: 100%">
            <el-option label="单机串行" value="SERIAL_EXECUTION" />
            <el-option label="丢弃后续调度" value="DISCARD_LATER" />
            <el-option label="覆盖之前调度" value="COVER_EARLY" />
          </el-select>
        </el-form-item>
        <el-form-item label="失败重试次数">
          <el-input-number v-model="form.executorFailRetryCount" :min="0" :max="10" />
        </el-form-item>
        <el-form-item label="超时时间(秒)">
          <el-input-number v-model="form.executorTimeout" :min="0" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="dialogVisible = false">取消</el-button>
        <el-button type="primary" :loading="saving" @click="handleSave">确定</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { onMounted, reactive, ref, watch } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { jobGroupApi, jobInfoApi, type JobGroup, type JobInfo } from '@/api/job'
import { checkButtonPermission } from '@/utils/permission'
import { useUserStore } from '@/stores/user'
import { describeSchedule } from '@/utils/cronDesc'
import { CronElementPlus } from '@vue-js-cron/element-plus'
import '@vue-js-cron/element-plus/dist/element-plus.css'

const userStore = useUserStore()

const canSave = checkButtonPermission('jobInfo', 'job:info:save')
const canUpdate = checkButtonPermission('jobInfo', 'job:info:update')
const canRemove = checkButtonPermission('jobInfo', 'job:info:remove')
const canOperate = checkButtonPermission('jobInfo', 'job:info:operate')

const loading = ref(false)
const saving = ref(false)
const dialogVisible = ref(false)
const tableData = ref<JobInfo[]>([])
const groups = ref<JobGroup[]>([])
const handlerOptions = ref<string[]>([])
const handlersLoading = ref(false)
const total = ref(0)

const query = reactive({ current: 1, size: 10, jobGroup: undefined as number | undefined, jobDesc: '', executorHandler: '', includeOnce: false })

const emptyForm = (): JobInfo => ({
  jobGroup: groups.value[0]?.id ?? 1,
  jobDesc: '',
  // 负责人上游必填，默认取当前登录用户
  author: userStore.userInfo?.username || '',
  scheduleType: 'CRON',
  scheduleConf: '0 0/5 * * * ?',
  executorHandler: '',
  executorParam: '',
  executorBlockStrategy: 'SERIAL_EXECUTION',
  executorFailRetryCount: 0,
  executorTimeout: 0,
  executorRouteStrategy: 'FIRST',
  glueType: 'BEAN',
  misfireStrategy: 'FIRE_ONCE_NOW'
})
const form = reactive<JobInfo>(emptyForm())

const groupTitle = (id: number) => groups.value.find((g) => g.id === id)?.title || id

// 按执行器加载可选 JobHandler
const loadHandlers = async (jobGroup?: number) => {
  if (!jobGroup) {
    handlerOptions.value = []
    return
  }
  handlersLoading.value = true
  try {
    handlerOptions.value = (await jobInfoApi.handlers(jobGroup)) || []
  } catch {
    handlerOptions.value = []
  } finally {
    handlersLoading.value = false
  }
}

// 切换调度类型时，保证表达式字段是当前类型可用的值
watch(
  () => form.jobGroup,
  (group) => {
    if (dialogVisible.value) loadHandlers(group)
  }
)

watch(
  () => form.scheduleType,
  (type) => {
    const conf = (form.scheduleConf || '').trim()
    if (type === 'CRON') {
      if (conf.split(/\s+/).length < 6) form.scheduleConf = '0 0/5 * * * ?'
    } else if (type === 'FIX_RATE') {
      if (!/^\d+$/.test(conf)) form.scheduleConf = '300'
    }
  }
)

const loadGroups = async () => {
  const res = await jobGroupApi.list()
  groups.value = res.data || []
}

const loadData = async () => {
  loading.value = true
  try {
    const res = await jobInfoApi.page(query)
    tableData.value = res.data || []
    total.value = res.recordsTotal || 0
  } finally {
    loading.value = false
  }
}

const openDialog = (row?: JobInfo) => {
  Object.assign(form, row ? { ...row } : emptyForm())
  dialogVisible.value = true
  loadHandlers(form.jobGroup)
}

const handleSave = async () => {
  if (!form.jobDesc || !form.executorHandler) {
    ElMessage.warning('任务描述与 JobHandler 必填')
    return
  }
  if (form.scheduleType !== 'NONE' && !form.scheduleConf) {
    ElMessage.warning('请配置调度表达式')
    return
  }
  // 负责人后端必填，兜底取当前登录用户
  if (!form.author) {
    form.author = userStore.userInfo?.username || ''
  }
  if (!form.author) {
    ElMessage.warning('请填写负责人')
    return
  }
  saving.value = true
  try {
    if (form.id) {
      await jobInfoApi.update(form)
    } else {
      await jobInfoApi.add(form)
    }
    ElMessage.success('保存成功')
    dialogVisible.value = false
    await loadData()
  } finally {
    saving.value = false
  }
}

const handleTrigger = async (row: JobInfo) => {
  await jobInfoApi.trigger(row.id as number)
  ElMessage.success('已触发，可到执行日志查看结果')
}

const toggle = async (row: JobInfo) => {
  if (row.triggerStatus === 1) {
    await jobInfoApi.stop(row.id as number)
  } else {
    await jobInfoApi.start(row.id as number)
  }
  await loadData()
}

const handleRemove = async (row: JobInfo) => {
  await ElMessageBox.confirm(`确认删除任务「${row.jobDesc}」？`, '提示', { type: 'warning' })
  await jobInfoApi.remove(row.id as number)
  ElMessage.success('删除成功')
  await loadData()
}

onMounted(async () => {
  await loadGroups()
  await loadData()
})
</script>

<style scoped>
.job-info-page {
  padding: 0;
}
.card-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
}
.card-header > span {
  white-space: nowrap;
  flex-shrink: 0;
}
.card-actions {
  display: flex;
  gap: 10px;
  align-items: center;
  flex-wrap: wrap;
  justify-content: flex-end;
}
.pagination-container {
  margin-top: 20px;
  display: flex;
  justify-content: flex-end;
}
.muted {
  color: var(--muted);
}
.expr-hint {
  margin-top: 2px;
  font-size: 12px;
  color: var(--muted);
}
.preview-text {
  color: var(--accent);
}
.cron-editor {
  width: 100%;
  overflow-x: auto;
  color: var(--ink);
}
</style>
