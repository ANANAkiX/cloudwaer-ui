<template>
  <div class="workflow-apply-page">
    <el-card>
      <template #header>
        <div class="card-header">
          <span>流程申请</span>
          <div class="card-actions">
            <el-radio-group v-model="activeTab" @change="onTabChange">
              <el-radio-button value="available">可申请</el-radio-button>
              <el-radio-button value="started">我的申请</el-radio-button>
            </el-radio-group>
          </div>
        </div>
      </template>

      <!-- 可申请流程 -->
      <template v-if="activeTab === 'available'">
        <div class="apply-toolbar">
          <el-input v-model="keyword" placeholder="搜索流程名称 / 标识" clearable style="width: 260px"
            @keyup.enter="onSearch" @clear="onSearch">
            <template #prefix>
              <el-icon><Search /></el-icon>
            </template>
          </el-input>
        </div>
        <div class="apply-body">
          <div class="apply-cats">
            <div v-for="cat in categoryOptions" :key="cat.value" class="apply-cat"
              :class="{ active: categoryFilter === cat.value }" @click="onCategoryChange(cat.value)">
              {{ cat.label }}
            </div>
          </div>
          <div v-loading="loading" class="apply-main">
            <div class="def-grid">
              <div v-for="item in defList" :key="item.id" class="def-card" @click="handleStart(item)">
                <div class="def-card-title">{{ item.defName }}</div>
                <div class="def-card-desc">{{ item.remark || item.defKey }}</div>
                <div class="def-card-meta">
                  <span class="def-cat-tag">{{ getCategoryLabel(item.category) }}</span>
                  <span>v{{ item.version }}</span>
                  <span v-if="lastStartedMap[item.defKey]" class="def-last">
                    上次发起 {{ lastStartedMap[item.defKey] }}
                  </span>
                </div>
              </div>
              <el-empty v-if="defList.length === 0 && !loading" class="def-empty" :image-size="72"
                description="暂无可申请的流程" />
            </div>
            <div class="pagination-container">
              <el-pagination v-model:current-page="defPagination.current" v-model:page-size="defPagination.size"
                :page-sizes="[12, 24, 48]" :total="defPagination.total" layout="total, sizes, prev, pager, next"
                @size-change="loadAvailable" @current-change="loadAvailable" />
            </div>
          </div>
        </div>
      </template>

      <!-- 我的申请 -->
      <template v-else>
        <el-table v-loading="loading" :data="instanceList" border style="width: 100%">
          <el-table-column prop="title" label="流程标题" min-width="180" show-overflow-tooltip />
          <el-table-column prop="defName" label="流程名称" min-width="140" />
          <el-table-column prop="statusDesc" label="状态" width="90" align="center">
            <template #default="{ row }">
              <el-tag :type="getStatusType(row.instStatus)" size="small">{{ row.statusDesc }}</el-tag>
            </template>
          </el-table-column>
          <el-table-column prop="startTime" label="发起时间" width="160" align="center">
            <template #default="{ row }">{{ formatTime(row.startTime) }}</template>
          </el-table-column>
          <el-table-column label="操作" width="100" align="center">
            <template #default="{ row }">
              <el-button link type="primary" @click="handleView(row)">查看</el-button>
              <el-button v-if="row.instStatus === 3 || row.instStatus === 6" link type="warning"
                @click="handleRestart(row)">重新发起</el-button>
            </template>
          </el-table-column>
        </el-table>
        <div class="pagination-container">
          <el-pagination v-model:current-page="pagination.current" v-model:page-size="pagination.size"
            :page-sizes="[10, 20, 50]" :total="pagination.total" layout="total, sizes, prev, pager, next, jumper"
            @size-change="loadData" @current-change="loadData" />
        </div>
      </template>
    </el-card>

    <!-- 详情抽屉 -->
    <el-drawer v-model="detailVisible" title="流程详情" size="60%">
      <template v-if="detailInstance">
        <el-descriptions :column="2" border size="small">
          <el-descriptions-item label="流程标题">{{ detailInstance.title }}</el-descriptions-item>
          <el-descriptions-item label="流程名称">{{ detailInstance.defName }}</el-descriptions-item>
          <el-descriptions-item label="状态">
            <el-tag :type="getStatusType(detailInstance.instStatus)" size="small">{{ detailInstance.statusDesc }}</el-tag>
          </el-descriptions-item>
          <el-descriptions-item label="发起时间">{{ formatTime(detailInstance.startTime) }}</el-descriptions-item>
        </el-descriptions>
        <div style="margin-top: 16px; display: flex; gap: 10px">
          <el-button v-if="detailInstance.instStatus === 0" size="small" type="warning" @click="handleSuspend(detailInstance)">挂起</el-button>
          <el-button v-if="detailInstance.instStatus === 0" size="small" type="danger" @click="handleCancel(detailInstance)">取消</el-button>
          <el-button size="small" type="danger" plain @click="handleDelete(detailInstance)">删除</el-button>
        </div>
      </template>
    </el-drawer>

    <!-- 启动流程弹窗 -->
    <el-dialog v-model="startVisible" :title="`发起流程 - ${currentDef?.defName || ''}`" width="550px">
      <el-form :model="startForm" label-width="90px">
        <el-form-item label="流程标题" required>
          <el-input v-model="startForm.title" placeholder="请输入流程标题" />
        </el-form-item>
        <el-form-item label="优先级">
          <el-select v-model="startForm.priority" style="width: 100%">
            <el-option label="低" value="low" />
            <el-option label="普通" value="normal" />
            <el-option label="高" value="high" />
            <el-option label="紧急" value="urgent" />
          </el-select>
        </el-form-item>
        <el-form-item label="业务键">
          <el-input v-model="startForm.businessKey" placeholder="可选，关联业务标识" />
        </el-form-item>
        <template v-if="formFields.length > 0">
          <el-divider content-position="left">表单信息</el-divider>
          <FormRenderer ref="formRendererRef" :fields="formFields" v-model="startForm.formData" />
        </template>
      </el-form>
      <template #footer>
        <el-button @click="startVisible = false">取消</el-button>
        <el-button type="primary" :loading="submitting" @click="submitStart">提交</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { ref, reactive, computed, onMounted } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { Search } from '@element-plus/icons-vue'
