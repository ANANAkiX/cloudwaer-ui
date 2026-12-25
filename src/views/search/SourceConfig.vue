<script setup lang="ts">
import { ref, onMounted, computed } from 'vue'
import {
  listSearchSources,
  saveSearchSource,
  toggleSearchSource,
  type SearchSource,
  type SearchField
} from '@/api/search'
import { message } from '@/api/request.ts'
import { checkButtonPermission } from '@/utils/permission'
import { Refresh } from '@element-plus/icons-vue'

const canSave = computed(() => checkButtonPermission('searchSource', 'search:source:save'))

const loading = ref(false)
const saving = ref(false)
const tableData = ref<SearchSource[]>([])
const dialogVisible = ref(false)
const editing = ref<SearchSource | null>(null)
const fieldDraft = ref<SearchField[]>([])

const fetchList = async () => {
  loading.value = true
  try {
    const list = await listSearchSources()
    tableData.value = list || []
  }
  finally {
    loading.value = false
  }
}

onMounted(fetchList)

const typeLabel = (t?: string) => {
  if (t === 'action') return '操作'
  if (t === 'list') return '列表'
  if (t === 'detail') return '详情'
  return t || '-'
}

const onToggle = async (row: SearchSource) => {
  if (!canSave.value) return
  const next = row.enabled === 1 ? 0 : 1
  await toggleSearchSource(row.sourceKey, next)
  message.success(next === 1 ? '已启用' : '已停用')
  fetchList()
}

const openFields = (row: SearchSource) => {
  editing.value = { ...row }
  fieldDraft.value = (row.fields || []).map(f => ({ ...f }))
  dialogVisible.value = true
}

const onSaveFields = async () => {
  if (!editing.value) return
  saving.value = true
  try {
    await saveSearchSource({
      source: editing.value,
      fields: fieldDraft.value
    })
    message.success('保存成功')
    dialogVisible.value = false
    fetchList()
  }
  finally {
    saving.value = false
  }
}

const toggleField = (f: SearchField) => {
  f.enabled = f.enabled === 1 ? 0 : 1
}
</script>

<template>
  <div class="search-source-page">
    <el-card>
      <template #header>
        <div class="card-header">
          <span>检索配置</span>
          <div class="card-actions">
            <el-button :icon="Refresh" @click="fetchList">刷新</el-button>
          </div>
        </div>
      </template>

      <el-table v-loading="loading" :data="tableData" border style="width: 100%">
        <el-table-column prop="sourceKey" label="Source Key" min-width="160" />
        <el-table-column prop="module" label="模块" width="100" />
        <el-table-column label="类型" width="80">
          <template #default="{ row }">{{ typeLabel(row.sourceType) }}</template>
        </el-table-column>
        <el-table-column prop="title" label="名称" min-width="120" />
        <el-table-column label="引擎" width="80">
          <template #default="{ row }">
            <el-tag :type="row.engine === 'es' ? 'primary' : 'info'" size="small">
              {{ row.engine === 'es' ? 'ES' : 'LIKE' }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="routePath" label="跳转" min-width="140" show-overflow-tooltip />
        <el-table-column label="启用" width="80">
          <template #default="{ row }">
            <el-tag :type="row.enabled === 1 ? 'success' : 'info'">
              {{ row.enabled === 1 ? '是' : '否' }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="可搜字段" min-width="180">
          <template #default="{ row }">
            <el-tag
              v-for="f in row.fields || []"
              :key="f.fieldKey"
              size="small"
              :type="f.enabled === 1 ? undefined : 'info'"
              style="margin-right: 4px"
            >
              {{ f.label || f.fieldKey }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="操作" width="180" fixed="right">
          <template #default="{ row }">
            <el-button
              v-if="canSave"
              link
              type="primary"
              size="small"
              @click="openFields(row)"
            >
              字段设置
            </el-button>
            <el-button
              v-if="canSave"
              link
              :type="row.enabled === 1 ? 'warning' : 'success'"
              size="small"
              @click="onToggle(row)"
            >
              {{ row.enabled === 1 ? '停用' : '启用' }}
            </el-button>
          </template>
        </el-table-column>
      </el-table>
    </el-card>

    <el-dialog
      v-model="dialogVisible"
      :title="`可检索字段 — ${editing?.title || ''}`"
      width="520px"
      append-to-body
    >
      <div class="engine-row">
        <span class="engine-label">检索引擎</span>
        <el-select v-model="editing.engine" style="width: 180px">
          <el-option label="ES（需定时同步，推荐）" value="es" />
          <el-option label="SQL LIKE（实时，回退）" value="like" />
        </el-select>
      </div>
      <div class="field-list">
        <div
          v-for="f in fieldDraft"
          :key="f.fieldKey"
          class="field-row"
        >
          <div class="field-info">
            <div class="field-label">{{ f.label || f.fieldKey }}</div>
            <div class="field-key">{{ f.fieldKey }}</div>
          </div>
          <el-switch
            :model-value="f.enabled === 1"
            @update:model-value="toggleField(f)"
          />
        </div>
        <div v-if="!fieldDraft.length" class="field-empty">该源暂无字段配置</div>
      </div>
      <template #footer>
        <el-button @click="dialogVisible = false">取消</el-button>
        <el-button type="primary" :loading="saving" :disabled="!canSave" @click="onSaveFields">
          保存
        </el-button>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped>
.search-source-page {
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

.engine-row {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-bottom: 14px;
}

.engine-label {
  font-size: 14px;
  color: var(--ink, #111827);
}

.field-list {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.field-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 10px 12px;
  border: 1px solid var(--border, #e5e7eb);
  border-radius: 8px;
}

.field-label {
  font-size: 14px;
  color: var(--ink, #111827);
  font-weight: 500;
}

.field-key {
  font-size: 12px;
  color: var(--muted, #6b7280);
  margin-top: 2px;
}

.field-empty {
  text-align: center;
  color: var(--muted, #6b7280);
  padding: 24px 0;
  font-size: 13px;
}
</style>
