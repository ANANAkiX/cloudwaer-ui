<template>
  <div class="sentinel-page">
    <el-card>
      <template #header>
        <div class="card-header">
          <span>热点规则</span>
          <div class="card-actions">
            <el-select v-model="currentApp" placeholder="选择应用" style="width: 200px" @change="onAppChange">
              <el-option v-for="a in apps" :key="a" :label="a" :value="a" />
            </el-select>
            <el-select v-model="currentMachine" placeholder="选择机器" style="width: 180px" @change="loadData">
              <el-option v-for="m in machines" :key="`${m.ip}:${m.port}`" :label="`${m.ip}:${m.port}`"
                :value="`${m.ip}:${m.port}`" />
            </el-select>
            <el-button type="primary" @click="loadData">刷新</el-button>
            <el-button v-if="canAdd" type="primary" @click="handleAdd">
              <el-icon>
                <Plus />
              </el-icon> 新增规则
            </el-button>
          </div>
        </div>
      </template>

      <el-table v-loading="loading" :data="tableData" border style="width: 100%"
        empty-text="暂无规则">
        <el-table-column label="资源名" min-width="180" show-overflow-tooltip>
          <template #default="{ row }">{{ row.resource || row.rule?.resource }}</template>
        </el-table-column>
        <el-table-column label="参数索引" width="90" align="center">
          <template #default="{ row }">{{ row.paramIdx ?? row.rule?.paramIdx }}</template>
        </el-table-column>
        <el-table-column label="阈值类型" width="90" align="center">
          <template #default="{ row }">{{ (row.rule?.grade ?? 1) === 1 ? 'QPS' : '线程数' }}</template>
        </el-table-column>
        <el-table-column label="单机阈值" width="90" align="center">
          <template #default="{ row }">{{ row.count ?? row.rule?.count }}</template>
        </el-table-column>
        <el-table-column label="统计窗口(秒)" width="110" align="center">
          <template #default="{ row }">{{ row.durationInSec ?? row.rule?.durationInSec ?? 1 }}</template>
        </el-table-column>
        <el-table-column label="突发容量" width="90" align="center">
          <template #default="{ row }">{{ row.rule?.burstCount ?? 0 }}</template>
        </el-table-column>
        <el-table-column label="操作" width="140" fixed="right">
          <template #default="{ row }">
            <el-button v-if="canEdit" link type="primary" @click="handleEdit(row)">编辑</el-button>
            <el-button v-if="canDelete" link type="danger" @click="handleDelete(row)">删除</el-button>
          </template>
        </el-table-column>
      </el-table>
    </el-card>

    <el-dialog v-model="dialogVisible" :title="dialogTitle" width="560px" @close="resetForm">
      <el-form :model="form" label-width="120px">
        <el-form-item label="资源名" required>
          <el-input v-model="form.resource" placeholder="需与埋点资源名一致" />
        </el-form-item>
        <el-form-item label="参数索引" required>
          <el-input-number v-model="form.paramIdx" :min="0" style="width: 180px" />
        </el-form-item>
        <el-form-item label="阈值类型">
          <el-radio-group v-model="form.grade">
            <el-radio :value="1">QPS</el-radio>
            <el-radio :value="0">线程数</el-radio>
          </el-radio-group>
        </el-form-item>
        <el-form-item label="单机阈值" required>
          <el-input-number v-model="form.count" :min="0" :step="1" style="width: 180px" />
        </el-form-item>
        <el-form-item label="统计窗口(秒)">
          <el-input-number v-model="form.durationInSec" :min="1" style="width: 180px" />
        </el-form-item>
        <el-form-item label="突发容量">
          <el-input-number v-model="form.burstCount" :min="0" style="width: 180px" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="dialogVisible = false">取消</el-button>
        <el-button type="primary" :loading="saving" @click="handleSave">保存</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { Plus } from '@element-plus/icons-vue'