import FormRenderer from '@/components/workflow/FormRenderer.vue'
import type { FormField } from '@/components/workflow/FormRenderer.vue'
import { useDict } from '@/utils/dict'
import {
  getStartableDefs,
  getStartedInstances,
  startWorkflow,
  getWorkflowFormDetail,
  restartWorkflowInstance,
  type WorkflowDef,
  type WorkflowInstance
} from '@/api/workflow'

const activeTab = ref<'available' | 'started'>('available')
const loading = ref(false)
const submitting = ref(false)

const defList = ref<WorkflowDef[]>([])
const instanceList = ref<WorkflowInstance[]>([])
const pagination = reactive({ current: 1, size: 10, total: 0 })
const defPagination = reactive({ current: 1, size: 12, total: 0 })

const categoryFilter = ref('all')
const keyword = ref('')
const { dicts } = useDict(['workflow_def_category'])

const categoryOptions = computed(() => [
  { value: 'all', label: '全部' },
  ...(dicts.value.workflow_def_category || []).map(d => ({ value: d.value, label: d.label }))
])

// defKey → 最近一次发起时间，用于卡片上标出「上次发起」
const lastStartedMap = ref<Record<string, string>>({})

const startVisible = ref(false)
const detailVisible = ref(false)
const detailInstance = ref<WorkflowInstance | null>(null)
const currentDef = ref<WorkflowDef | null>(null)
const formFields = ref<FormField[]>([])
const formRendererRef = ref()
const startForm = reactive({
  title: '',
  priority: 'normal',
  businessKey: '',
  formData: {} as Record<string, any>
})

onMounted(() => {
  loadData()
  loadLastStarted()
})

function onTabChange() {
  pagination.current = 1
  defPagination.current = 1
  loadData()
}

async function loadData() {
  if (activeTab.value === 'available') {
    await loadAvailable()
    return
  }
  loading.value = true
  try {
    const res: any = await getStartedInstances({
      current: pagination.current,
      size: pagination.size
    })
    instanceList.value = res?.records || []
    pagination.total = res?.total || 0
  } finally {
    loading.value = false
  }
}

async function loadAvailable() {
  loading.value = true
  try {
    const res: any = await getStartableDefs({
      current: defPagination.current,
      size: defPagination.size,
      category: categoryFilter.value === 'all' ? undefined : categoryFilter.value,
      keyword: keyword.value.trim() || undefined
    })
    defList.value = res?.records || []
    defPagination.total = res?.total || 0
  } finally {
    loading.value = false
  }
}

async function loadLastStarted() {
  try {
    const res: any = await getStartedInstances({ current: 1, size: 50 })
    const map: Record<string, string> = {}
    for (const inst of res?.records || []) {
      if (inst.defKey && !map[inst.defKey]) {
        map[inst.defKey] = formatTime(inst.startTime)
      }
    }
    lastStartedMap.value = map
  } catch { /* ignore */ }
}

function onSearch() {
  defPagination.current = 1
  loadAvailable()
}

function onCategoryChange(value: string) {
  if (categoryFilter.value === value) return
  categoryFilter.value = value
  defPagination.current = 1
  loadAvailable()
}

function getCategoryLabel(category?: string): string {
  if (!category) return '未分类'
  const item = (dicts.value.workflow_def_category || []).find(d => d.value === category)
  return item?.label || category
}

function formatTime(time?: string): string {
  return time ? time.replace('T', ' ').substring(0, 16) : '-'
}

function getStatusType(status?: number): any {
  const map: Record<number, any> = {
    0: 'primary', 1: 'success', 2: 'warning', 3: 'danger', 4: 'info', 5: 'info', 6: 'warning'
  }
  return map[status || 0] || 'info'
}

async function handleRestart(row: WorkflowInstance) {
  await ElMessageBox.confirm('确认重新发起该流程？', '重新发起', { type: 'warning' })
  await restartWorkflowInstance(row.instanceId as string)
  ElMessage.success('已重新发起')
  await loadData()
}

