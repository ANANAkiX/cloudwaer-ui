<template>
  <div class="workflow-task-page">
    <div class="page-bar">
      <span class="page-title">任务管理</span>
      <div class="page-actions">
        <el-button @click="refresh">刷新</el-button>
        <el-button v-if="activeTab === 'cc'" type="primary" plain @click="handleMarkAllRead">
          全部已读
        </el-button>
        <el-button v-if="activeTab === 'notify'" type="primary" plain @click="handleNotifyAllRead">
          全部已读
        </el-button>
      </div>
    </div>

    <div class="entry-grid">
      <button
        v-for="e in entries"
        :key="e.key"
        type="button"
        class="entry-card"
        :class="[e.key, { active: activeTab === e.key }]"
        @click="switchTab(e.key)"
      >
        <span class="entry-name">{{ e.label }}</span>
        <span class="entry-count">{{ counts[e.key] }}</span>
      </button>
    </div>

    <el-card class="content-card" body-class="content-body">

      <!-- 待办 / 已办 -->
      <el-table
        v-if="activeTab === 'todo' || activeTab === 'timeout' || activeTab === 'done'"
        v-loading="loading"
        :data="tableData"
        border
        style="width: 100%"
        @row-click="openTaskDetail"
      >
        <el-table-column prop="taskName" label="任务名称" min-width="160" show-overflow-tooltip />
        <el-table-column prop="defName" label="流程名称" min-width="140" show-overflow-tooltip />
        <el-table-column prop="nodeName" label="节点" min-width="110" />
        <el-table-column prop="startUser" label="发起人" width="100" align="center" />
        <el-table-column prop="assignee" label="处理人" width="100" align="center">
          <template #default="{ row }">{{ row.assignee || '-' }}</template>
        </el-table-column>
        <el-table-column prop="statusDesc" label="状态" width="90" align="center">
          <template #default="{ row }">
            <el-tag :type="getStatusType(row.taskStatus)" size="small">{{ row.statusDesc }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="createTime" label="创建时间" width="150" align="center">
          <template #default="{ row }">{{ formatTime(row.createTime) }}</template>
        </el-table-column>
        <el-table-column v-if="activeTab === 'done'" label="结果" width="80" align="center">
          <template #default="{ row }">
            <el-tag :type="resultTagType(row)" size="small">{{ resultLabel(row) }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column label="操作" width="180" fixed="right">
          <template #default="{ row }">
            <template v-if="activeTab === 'todo'">
              <el-button v-if="!row.assignee" link type="primary" @click.stop="handleClaim(row)">认领</el-button>
              <el-button link type="success" @click.stop="handleApprove(row)">同意</el-button>
              <el-button link type="danger" @click.stop="handleReject(row)">驳回</el-button>
            </template>
            <el-button link type="info" @click.stop="openTaskDetail(row)">详情</el-button>
          </template>
        </el-table-column>
      </el-table>

      <!-- 抄送 -->
      <el-table
        v-else-if="activeTab === 'cc'"
        v-loading="loading"
        :data="ccList"
        border
        style="width: 100%"
        @row-click="handleCcDetail"
      >
        <el-table-column label="标题" min-width="180" show-overflow-tooltip>
          <template #default="{ row }">{{ row.title || row.defName || '-' }}</template>
        </el-table-column>
        <el-table-column prop="defName" label="流程名称" min-width="130" show-overflow-tooltip />
        <el-table-column prop="ccBy" label="抄送人" width="100" align="center" />
        <el-table-column label="状态" width="90" align="center">
          <template #default="{ row }">
            <el-tag :type="getStatusType(row.instStatus)" size="small">{{ row.statusDesc }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column label="已读" width="80" align="center">
          <template #default="{ row }">
            <el-tag :type="row.readStatus === 1 ? 'info' : 'danger'" size="small">
              {{ row.readStatus === 1 ? '已读' : '未读' }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="抄送时间" width="150" align="center">
          <template #default="{ row }">{{ formatTime(row.createTime) }}</template>
        </el-table-column>
        <el-table-column label="操作" width="140" align="center">
          <template #default="{ row }">
            <el-button link type="primary" @click.stop="handleCcDetail(row)">查看</el-button>
            <el-button v-if="row.readStatus !== 1" link type="info" @click.stop="handleCcRead(row)">已读</el-button>
          </template>
        </el-table-column>
      </el-table>

      <!-- 系统通知（仅流程） -->
      <el-table
        v-else
        v-loading="loading"
        :data="notifyList"
        border
        style="width: 100%"
        @row-click="openNotifyDetail"
      >
        <el-table-column label="状态" width="80" align="center">
          <template #default="{ row }">
            <el-tag :type="row.readFlag ? 'info' : 'danger'" size="small">
              {{ row.readFlag ? '已读' : '未读' }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="title" label="标题" min-width="220" show-overflow-tooltip />
        <el-table-column prop="content" label="内容" min-width="240" show-overflow-tooltip>
          <template #default="{ row }">{{ row.content || '-' }}</template>
        </el-table-column>
        <el-table-column prop="createTime" label="时间" width="150" align="center">
          <template #default="{ row }">{{ formatTime(row.createTime) }}</template>
        </el-table-column>
        <el-table-column label="操作" width="140" align="center">
          <template #default="{ row }">
            <el-button v-if="notifyExternalUrl(row)" link type="primary" @click.stop="openNotifyExternal(row)">
              查看
            </el-button>
            <el-button v-else link type="info" @click.stop="openNotifyDetail(row)">详情</el-button>
            <el-button v-if="!row.readFlag" link type="success" @click.stop="handleNotifyRead(row)">已读</el-button>
          </template>
        </el-table-column>
      </el-table>

      <div class="pagination-container">
        <el-pagination
          v-model:current-page="pagination.current"
          v-model:page-size="pagination.size"
          :page-sizes="[10, 20, 50]"
          :total="pagination.total"
          layout="total, sizes, prev, pager, next, jumper"
          @size-change="loadData"
          @current-change="loadData"
        />
      </div>
    </el-card>

    <!-- 审批对话框 -->
    <el-dialog v-model="approvalVisible" :title="approvalTitle" width="600px">
      <div v-if="approvalFormFields.length > 0" class="approval-form-section">
        <div class="approval-form-title">关联表单</div>
        <FormRenderer :fields="approvalFormFields" v-model="approvalFormData" />
      </div>
      <el-form :model="approvalForm" label-width="80px">
        <el-form-item v-if="approvalFormFields.length === 0" label="审批意见">
          <el-input v-model="approvalForm.comment" type="textarea" :rows="3" placeholder="请输入审批意见" />
        </el-form-item>
        <el-form-item v-else>
          <el-input v-model="approvalForm.comment" type="textarea" :rows="2" placeholder="补充说明（选填）" />
        </el-form-item>
        <el-form-item v-if="approvalForm.action === 'transfer'" label="转办给">
          <el-input v-model="approvalForm.targetUser" placeholder="目标用户名" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="approvalVisible = false">取消</el-button>
        <el-button type="primary" @click="submitApproval">确认</el-button>
      </template>
    </el-dialog>

    <!-- 页内详情：待办/已办/抄送/通知，不跳转流程监控 -->
    <el-drawer v-model="detailVisible" :title="detailTitle" size="58%">
      <!-- 任务 / 抄送 -->
      <template v-if="detailTask || detailCc">
        <div class="detail-summary">
          <div class="summary-title-row">
            <span class="summary-title">
              {{
                detailTask
                  ? detailTask.taskName || detailTask.nodeName || '-'
                  : detailCc?.title || detailCc?.defName || '-'
              }}
            </span>
            <el-tag
              :type="getStatusType(detailTask ? detailTask.taskStatus : detailCc?.instStatus)"
              size="small"
            >
              {{ detailTask ? detailTask.statusDesc : detailCc?.statusDesc }}
            </el-tag>
          </div>
          <div v-if="detailTask" class="summary-meta">
            <span class="meta-item"><span class="meta-label">流程</span>{{ detailTask.defName || '-' }}</span>
            <span class="meta-item"><span class="meta-label">节点</span>{{ detailTask.nodeName || '-' }}</span>
            <span class="meta-item"><span class="meta-label">发起人</span>{{ detailTask.startUser || '-' }}</span>
            <span class="meta-item"><span class="meta-label">处理人</span>{{ detailTask.assignee || '未认领' }}</span>
            <span class="meta-item"><span class="meta-label">创建</span>{{ formatTime(detailTask.createTime) }}</span>
            <span v-if="detailTask.completeTime" class="meta-item">
              <span class="meta-label">完成</span>{{ formatTime(detailTask.completeTime) }}
            </span>
          </div>
          <div v-else class="summary-meta">
            <span class="meta-item"><span class="meta-label">流程</span>{{ detailCc?.defName || '-' }}</span>
            <span class="meta-item"><span class="meta-label">发起人</span>{{ detailCcStartUser || '-' }}</span>
            <span class="meta-item"><span class="meta-label">抄送人</span>{{ detailCc?.ccBy || '-' }}</span>
            <span class="meta-item"><span class="meta-label">抄送时间</span>{{ formatTime(detailCc?.createTime) }}</span>
          </div>
        </div>

        <!-- 流程图：页内展示，未到达节点置灰 -->
        <div v-if="processNodes.length > 0" class="detail-section">
          <div class="form-hd flow-hd">
            <span>流程图</span>
            <span class="legend">
              <span class="legend-item"><span class="dot dot-done"></span> 已完成</span>
              <span class="legend-item"><span class="dot dot-active"></span> 进行中</span>
              <span class="legend-item"><span class="dot dot-pending"></span> 未到达</span>
            </span>
          </div>
          <div class="flow-wrap">
            <FlowCanvas :nodes="processNodes" :edges="processEdges" :readonly="true" />
          </div>
        </div>

        <div v-if="detailTask?.result || detailTask?.comment" class="detail-section">
          <div class="form-hd">审批结果</div>
          <div class="kv-list">
            <div v-if="detailTask?.result" class="kv-item">
              <span class="kv-label">结果</span>
              <span class="kv-value">
                <el-tag :type="getResultTagType(detailTask.result)" size="small">
                  {{ getResultLabel(detailTask.result) }}
                </el-tag>
              </span>
            </div>
            <div v-if="detailTask?.comment" class="kv-item">
              <span class="kv-label">审批意见</span>
              <span class="kv-value">{{ detailTask.comment }}</span>
            </div>
          </div>
        </div>

        <!-- 申请内容 + 节点表单 并排 -->
        <div
          v-if="detailFormEntries.length > 0 || detailNodeForm.fields.length > 0 || Object.keys(detailNodeForm.data).length > 0"
          class="detail-section detail-grid"
        >
          <div v-if="detailFormEntries.length > 0" class="grid-col">
            <div class="form-hd">申请内容</div>
            <div class="kv-list">
              <div v-for="[k, v] in detailFormEntries" :key="k" class="kv-item">
                <span class="kv-label">{{ k }}</span>
                <span class="kv-value">{{ formatValue(v) }}</span>
              </div>
            </div>
          </div>
          <div
            v-if="detailNodeForm.fields.length > 0 || Object.keys(detailNodeForm.data).length > 0"
            class="grid-col"
          >
            <div class="form-hd">节点 · {{ detailTask?.nodeName || detailTask?.nodeId }}</div>
            <FormRenderer
              v-if="detailNodeForm.fields.length > 0"
              :fields="detailNodeForm.fields"
              :model-value="detailNodeForm.data"
              :readonly="true"
              label-width="90px"
              size="small"
            />
            <div v-else class="kv-list">
              <div v-for="(v, k) in detailNodeForm.data" :key="k" class="kv-item">
                <span class="kv-label">{{ k }}</span>
                <span class="kv-value">{{ formatValue(v) }}</span>
              </div>
            </div>
          </div>
        </div>

        <div class="detail-section">
          <div class="form-hd">流转记录</div>
          <HistoryTimeline v-if="detailHistory.length > 0" :history="detailHistory" />
          <el-empty v-else description="暂无操作记录" :image-size="60" />
        </div>
      </template>

      <!-- 系统通知 -->
      <template v-else-if="detailNotify">
        <div class="detail-summary">
          <div class="summary-title-row">
            <span class="summary-title">{{ detailNotify.title }}</span>
            <el-tag :type="detailNotify.readFlag ? 'info' : 'danger'" size="small">
              {{ detailNotify.readFlag ? '已读' : '未读' }}
            </el-tag>
          </div>
          <div class="summary-meta">
            <span class="meta-item"><span class="meta-label">时间</span>{{ formatTime(detailNotify.createTime) }}</span>
            <span class="meta-item"><span class="meta-label">来源</span>{{ detailNotify.senderName || '系统' }}</span>
            <span v-if="detailNotify.bizType" class="meta-item">
              <span class="meta-label">业务</span>{{ detailNotify.bizType }}
            </span>
          </div>
        </div>

        <div class="detail-section">
          <div class="form-hd">内容</div>
          <div class="notify-body">{{ detailNotify.content || '-' }}</div>
        </div>

        <div v-if="detailFormEntries.length > 0" class="detail-section">
          <div class="form-hd">申请内容</div>
          <div class="kv-list">
            <div v-for="[k, v] in detailFormEntries" :key="k" class="kv-item">
              <span class="kv-label">{{ k }}</span>
              <span class="kv-value">{{ formatValue(v) }}</span>
            </div>
          </div>
        </div>

        <div v-if="detailNotifyStartUser" class="detail-section">
          <div class="form-hd">关联流程</div>
          <div class="kv-list">
            <div class="kv-item">
              <span class="kv-label">发起人</span>
              <span class="kv-value">{{ detailNotifyStartUser }}</span>
            </div>
            <div v-if="detailNotifyDefName" class="kv-item">
              <span class="kv-label">流程</span>
              <span class="kv-value">{{ detailNotifyDefName }}</span>
            </div>
          </div>
        </div>

        <div v-if="detailHistory.length > 0" class="detail-section">
          <div class="form-hd">流转记录</div>
          <HistoryTimeline :history="detailHistory" />
        </div>

        <div v-if="notifyExternalUrl(detailNotify)" class="detail-section">
          <el-button type="primary" @click="openNotifyExternal(detailNotify)">打开链接</el-button>
        </div>
      </template>
    </el-drawer>
  </div>
</template>

<script setup lang="ts">
import { ref, reactive, computed, onMounted } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import FormRenderer from '@/components/workflow/FormRenderer.vue'
import HistoryTimeline from '@/components/workflow/HistoryTimeline.vue'
import FlowCanvas from '@/components/workflow/FlowCanvas.vue'
import {
  getTodoTasks,
  getTimeoutTasks,
  getDoneTasks,
  claimWorkflowTask,
  completeWorkflowTask,
  getMyCcRecords,
  markCcRead,
  markAllCcRead,
  getWorkflowInstanceDetail,
  getWorkflowHistory,
  getWorkflowNodeForm,
  getWorkflowDefDetail,
  getWorkflowFormDetail,
  getTasksByInstance,
  type WorkflowTask,
  type WorkflowCcRecord,
  type WorkflowHistory
} from '@/api/workflow'
import { inbox, markRead as markMessagesRead, markAllRead as markAllMessagesRead, type MessageItem } from '@/api/message'
import { messageLink } from '@/utils/messageLink'

type TabKey = 'todo' | 'timeout' | 'done' | 'cc' | 'notify'

const entries: { key: TabKey; label: string }[] = [
  { key: 'todo', label: '待办' },
  { key: 'timeout', label: '已超时' },
  { key: 'done', label: '已办' },
  { key: 'cc', label: '抄送给我' },
  { key: 'notify', label: '系统通知' }
]

const activeTab = ref<TabKey>('todo')

const loading = ref(false)
const tableData = ref<WorkflowTask[]>([])
const ccList = ref<WorkflowCcRecord[]>([])
const notifyList = ref<MessageItem[]>([])
const notifyPool = ref<MessageItem[]>([])
const pagination = reactive({ current: 1, size: 10, total: 0 })
const counts = reactive<Record<TabKey, number>>({ todo: 0, timeout: 0, done: 0, cc: 0, notify: 0 })

const detailVisible = ref(false)
const detailTask = ref<WorkflowTask | null>(null)
const detailCc = ref<WorkflowCcRecord | null>(null)
const detailNotify = ref<MessageItem | null>(null)
const detailFormEntries = ref<[string, any][]>([])
const detailNodeForm = ref<{ fields: any[]; data: Record<string, any> }>({ fields: [], data: {} })
const detailHistory = ref<WorkflowHistory[]>([])
const detailCcStartUser = ref('')
const detailNotifyStartUser = ref('')
const detailNotifyDefName = ref('')
const processNodes = ref<any[]>([])
const processEdges = ref<any[]>([])

const detailTitle = computed(() => {
  if (detailNotify.value) return '通知详情'
  if (detailCc.value) return '抄送详情'
  return '任务详情'
})

const approvalVisible = ref(false)
const approvalTitle = ref('审批')
const approvalFormFields = ref<any[]>([])
const approvalFormData = ref<Record<string, any>>({})
const approvalForm = reactive({
  taskId: '',
  action: 'approve' as 'approve' | 'reject' | 'transfer',
  comment: '',
  targetUser: ''
})

onMounted(async () => {
  await Promise.all([loadData(), loadCounts()])
})

function switchTab(key: TabKey) {
  if (activeTab.value === key) return
  activeTab.value = key
  pagination.current = 1
  closeDetail()
  loadData()
}

function refresh() {
  pagination.current = 1
  loadData()
  loadCounts()
}

function closeDetail() {
  detailVisible.value = false
  detailTask.value = null
  detailCc.value = null
  detailNotify.value = null
  detailFormEntries.value = []
  detailNodeForm.value = { fields: [], data: {} }
  detailHistory.value = []
  detailCcStartUser.value = ''
  detailNotifyStartUser.value = ''
  detailNotifyDefName.value = ''
  processNodes.value = []
  processEdges.value = []
}

async function loadCounts() {
  try {
    const [todoRes, timeoutRes, doneRes, ccRes, msgRes]: any[] = await Promise.all([
      getTodoTasks({ current: 1, size: 1 }),
      getTimeoutTasks({ current: 1, size: 1 }),
      getDoneTasks({ current: 1, size: 1 }),
      getMyCcRecords({ current: 1, size: 1 }),
      inbox(1, 100)
    ])
    counts.todo = Number(todoRes?.total || 0)
    counts.timeout = Number(timeoutRes?.total || 0)
    counts.done = Number(doneRes?.total || 0)
    counts.cc = Number(ccRes?.total || 0)
    counts.notify = (msgRes?.records || []).filter(isWorkflowNotify).length
  } catch {
    /* counts optional */
  }
}

function isWorkflowNotify(row: MessageItem): boolean {
  return row.bizType === 'workflow_instance'
}

async function loadData() {
  loading.value = true
  try {
    if (activeTab.value === 'cc') {
      const res: any = await getMyCcRecords({ current: pagination.current, size: pagination.size })
      ccList.value = res?.records || []
      pagination.total = Number(res?.total || 0)
    } else if (activeTab.value === 'notify') {
      // 收件箱无 bizType 过滤：拉一页后只保留流程通知，再前端分页
      const res: any = await inbox(1, Math.max(100, pagination.size * 5))
      notifyPool.value = (res?.records || []).filter(isWorkflowNotify)
      counts.notify = notifyPool.value.length
      const start = (pagination.current - 1) * pagination.size
      notifyList.value = notifyPool.value.slice(start, start + pagination.size)
      pagination.total = notifyPool.value.length
    } else {
      const params = { current: pagination.current, size: pagination.size }
      const res: any =
        activeTab.value === 'todo'
          ? await getTodoTasks(params)
          : activeTab.value === 'timeout'
            ? await getTimeoutTasks(params)
            : await getDoneTasks(params)
      tableData.value = res?.records || []
      pagination.total = Number(res?.total || 0)
      if (activeTab.value === 'todo') counts.todo = pagination.total
      else if (activeTab.value === 'timeout') counts.timeout = pagination.total
      else counts.done = pagination.total
    }
  } finally {
    loading.value = false
  }
}

function formatTime(time?: string): string {
  return time ? time.replace('T', ' ').substring(0, 16) : '-'
}

function resultLabel(row: WorkflowTask): string {
  const byResult: Record<string, string> = { approve: '同意', reject: '驳回', transfer: '转办', return: '退回' }
  if (row.result && byResult[row.result]) return byResult[row.result]
  const byStatus: Record<number, string> = { 2: '同意', 3: '驳回', 4: '转办', 6: '退回', 7: '已超时' }
  return byStatus[row.taskStatus || 0] || row.statusDesc || '-'
}

function resultTagType(row: WorkflowTask): any {
  const label = resultLabel(row)
  if (label === '同意') return 'success'
  if (label === '驳回') return 'danger'
  return 'warning'
}

function getStatusType(status?: number): any {
  const map: Record<number, any> = {
    0: 'info', 1: 'warning', 2: 'success', 3: 'danger', 4: 'info', 5: 'info', 6: 'warning'
  }
  return map[status || 0] || 'info'
}

async function handleClaim(row: WorkflowTask) {
  try {
    await ElMessageBox.confirm(`确认认领任务「${row.taskName}」？`, '认领确认')
    await claimWorkflowTask(row.taskId)
    ElMessage.success('认领成功')
    loadData()
    loadCounts()
  } catch {
    /* ignore */
  }
}

async function handleApprove(row: WorkflowTask) {
  approvalTitle.value = '审批 - 同意'
  approvalForm.taskId = row.taskId
  approvalForm.action = 'approve'
  approvalForm.comment = ''
  await loadNodeForm(row)
  approvalVisible.value = true
}

async function loadNodeForm(row: WorkflowTask) {
  approvalFormFields.value = []
  approvalFormData.value = {}
  try {
    let formId = null
    if (row.formJson) {
      try {
        const cfg = JSON.parse(row.formJson)
        formId = cfg.formId || cfg.nodeFormId
      } catch {
        /* ignore */
      }
    }
    if (!formId && row.defId && row.nodeId) {
      try {
        const defRes: any = await getWorkflowDefDetail(row.defId)
        const node = defRes?.nodes?.find((n: any) => n.nodeId === row.nodeId)
        if (node?.configJson) {
          const cfg = JSON.parse(node.configJson)
          formId = cfg.formId || cfg.nodeFormId
        }
      } catch {
        /* ignore */
      }
    }
    if (formId) {
      const res: any = await getWorkflowFormDetail(formId)
      if (res?.schemaJson) approvalFormFields.value = JSON.parse(res.schemaJson)
    }
    try {
      const instRes: any = await getWorkflowInstanceDetail(row.instanceId)
      if (instRes?.formJson) approvalFormData.value = JSON.parse(instRes.formJson)
    } catch {
      /* ignore */
    }
  } catch (e) {
    console.warn('加载节点表单失败:', e)
  }
}

async function handleReject(row: WorkflowTask) {
  approvalTitle.value = '审批 - 驳回'
  approvalForm.taskId = row.taskId
  approvalForm.action = 'reject'
  approvalForm.comment = ''
  await loadNodeForm(row)
  approvalVisible.value = true
}

async function submitApproval() {
  try {
    await completeWorkflowTask({
      taskId: approvalForm.taskId,
      action: approvalForm.action,
      comment: approvalForm.comment,
      targetUser: approvalForm.targetUser || undefined,
      formJson:
        approvalFormFields.value.length > 0 ? JSON.stringify(approvalFormData.value) : undefined
    })
    ElMessage.success('操作成功')
    approvalVisible.value = false
    loadData()
    loadCounts()
  } catch (e: any) {
    ElMessage.error(e.message || '操作失败')
  }
}

/** 待办/已办：页内详情，禁止跳流程监控 */
function openTaskDetail(row: WorkflowTask) {
  detailTask.value = row
  detailCc.value = null
  detailNotify.value = null
  detailVisible.value = true
  loadDetailContext(row.defId)
}

async function handleCcDetail(row: WorkflowCcRecord) {
  if (row.readStatus !== 1) {
    await markCcRead(row.id).catch(() => {})
    row.readStatus = 1
    loadCounts()
  }
  detailCc.value = row
  detailTask.value = null
  detailNotify.value = null
  detailVisible.value = true
  await loadDetailContext()
}

async function handleCcRead(row: WorkflowCcRecord) {
  await markCcRead(row.id)
  ElMessage.success('已标记已读')
  loadData()
  loadCounts()
}

async function handleMarkAllRead() {
  await markAllCcRead()
  ElMessage.success('全部已读')
  loadData()
  loadCounts()
}

function notifyExternalUrl(row: MessageItem | null): string | null {
  if (!row) return null
  return messageLink(row)
}

async function openNotifyDetail(row: MessageItem) {
  if (!row.readFlag && row.recipientId) {
    await markMessagesRead([row.recipientId]).catch(() => {})
    row.readFlag = 1
    loadCounts()
  }
  detailNotify.value = row
  detailTask.value = null
  detailCc.value = null
  detailFormEntries.value = []
  detailNodeForm.value = { fields: [], data: {} }
  detailHistory.value = []
  detailNotifyStartUser.value = ''
  detailNotifyDefName.value = ''
  detailVisible.value = true

  if (row.bizType === 'workflow_instance' && row.bizId) {
    await loadNotifyInstanceContext(row.bizId)
  }
}

async function loadNotifyInstanceContext(instanceId: string) {
  try {
    const instRes: any = await getWorkflowInstanceDetail(instanceId)
    if (!instRes) return
    detailNotifyStartUser.value = instRes.startUser || ''
    detailNotifyDefName.value = instRes.defName || ''
    if (instRes.formJson) {
      const data = JSON.parse(instRes.formJson)
      let labelMap: Record<string, string> = {}
      try {
        if (instRes.defId) {
          const defRes: any = await getWorkflowDefDetail(instRes.defId)
          if (defRes?.formId) {
            const formRes: any = await getWorkflowFormDetail(defRes.formId)
            if (formRes?.schemaJson) {
              for (const f of JSON.parse(formRes.schemaJson)) {
                if (f.id && f.label) labelMap[f.id] = f.label
              }
            }
          }
        }
      } catch {
        /* ignore */
      }
      detailFormEntries.value = Object.entries(data).map(([k, v]) => [labelMap[k] || k, v])
    }
    try {
      const historyRes: any = await getWorkflowHistory(instanceId)
      detailHistory.value = historyRes || []
    } catch {
      detailHistory.value = []
    }
  } catch {
    /* ignore */
  }
}

/** 仅带外链的通知允许跳转 */
async function openNotifyExternal(row: MessageItem) {
  const url = notifyExternalUrl(row)
  if (!url) return
  if (!row.readFlag && row.recipientId) {
    await markMessagesRead([row.recipientId]).catch(() => {})
    row.readFlag = 1
    loadData()
    loadCounts()
  }
  window.open(url, '_blank', 'noopener,noreferrer')
}

async function handleNotifyRead(row: MessageItem) {
  if (!row.recipientId) return
  await markMessagesRead([row.recipientId])
  row.readFlag = 1
  ElMessage.success('已标记已读')
  loadCounts()
}

async function handleNotifyAllRead() {
  await markAllMessagesRead()
  ElMessage.success('全部已读')
  loadData()
  loadCounts()
}

async function loadDetailContext(defId?: string | number) {
  const instId = detailTask.value?.instanceId || detailCc.value?.instanceId || ''
  detailFormEntries.value = []
  detailNodeForm.value = { fields: [], data: {} }
  detailHistory.value = []
  detailCcStartUser.value = ''
  if (!instId) return

  let defRes: any = null
  let instDefId: string | number | undefined
  const effDefId = defId || (detailTask.value as any)?.defId
  if (effDefId) {
    try {
      defRes = await getWorkflowDefDetail(effDefId)
    } catch {
      /* ignore */
    }
  }

  try {
    const instRes: any = await getWorkflowInstanceDetail(instId)
    if (instRes) {
      instDefId = instRes.defId
      const t = detailTask.value
      if (t) {
        if (!t.defName && instRes.defName) t.defName = instRes.defName
        if (!t.startUser && instRes.startUser) t.startUser = instRes.startUser
      } else if (detailCc.value) {
        const c = detailCc.value
        if (!c.defName && instRes.defName) c.defName = instRes.defName
        if (!c.title && instRes.title) c.title = instRes.title
        detailCcStartUser.value = instRes.startUser || ''
      }
    }
    // 任务上 defId 常为空：用实例 defId 兜底加载定义（标签映射依赖 formId）
    if (!defRes && instDefId) {
      try {
        defRes = await getWorkflowDefDetail(instDefId)
      } catch {
        /* ignore */
      }
    }
    if (instRes?.formJson) {
      const data = JSON.parse(instRes.formJson)
      const labelMap: Record<string, string> = {}
      // 1) 流程定义表单
      try {
        if (defRes?.formId) {
          const formRes: any = await getWorkflowFormDetail(defRes.formId)
          if (formRes?.schemaJson) {
            for (const f of JSON.parse(formRes.schemaJson)) {
              if (f.id && f.label) labelMap[f.id] = f.label
            }
          }
        }
      } catch {
        /* ignore */
      }
      // 2) 各节点表单 schema（覆盖节点上配置的字段 ID → 标签）
      try {
        const nodeIds = [...new Set(
          (defRes?.nodes || [])
            .map((n: any) => {
              const cfg = safeParseJson(n.configJson)
              return cfg?.formId || cfg?.nodeFormId ? n.nodeId : null
            })
            .filter(Boolean)
        )]
        await Promise.all(nodeIds.map(async (nid: string) => {
          try {
            const res: any = await getWorkflowNodeForm(instId, nid as string)
            if (res?.formSchema) {
              for (const f of JSON.parse(res.formSchema)) {
                if (f.id && f.label) labelMap[f.id] = f.label
              }
            }
          } catch { /* ignore */ }
        }))
      } catch {
        /* ignore */
      }
      detailFormEntries.value = Object.entries(data).map(([k, v]) => [labelMap[k] || k, v])
    }
  } catch {
    /* ignore */
  }

  const nodeId = detailTask.value?.nodeId
  if (nodeId) {
    try {
      const res: any = await getWorkflowNodeForm(instId, nodeId)
      let fields = res?.formSchema ? JSON.parse(res.formSchema) : []
      let data = res?.formData ? JSON.parse(res.formData) : {}
      // 实例无 schema 时回退定义节点 formId
      if (fields.length === 0 && defRes?.nodes) {
        const node = defRes.nodes.find((n: any) => n.nodeId === nodeId)
        const cfg = safeParseJson(node?.configJson)
        const formId = cfg?.formId || cfg?.nodeFormId
        if (formId) {
          try {
            const formRes: any = await getWorkflowFormDetail(formId)
            if (formRes?.schemaJson) fields = JSON.parse(formRes.schemaJson)
          } catch { /* ignore */ }
        }
      }
      // data 只有字段 ID 时用 schema 标签展示（FormRenderer 需要 fields+data 对齐）
      detailNodeForm.value = { fields, data }
    } catch {
      /* ignore */
    }
  }

  try {
    const historyRes: any = await getWorkflowHistory(instId)
    detailHistory.value = historyRes || []
  } catch {
    detailHistory.value = []
  }

  // 流程图：定义节点/连线 + 节点状态（未到达置灰）
  processNodes.value = []
  processEdges.value = []
  const chartDefId = effDefId || instDefId
  if (chartDefId || defRes) {
    try {
      const def = defRes || (await getWorkflowDefDetail(chartDefId!))
      processNodes.value = (def?.nodes || []).map((n: any) => ({ ...n }))
      processEdges.value = def?.edges || []
      await markTaskNodeStates(instId)
    } catch {
      processNodes.value = []
      processEdges.value = []
    }
  }
}

/** 与流程监控一致：历史 + 任务列表推导 done / active / pending */
async function markTaskNodeStates(instId: string) {
  const done = new Set<string>()
  const active = new Set<string>()
  const reached = new Set<string>()
  for (const h of detailHistory.value) {
    if (!h.nodeId) continue
    reached.add(h.nodeId)
    if (['approve', 'reject', 'transfer', 'return', 'branch_end', 'end', 'join_pass'].includes(h.action)) {
      done.add(h.nodeId)
    }
  }
  try {
    const taskRes: any = await getTasksByInstance(instId)
    for (const t of taskRes?.records || []) {
      if (!t.nodeId) continue
      if ([2, 3, 4, 6].includes(t.taskStatus || 0)) {
        done.add(t.nodeId)
        active.delete(t.nodeId)
      } else if ([0, 1].includes(t.taskStatus || 0)) {
        active.add(t.nodeId)
      }
    }
  } catch {
    /* ignore */
  }
  // 实例已结束：end 不置灰，保持默认样式
  let finished = false
  try {
    const inst: any = await getWorkflowInstanceDetail(instId)
    finished = !!inst && [1, 3, 4, 5].includes(inst.instStatus)
  } catch {
    /* ignore */
  }
  processNodes.value = processNodes.value.map((n) => {
    let s = 'pending'
    if (active.has(n.nodeId)) s = 'active'
    else if (done.has(n.nodeId) || reached.has(n.nodeId) || n.nodeType === 'start') s = 'done'
    else if (n.nodeType === 'end' && finished) s = 'done'
    return { ...n, _state: s }
  })
}

function safeParseJson(json: any): any {
  if (!json) return null
  if (typeof json === 'object') return json
  try {
    return JSON.parse(json)
  } catch {
    return null
  }
}

function formatValue(v: any): string {
  if (v === null || v === undefined) return '-'
  if (typeof v === 'string') return v
  if (typeof v === 'number' || typeof v === 'boolean') return String(v)
  if (Array.isArray(v)) {
    if (v.length > 0 && v[0]?.name) return v.map((f: any) => f.name).join(', ')
    return JSON.stringify(v)
  }
  if (typeof v === 'object') {
    const str = JSON.stringify(v)
    return str.length > 80 ? str.substring(0, 80) + '...' : str
  }
  return String(v)
}

function getResultLabel(r?: string): string {
  const map: Record<string, string> = {
    approve: '同意', reject: '驳回', transfer: '转办', return: '退回', countersign: '加签', cc: '抄送'
  }
  return map[r || ''] || r || '-'
}

function getResultTagType(r?: string): any {
  const map: Record<string, any> = {
    approve: 'success', reject: 'danger', transfer: 'warning', return: 'warning'
  }
  return map[r || ''] || 'info'
}
</script>

<style scoped>
.workflow-task-page {
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.page-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 12px 18px;
  border-radius: 10px;
  background: color-mix(in srgb, var(--cw-accent) 12%, var(--cw-surface));
  border: 1px solid color-mix(in srgb, var(--cw-accent) 35%, var(--cw-border));
}

.page-title {
  font-size: 15px;
  font-weight: 600;
  color: var(--cw-text);
}

.page-actions {
  display: flex;
  gap: 10px;
}

.entry-grid {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 10px;
}

.entry-card {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 6px;
  padding: 14px 10px;
  min-height: 82px;
  border-radius: 10px;
  border: 1px solid var(--cw-border);
  background: var(--cw-surface);
  color: var(--cw-text);
  cursor: pointer;
  transition: transform 0.15s, box-shadow 0.15s, border-color 0.15s;
  text-align: center;
}

.entry-card:hover {
  transform: translateY(-2px);
}

.entry-card.active {
  border-color: var(--cw-accent);
  background: color-mix(in srgb, var(--cw-accent) 10%, var(--cw-surface));
  box-shadow: 0 4px 14px rgba(0, 0, 0, 0.08);
}

.entry-name {
  font-size: 13px;
  font-weight: 500;
  color: var(--cw-text);
  opacity: 0.9;
}

.entry-count {
  font-size: 22px;
  font-weight: 600;
  line-height: 1;
  color: var(--cw-accent);
  font-variant-numeric: tabular-nums;
}

.entry-card.done .entry-count {
  color: #10b981;
}

.entry-card.cc .entry-count {
  color: #8b5cf6;
}

.entry-card.notify .entry-count {
  color: #f59e0b;
}

.entry-card.timeout .entry-count {
  color: #f97316;
}

.content-card :deep(.el-card__body) {
  padding: 16px 18px;
}

.approval-form-section {
  margin-bottom: 16px;
  padding: 12px;
  border: 1px solid var(--cw-border);
  border-radius: 6px;
}

.approval-form-title {
  font-size: 13px;
  font-weight: 600;
  margin-bottom: 8px;
  color: var(--cw-text);
}

.pagination-container {
  margin-top: 20px;
  display: flex;
  justify-content: flex-end;
}

:deep(.el-table__row) {
  cursor: pointer;
}

.detail-summary {
  padding: 12px 16px;
  border: 1px solid var(--cw-border);
  border-radius: 8px;
  background: var(--cw-surface);
}

.summary-title-row {
  display: flex;
  align-items: center;
  gap: 10px;
}

.summary-title {
  font-size: 16px;
  font-weight: 600;
  color: var(--cw-text);
  word-break: break-all;
}

.summary-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 6px 22px;
  margin-top: 8px;
}

.meta-item {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  color: var(--cw-text);
}

.meta-label {
  color: var(--cw-control-text);
}

.detail-section {
  margin-top: 14px;
}

.flow-hd {
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.legend {
  display: flex;
  gap: 10px;
  font-weight: 400;
  font-size: 11px;
  color: var(--cw-control-text);
}

.legend-item {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  display: inline-block;
}

.dot-done { background: #22c55e; }
.dot-active { background: #3b82f6; }
.dot-pending { background: #c4c9d1; }

.flow-wrap {
  height: 320px;
  border: 1px solid var(--cw-border);
  border-radius: 8px;
  overflow: hidden;
}

.detail-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 14px;
  align-items: start;
}

.detail-grid .form-hd {
  margin-bottom: 6px;
}

@media (max-width: 900px) {
  .detail-grid {
    grid-template-columns: 1fr;
  }
}

.form-hd {
  font-size: 12px;
  font-weight: 600;
  color: var(--cw-text);
  padding: 4px 8px;
  margin-bottom: 8px;
  border-radius: 4px;
  background: color-mix(in srgb, var(--cw-accent) 8%, var(--cw-surface));
}

.kv-list {
  display: flex;
  flex-direction: column;
}

.kv-item {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 12px;
  padding: 7px 2px;
  border-bottom: 1px solid var(--cw-border);
  font-size: 12px;
}

.kv-item:last-child {
  border-bottom: none;
}

.kv-label {
  flex-shrink: 0;
  color: var(--cw-control-text);
}

.kv-value {
  color: var(--cw-text);
  text-align: right;
  word-break: break-all;
}

.notify-body {
  font-size: 13px;
  line-height: 1.7;
  color: var(--cw-text);
  padding: 4px 2px;
  white-space: pre-wrap;
  word-break: break-word;
}

@media (max-width: 1200px) {
  .entry-grid {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}

@media (max-width: 900px) {
  .entry-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
</style>