import {
  listApps, listMachines, listHotspotRules, addHotspotRule, updateHotspotRule, deleteHotspotRule,
  type HotspotRule, type HotspotRuleInner, type SentinelMachine
} from '@/api/sentinel'
import { checkButtonPermission } from '@/utils/permission'

const apps = ref<string[]>([])
const currentApp = ref('')
const machines = ref<SentinelMachine[]>([])
const currentMachine = ref('')
const tableData = ref<HotspotRule[]>([])
const loading = ref(false)
const saving = ref(false)
const dialogVisible = ref(false)
const dialogTitle = ref('新增热点规则')

/** 编辑表单（扁平）；保存时组装为 rule 包装结构 */
const emptyForm = (): HotspotRuleInner & { id?: number } => ({
  id: undefined,
  resource: '',
  paramIdx: 0,
  grade: 1,
  count: 10,
  durationInSec: 1,
  burstCount: 0
})
const form = ref<HotspotRuleInner & { id?: number }>(emptyForm())

const canAdd = computed(() => checkButtonPermission('sentinelHotspot', 'sentinel:hotspot:add'))
const canEdit = computed(() => checkButtonPermission('sentinelHotspot', 'sentinel:hotspot:edit'))
const canDelete = computed(() => checkButtonPermission('sentinelHotspot', 'sentinel:hotspot:delete'))

const splitMachine = () => {
  const [ip, port] = (currentMachine.value || '').split(':')
  return { ip, port: Number(port) }
}

const loadApps = async () => {
  apps.value = (await listApps()) || []
  if (!currentApp.value && apps.value.length) {
    currentApp.value = apps.value[0]
    await onAppChange()
  }
}

const onAppChange = async () => {
  currentMachine.value = ''
  tableData.value = []
  if (!currentApp.value) return
  const data = await listMachines(currentApp.value)
  machines.value = data?.machines || []
  if (machines.value.length) {
    const m = machines.value[0]
    currentMachine.value = `${m.ip}:${m.port}`
    await loadData()
  }
}

const loadData = async () => {
  const { ip, port } = splitMachine()
  if (!currentApp.value || !ip) return
  loading.value = true
  try {
    tableData.value = (await listHotspotRules(currentApp.value, ip, port)) || []
  } finally {
    loading.value = false
  }
}

const handleAdd = () => {
  form.value = emptyForm()
  dialogTitle.value = '新增热点规则'
  dialogVisible.value = true
}

const handleEdit = (row: HotspotRule) => {
  const r = row.rule || {
    resource: row.resource || '',
    paramIdx: row.paramIdx ?? 0,
    grade: 1,
    count: row.count ?? 0,
    durationInSec: row.durationInSec ?? 1,
    burstCount: 0
  }
  form.value = { id: row.id, ...r }
  dialogTitle.value = '编辑热点规则'
  dialogVisible.value = true
}

const handleSave = async () => {
  const { ip, port } = splitMachine()
  if (!form.value.resource) {
    ElMessage.warning('请填写资源名')
    return
  }
  const { id, ...ruleInner } = form.value
  const payload: HotspotRule = {
    id,
    app: currentApp.value,
    ip,
    port,
    rule: ruleInner
  }
  saving.value = true
  try {
    if (id) {
      await updateHotspotRule(payload)
    } else {
      await addHotspotRule(payload)
    }
    ElMessage.success('保存成功，已实时推送客户端')
    dialogVisible.value = false
    await loadData()
  } finally {
    saving.value = false
  }
}

const handleDelete = async (row: HotspotRule) => {
  const name = row.resource || row.rule?.resource
  await ElMessageBox.confirm(`确认删除资源「${name}」的热点规则？`, '删除确认', { type: 'warning' })
  await deleteHotspotRule(row.id!)
  ElMessage.success('已删除')
  await loadData()
}

const resetForm = () => {
  form.value = emptyForm()
}

onMounted(loadApps)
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
</style>
