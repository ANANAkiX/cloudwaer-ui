<template>
  <div class="workflow-definition-page">
    <el-card>
      <template #header>
        <div class="card-header">
          <span>模型设计</span>
          <div class="card-actions">
            <el-input v-model="keyword" placeholder="搜索流程名称/标识" clearable style="width: 220px"
              @keyup.enter="loadData" @clear="loadData" />
            <DictSelect v-model="categoryFilter" type="workflow_def_category" placeholder="分类"
              style="width: 120px" @change="loadData" />
            <el-button type="primary" @click="loadData">搜索</el-button>
            <el-button type="warning" plain :disabled="selectedRows.length === 0" @click="handleBatchOffline">
              批量下线<span v-if="selectedRows.length">（{{ selectedRows.length }}）</span>
            </el-button>
            <el-button type="danger" plain :disabled="selectedRows.length === 0" @click="handleBatchDelete">
              批量删除<span v-if="selectedRows.length">（{{ selectedRows.length }}）</span>
            </el-button>
            <el-button type="primary" @click="handleCreate">
              <el-icon><Plus /></el-icon> 设计模型
            </el-button>
          </div>
        </div>
      </template>

      <el-table v-loading="loading" :data="tableData" border style="width: 100%"
        @selection-change="onSelectionChange">
        <el-table-column type="selection" width="48" align="center" />
        <el-table-column prop="defKey" label="流程标识" min-width="120" show-overflow-tooltip />
        <el-table-column prop="defName" label="流程名称" min-width="160" show-overflow-tooltip />
        <el-table-column prop="category" label="分类" width="100" align="center">
          <template #default="{ row }">{{ getDictLabel(dicts.workflow_def_category, row.category) }}</template>
        </el-table-column>
        <el-table-column prop="version" label="版本" width="70" align="center">
          <template #default="{ row }">{{ row.defStatus === 0 ? '-' : `v${row.version}` }}</template>
        </el-table-column>
        <el-table-column prop="defStatus" label="状态" width="100" align="center">
          <template #default="{ row }">
            <el-tag :type="getStatusType(row.defStatus)" size="small">{{ getStatusLabel(row.defStatus) }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="endTime" label="到期时间" width="160" align="center">
          <template #default="{ row }">{{ formatTime(row.endTime) }}</template>
        </el-table-column>
        <el-table-column prop="updateTime" label="更新时间" width="160" align="center">
          <template #default="{ row }">{{ formatTime(row.updateTime) }}</template>
        </el-table-column>
        <el-table-column label="操作" width="330" fixed="right">
          <template #default="{ row }">
            <el-button link type="primary" @click="handleEdit(row)">设计</el-button>
            <el-button v-if="row.draftCount > 0" link type="warning" @click="openDrafts(row)">
              草稿<span v-if="row.draftCount">({{ row.draftCount }})</span>
            </el-button>
            <el-button v-if="row.defStatus === 0" link type="success" @click="handlePublish(row)">发布</el-button>
            <el-button v-if="row.defStatus === 1" link type="warning" @click="handleOffline(row)">下线</el-button>
            <el-button link type="info" @click="handleHistory(row)">历史</el-button>
            <el-button v-if="row.defStatus !== 1" link type="danger" @click="handleDelete(row)">删除</el-button>
          </template>
        </el-table-column>
      </el-table>

      <div class="pagination-container">
        <el-pagination v-model:current-page="pagination.current" v-model:page-size="pagination.size"
          :page-sizes="[10, 20, 50]" :total="pagination.total" layout="total, sizes, prev, pager, next, jumper"
          @size-change="loadData" @current-change="loadData" />
      </div>
    </el-card>

    <!-- 设计器悬浮窗 -->
    <el-dialog
      v-model="designerVisible"
      :title="designerReadOnly ? '查看模型' : (designerDefId ? '编辑模型' : '新建模型')"
      width="1500px"
      top="2vh"
      :close-on-click-modal="false"
      destroy-on-close
      @close="onDesignerClose"
    >
      <div class="designer-dialog-body">
        <WorkflowDesigner :def-id="designerDefId" :read-only="designerReadOnly" embedded
          @close="onDesignerClose" />
      </div>
    </el-dialog>

    <!-- 草稿抽屉 -->
    <el-drawer v-model="draftVisible" :title="`草稿列表 - ${draftRow?.defName || ''}`" size="700px">
      <div class="history-tip">草稿未发布、不占版本号；发布后才会替换当前已发布模型</div>
      <el-table :data="draftList" border size="small" v-loading="draftLoading">
        <el-table-column prop="source" label="来源" width="90" align="center">
          <template #default="{ row }">
            <el-tag :type="getSourceTagType(row.source)" size="small">{{ getSourceLabel(row.source) }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="defName" label="名称" min-width="110" show-overflow-tooltip />
        <el-table-column label="状态" width="80" align="center">
          <template #default="{ row }">
            <el-tag :type="getStatusType(row.defStatus)" size="small">{{ getStatusLabel(row.defStatus) }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column label="更新时间" width="145" align="center">
          <template #default="{ row }">{{ formatTime(row.updateTime) }}</template>
        </el-table-column>
        <el-table-column label="操作" width="165" align="center">
          <template #default="{ row }">
            <el-button link type="primary" size="small" @click="handleEdit(row)">编辑</el-button>
            <el-button link type="success" size="small" @click="handlePublish(row)">发布</el-button>
            <el-button link type="danger" size="small" @click="handleDeleteDraft(row)">删除</el-button>
          </template>
        </el-table-column>
        <template #empty>
          <span>暂无草稿</span>
        </template>
      </el-table>
    </el-drawer>

    <!-- 历史版本抽屉：只看已发布后下架的（已归档 / 已下线） -->
    <el-drawer v-model="historyVisible" title="历史版本" size="640px">
      <div class="history-tip">仅显示已发布后下架的版本，未发布草稿请在列表「草稿」中查看</div>
      <el-table :data="historyList" border size="small" v-loading="historyLoading">
        <el-table-column prop="version" label="版本" width="60" align="center">
          <template #default="{ row }">v{{ row.version }}</template>
        </el-table-column>
        <el-table-column prop="defStatus" label="状态" width="80" align="center">
          <template #default="{ row }">
            <el-tag :type="getStatusType(row.defStatus)" size="small">{{ getStatusLabel(row.defStatus) }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="source" label="来源" width="85" align="center">
          <template #default="{ row }">
            <el-tag :type="getSourceTagType(row.source)" size="small">{{ getSourceLabel(row.source) }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="updateTime" label="下架时间" min-width="130">
          <template #default="{ row }">{{ formatTime(row.updateTime) }}</template>
        </el-table-column>
        <el-table-column label="操作" width="175">
          <template #default="{ row }">
            <el-button link type="primary" size="small" @click="handleViewHistory(row)">查看</el-button>
            <el-button link type="warning" size="small" @click="handleRollback(row)">恢复</el-button>
            <el-button link type="danger" size="small" @click="handleDeleteVersion(row)">删除</el-button>
          </template>
        </el-table-column>
        <template #empty>
          <span>暂无历史版本</span>
        </template>
      </el-table>
    </el-drawer>
  </div>
</template>

<script setup lang="ts">
import { ref, reactive, onMounted } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { Plus } from '@element-plus/icons-vue'
import WorkflowDesigner from '@/views/workflow/WorkflowDesigner.vue'
import DictSelect from '@/components/DictSelect.vue'
import { useDict } from '@/utils/dict'
import {
  getWorkflowDefs,
  publishWorkflowDef,
  offlineWorkflowDef,
  deleteWorkflowDef,
  getWorkflowDefHistory,
  getWorkflowDefDrafts,
  batchOfflineDefs,
  batchDeleteDefs,
  rollbackWorkflowDef,
  type WorkflowDef
} from '@/api/workflow'

const loading = ref(false)
const tableData = ref<WorkflowDef[]>([])
const keyword = ref('')
const categoryFilter = ref('')
const pagination = reactive({ current: 1, size: 10, total: 0 })

// 历史抽屉（只含已发布后下架的版本）
const historyVisible = ref(false)
const historyList = ref<WorkflowDef[]>([])
const historyLoading = ref(false)

// 草稿抽屉
const draftVisible = ref(false)
const draftRow = ref<WorkflowDef | null>(null)
const draftList = ref<WorkflowDef[]>([])
const draftLoading = ref(false)

onMounted(() => loadData())

async function loadData() {
  loading.value = true
  try {
    const res: any = await getWorkflowDefs({
      current: pagination.current,
      size: pagination.size,
      keyword: keyword.value || undefined,
      category: categoryFilter.value || undefined
    })
    tableData.value = res?.records || []
    pagination.total = res?.total || 0
  } finally {
    loading.value = false
  }
}

const { dicts } = useDict(['workflow_def_category'])

function getDictLabel(list: any[] | undefined, value: any): string {
  if (!list || value === undefined || value === null) return String(value ?? '-')
  const item = list.find(d => String(d.value) === String(value))
  return item ? item.label : String(value)
}

function formatTime(time?: string): string {
  return time ? time.replace('T', ' ').substring(0, 16) : '-'
}

function getStatusType(status?: number): any {
  const map: Record<number, any> = { 0: 'info', 1: 'success', 2: 'warning', 3: 'danger' }
  return map[status || 0] || 'info'
}

function getStatusLabel(status?: number): string {
  const map: Record<number, string> = { 0: '草稿', 1: '已发布', 2: '已归档', 3: '已下线' }
  return map[status || 0] || '未知'
}

// 设计器弹窗
const designerVisible = ref(false)
const designerDefId = ref<string | number | null>(null)
// 历史版本「查看」用的只读模式
const designerReadOnly = ref(false)

function handleCreate() {
  designerDefId.value = null
  designerReadOnly.value = false
  designerVisible.value = true
}

function handleEdit(row: WorkflowDef) {
  designerDefId.value = row.id as string | number
  designerReadOnly.value = false
  designerVisible.value = true
}

// 历史版本只读查看
function handleViewHistory(row: WorkflowDef) {
  designerDefId.value = row.id as string | number
  designerReadOnly.value = true
  designerVisible.value = true
}

function onDesignerClose(saved?: boolean) {
  designerVisible.value = false
  if (saved) {
    loadData()
  }
}

async function handlePublish(row: WorkflowDef) {
  try {
    await ElMessageBox.confirm(`确认发布「${row.defName}」？`, '发布确认', { type: 'warning' })
    await publishWorkflowDef(row.id as string | number)
    ElMessage.success('发布成功')
    loadData()
  } catch { /* ignore */ }
}

async function handleOffline(row: WorkflowDef) {
  try {
    await ElMessageBox.confirm(`确认下线「${row.defName}」？下线后不可再发起。`, '下线确认', { type: 'warning' })
    await offlineWorkflowDef(row.id as string | number)
    ElMessage.success('已下线')
    loadData()
  } catch { /* ignore */ }
}

async function handleDelete(row: WorkflowDef) {
  try {
    await ElMessageBox.confirm(`确认删除「${row.defName}」？此操作不可撤销。`, '删除确认', { type: 'error' })
    await deleteWorkflowDef(row.id as string | number)
    ElMessage.success('删除成功')
    loadData()
  } catch { /* ignore */ }
}

// 批量处理
const selectedRows = ref<WorkflowDef[]>([])

function onSelectionChange(rows: WorkflowDef[]) {
  selectedRows.value = rows
}

async function handleBatchOffline() {
  const targets = selectedRows.value.filter(r => r.defStatus === 1)
  const skipped = selectedRows.value.length - targets.length
  if (!targets.length) {
    ElMessage.warning('请勾选已发布的模型（仅已发布可下线）')
    return
  }
  try {
    await ElMessageBox.confirm(
      `确认下线选中的 ${targets.length} 个已发布模型？${skipped > 0 ? `（跳过 ${skipped} 个非发布状态）` : ''}`,
      '批量下线', { type: 'warning' })
  } catch { return }
  const ids = targets.map(r => r.id as string | number)
  let res: any
  try {
    res = await batchOfflineDefs(ids)
  } catch {
    // 批量接口不可用时回退单条循环
    const results = await Promise.allSettled(ids.map(id => offlineWorkflowDef(id)))
    res = {
      success: results.filter(r => r.status === 'fulfilled').length,
      failed: results.filter(r => r.status !== 'fulfilled').length,
      skipped
    }
  }
  selectedRows.value = []
  loadData()
  const ok = res?.success ?? 0
  const fail = res?.failed ?? 0
  const skip = res?.skipped ?? 0
  if (fail === 0) {
    ElMessage.success(`已下线 ${ok} 个模型${skip > 0 ? `，跳过 ${skip} 个` : ''}`)
  } else {
    ElMessage.warning(`批量下线完成：成功 ${ok} / 失败 ${fail}${skip > 0 ? ` / 跳过 ${skip}` : ''}`)
  }
}

async function handleBatchDelete() {
  const targets = selectedRows.value.filter(r => r.defStatus !== 1)
  const skipped = selectedRows.value.length - targets.length
  if (!targets.length) {
    ElMessage.warning('请勾选非发布状态的模型（已发布请先下线）')
    return
  }
  try {
    await ElMessageBox.confirm(
      `确认删除选中的 ${targets.length} 个模型？此操作不可撤销。${skipped > 0 ? `（跳过 ${skipped} 个已发布模型）` : ''}`,
      '批量删除', { type: 'error' })
  } catch { return }
  const ids = targets.map(r => r.id as string | number)
  let res: any
  try {
    res = await batchDeleteDefs(ids)
  } catch {
    // 批量接口不可用时回退单条循环
    const results = await Promise.allSettled(ids.map(id => deleteWorkflowDef(id)))
    res = {
      success: results.filter(r => r.status === 'fulfilled').length,
      failed: results.filter(r => r.status !== 'fulfilled').length,
      skipped
    }
  }
  selectedRows.value = []
  loadData()
  const ok = res?.success ?? 0
  const fail = res?.failed ?? 0
  const skip = res?.skipped ?? 0
  if (fail === 0) {
    ElMessage.success(`已删除 ${ok} 个模型${skip > 0 ? `，跳过 ${skip} 个` : ''}`)
  } else {
    ElMessage.warning(`批量删除完成：成功 ${ok} / 失败 ${fail}${skip > 0 ? ` / 跳过 ${skip}` : ''}`)
  }
}

// 历史版本：只含已发布后下架的（已归档 / 已下线）
async function handleHistory(row: WorkflowDef) {
  historyVisible.value = true
  await loadHistory(row.defKey)
}

async function loadHistory(defKey: string) {
  historyLoading.value = true
  try {
    const res: any = await getWorkflowDefHistory(defKey)
    // 请求层已解包 Result.data，这里直接就是数组
    historyList.value = Array.isArray(res) ? res : (res?.data || [])
  } catch {
    ElMessage.error('加载历史版本失败')
  } finally {
    historyLoading.value = false
  }
}

// 恢复历史 → 追加一条新草稿（来源：历史），历史行保持不动
async function handleRollback(row: WorkflowDef) {
  try {
    await ElMessageBox.confirm(
      `确认将 v${row.version} 恢复为一条新草稿？历史版本保持不变，恢复后在「草稿」中编辑并发布。`,
      '恢复版本', { type: 'warning' })
    await rollbackWorkflowDef(row.id as string | number)
    ElMessage.success('已追加一条新草稿（来源：历史），发布后才会生效')
    historyVisible.value = false
    loadData()
  } catch { /* ignore */ }
}

// 删除历史中的单个版本（发布版不可删）
async function handleDeleteVersion(row: WorkflowDef) {
  try {
    await ElMessageBox.confirm(`确认删除 v${row.version}？此操作不可撤销。`, '删除版本', { type: 'error' })
    await deleteWorkflowDef(row.id as string | number)
    ElMessage.success('已删除该版本')
    const defKey = historyList.value[0]?.defKey
    if (defKey) {
      await loadHistory(defKey)
    }
    loadData()
  } catch { /* ignore */ }
}

// ===== 草稿 =====

async function loadDrafts(defKey: string) {
  draftLoading.value = true
  try {
    const res: any = await getWorkflowDefDrafts(defKey)
    draftList.value = Array.isArray(res) ? res : (res?.data || [])
  } catch {
    draftList.value = []
  } finally {
    draftLoading.value = false
  }
}

// 操作栏「草稿(n)」：打开该流程的草稿抽屉
async function openDrafts(row: WorkflowDef) {
  draftRow.value = row
  draftVisible.value = true
  await loadDrafts(row.defKey)
}

async function handleDeleteDraft(row: WorkflowDef) {
  try {
    await ElMessageBox.confirm(`确认删除草稿「${row.defName}」？此操作不可撤销。`, '删除草稿', { type: 'error' })
    await deleteWorkflowDef(row.id as string | number)
    ElMessage.success('草稿已删除')
    if (draftRow.value?.defKey) {
      await loadDrafts(draftRow.value.defKey)
    }
    loadData()
  } catch { /* ignore */ }
}

function getSourceLabel(source?: string): string {
  const map: Record<string, string> = { new: '新建', modified: '新修改', history: '历史' }
  return map[source || 'new'] || '新建'
}

function getSourceTagType(source?: string): any {
  const map: Record<string, any> = { new: 'info', modified: 'warning', history: 'primary' }
  return map[source || 'new'] || 'info'
}
</script>

<style scoped>
.workflow-definition-page {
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

.history-tip {
  margin-bottom: 12px;
  font-size: 12px;
  color: var(--muted);
}

.designer-dialog-body {
  height: 1050px;
  overflow: hidden;
  border-radius: 8px;
}

.designer-dialog-body :deep(.workflow-designer-page) {
  padding: 0;
  height: 100%;
  display: flex;
  flex-direction: column;
}

.designer-dialog-body :deep(.el-card) {
  height: 100%;
  display: flex;
  flex-direction: column;
  border: none;
  box-shadow: none;
}

.designer-dialog-body :deep(.el-card__body) {
  flex: 1;
  overflow: hidden;
  padding: 12px;
}

.designer-dialog-body :deep(.designer-layout) {
  height: calc(100vh - 300px);
  min-height: 800px;
}
</style>