async function handleStart(def: WorkflowDef) {
  currentDef.value = def
  startForm.title = def.defName
  startForm.priority = 'normal'
  startForm.businessKey = ''
  startForm.formData = {}

  formFields.value = []
  if (def.formId) {
    try {
      const res: any = await getWorkflowFormDetail(def.formId as string | number)
      if (res?.schemaJson) {
        formFields.value = JSON.parse(res.schemaJson)
      }
    } catch { /* ignore */ }
  }

  startVisible.value = true
}

async function submitStart() {
  if (!startForm.title.trim()) {
    ElMessage.warning('请输入流程标题')
    return
  }
  submitting.value = true
  try {
    if (formFields.value.length > 0 && formRendererRef.value) {
      const valid = await formRendererRef.value.validate()
      if (!valid) {
        submitting.value = false
        return
      }
    }

    await startWorkflow({
      defKey: currentDef.value!.defKey,
      title: startForm.title,
      priority: startForm.priority,
      businessKey: startForm.businessKey || undefined,
      formJson: Object.keys(startForm.formData).length > 0 ? JSON.stringify(startForm.formData) : undefined,
      variables: { ...startForm.formData }
    })
    ElMessage.success('流程发起成功')
    startVisible.value = false
    activeTab.value = 'started'
    pagination.current = 1
    loadData()
  } catch (e: any) {
    ElMessage.error(e.message || '发起失败')
  } finally {
    submitting.value = false
  }
}

function handleView(row: WorkflowInstance) {
  detailInstance.value = row
  detailVisible.value = true
}

async function handleSuspend(row: WorkflowInstance) {
  try {
    await ElMessageBox.confirm('确认挂起该流程？', '挂起确认', { type: 'warning' })
    const { suspendWorkflowInstance } = await import('@/api/workflow')
    await suspendWorkflowInstance(row.instanceId)
    ElMessage.success('已挂起')
    loadData()
  } catch { /* ignore */ }
}

async function handleCancel(row: WorkflowInstance) {
  try {
    await ElMessageBox.confirm('确认取消该流程？', '取消确认', { type: 'warning' })
    const { terminateWorkflowInstance } = await import('@/api/workflow')
    await terminateWorkflowInstance(row.instanceId)
    ElMessage.success('已取消')
    loadData()
  } catch { /* ignore */ }
}

async function handleDelete(row: WorkflowInstance) {
  try {
    await ElMessageBox.confirm('确认删除该流程？此操作不可撤销。', '删除确认', { type: 'error' })
    const { deleteWorkflowInstance } = await import('@/api/workflow')
    await deleteWorkflowInstance(row.instanceId)
    ElMessage.success('已删除')
    loadData()
  } catch { /* ignore */ }
}
</script>

<style scoped>
.workflow-apply-page {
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
}

.apply-toolbar {
  display: flex;
  justify-content: flex-end;
  margin-bottom: 12px;
}

.apply-body {
  display: flex;
  gap: 16px;
  min-height: 240px;
}

.apply-cats {
  flex: none;
  width: 132px;
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding-right: 12px;
  border-right: 1px solid var(--border);
}

.apply-cat {
  padding: 8px 10px;
  border-radius: 6px;
  font-size: 13px;
  color: var(--muted);
  cursor: pointer;
  transition: background 0.15s, color 0.15s;
}

.apply-cat:hover {
  background: color-mix(in srgb, var(--ink) 6%, var(--card));
  color: var(--ink);
}

.apply-cat.active {
  background: var(--accent-soft);
  color: var(--accent);
  font-weight: 500;
}

.apply-main {
  flex: 1;
  min-width: 0;
}

.def-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(240px, 1fr));
  align-content: start;
  gap: 12px;
  min-height: 200px;
}

/* 空态与卡片共用同一块区域，避免「无数据反而更高」的高度跳变 */
.def-empty {
  grid-column: 1 / -1;
  align-self: center;
  padding: 0;
}

.def-empty :deep(.el-empty__description) {
  margin-top: 8px;
}

.def-card {
  padding: 14px 16px;
  border: 1px solid var(--border);
  border-radius: 8px;
  cursor: pointer;
  background: var(--card);
  transition: border-color 0.15s, box-shadow 0.15s, transform 0.15s;
}

.def-card:hover {
  border-color: var(--accent);
  box-shadow: 0 2px 10px color-mix(in srgb, var(--accent) 18%, transparent);
  transform: translateY(-2px);
}

.def-card-title {
  font-size: 14px;
  font-weight: 600;
  color: var(--ink);
  margin-bottom: 6px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.def-card-desc {
  font-size: 12px;
  color: var(--muted);
  margin-bottom: 10px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.def-card-meta {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 11px;
  color: var(--muted);
}

.def-cat-tag {
  padding: 1px 6px;
  border-radius: 4px;
  background: color-mix(in srgb, var(--accent) 12%, transparent);
  color: var(--accent);
  flex: none;
}

.def-last {
  margin-left: auto;
  flex: none;
}

.pagination-container {
  margin-top: 20px;
  display: flex;
  justify-content: flex-end;
}
</style>
