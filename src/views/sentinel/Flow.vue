<template>
  <div class="sentinel-page">
    <el-card>
      <template #header>
        <div class="card-header">
          <span>流控规则</span>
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
        <el-table-column prop="resource" label="资源名" min-width="180" show-overflow-tooltip />
        <el-table-column prop="limitApp" label="流控来源" width="100" align="center" />
        <el-table-column label="阈值类型" width="100" align="center">
          <template #default="{ row }">{{ row.grade === 1 ? 'QPS' : '线程数' }}</template>
        </el-table-column>
        <el-table-column prop="count" label="单机阈值" width="100" align="center" />
        <el-table-column label="流控模式" width="100" align="center">
          <template #default="{ row }">{{ strategyLabel(row.strategy) }}</template>
        </el-table-column>
        <el-table-column label="流控效果" width="110" align="center">
          <template #default="{ row }">{{ behaviorLabel(row.controlBehavior) }}</template>
        </el-table-column>
        <el-table-column label="更新时间" width="160" align="center">
          <template #default="{ row }">{{ (row.gmtModified || '').replace('T', ' ').slice(0, 19) }}</template>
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
      <el-form :model="form" label-width="110px">
        <el-form-item label="资源名" required>
          <el-input v-model="form.resource" placeholder="接口路径，如 /auth/public-settings" />
        </el-form-item>
        <el-form-item label="流控来源">
          <el-input v-model="form.limitApp" placeholder="default 表示所有来源" />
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
        <el-form-item label="流控模式">
          <el-radio-group v-model="form.strategy">
            <el-radio :value="0">直接</el-radio>
            <el-radio :value="1">关联</el-radio>
            <el-radio :value="2">链路</el-radio>
          </el-radio-group>
        </el-form-item>
        <el-form-item v-if="form.strategy !== 0" label="关联资源">
          <el-input v-model="form.refResource" placeholder="关联/链路模式下的资源名" />
        </el-form-item>
        <el-form-item label="流控效果">
          <el-radio-group v-model="form.controlBehavior">
            <el-radio :value="0">快速失败</el-radio>
            <el-radio :value="1">Warm Up</el-radio>
            <el-radio :value="2">排队等待</el-radio>
          </el-radio-group>
        </el-form-item>
        <el-form-item v-if="form.controlBehavior === 1" label="预热时长(秒)" required>
          <el-input-number v-model="form.warmUpPeriodSec" :min="1" style="width: 180px" />
        </el-form-item>
        <el-form-item v-if="form.controlBehavior === 2" label="最大排队(ms)" required>
          <el-input-number v-model="form.maxQueueingTimeMs" :min="0" style="width: 180px" />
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
  listApps, listMachines, listFlowRules, addFlowRule, updateFlowRule, deleteFlowRule,
  type FlowRule, type SentinelMachine
} from '@/api/sentinel'
import { checkButtonPermission } from '@/utils/permission'

const apps = ref<string[]>([])
const currentApp = ref('')
const machines = ref<SentinelMachine[]>([])
const currentMachine = ref('')
const tableData = ref<FlowRule[]>([])
const loading = ref(false)
const saving = ref(false)
const dialogVisible = ref(false)
const dialogTitle = ref('新增流控规则')

const emptyForm = (): FlowRule => ({
  id: undefined,
  app: currentApp.value,
  ip: '',
  port: 0,
  resource: '',
  limitApp: 'default',
  grade: 1,
  count: 10,
  strategy: 0,
  refResource: '',
  controlBehavior: 0,
  warmUpPeriodSec: 10,
  maxQueueingTimeMs: 500
})
const form = ref<FlowRule>(emptyForm())

const canAdd = computed(() => checkButtonPermission('sentinelFlow', 'sentinel:flow:add'))
const canEdit = computed(() => checkButtonPermission('sentinelFlow', 'sentinel:flow:edit'))
const canDelete = computed(() => checkButtonPermission('sentinelFlow', 'sentinel:flow:delete'))

const strategyLabel = (v?: number) => ({ 0: '直接', 1: '关联', 2: '链路' })[v ?? 0] || '直接'
const behaviorLabel = (v?: number) => ({ 0: '快速失败', 1: 'Warm Up', 2: '排队等待' })[v ?? 0] || '快速失败'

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
    tableData.value = (await listFlowRules(currentApp.value, ip, port)) || []
  } finally {
    loading.value = false
  }
}

const handleAdd = () => {
  form.value = emptyForm()
  dialogTitle.value = '新增流控规则'
  dialogVisible.value = true
}

const handleEdit = (row: FlowRule) => {
  form.value = { ...row }
  dialogTitle.value = '编辑流控规则'
  dialogVisible.value = true
}

const handleSave = async () => {
  const { ip, port } = splitMachine()
  if (!form.value.resource) {
    ElMessage.warning('请填写资源名')
    return
  }
  form.value.app = currentApp.value
  form.value.ip = ip
  form.value.port = port
  saving.value = true
  try {
    if (form.value.id) {
      await updateFlowRule(form.value)
    } else {
      await addFlowRule(form.value)
    }
    ElMessage.success('保存成功，已实时推送客户端')
    dialogVisible.value = false
    await loadData()
  } finally {
    saving.value = false
  }
}

const handleDelete = async (row: FlowRule) => {
  await ElMessageBox.confirm(`确认删除资源「${row.resource}」的流控规则？`, '删除确认', { type: 'warning' })
  await deleteFlowRule(row.id!)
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
