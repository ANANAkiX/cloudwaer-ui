<template>
  <div class="sentinel-page">
    <el-card>
      <template #header>
        <div class="card-header">
          <span>降级规则</span>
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
        <el-table-column label="熔断策略" width="110" align="center">
          <template #default="{ row }">{{ gradeLabel(row.grade) }}</template>
        </el-table-column>
        <el-table-column label="阈值" width="100" align="center">
          <template #default="{ row }">{{ row.count }}</template>
        </el-table-column>
        <el-table-column label="熔断时长(秒)" width="110" align="center">
          <template #default="{ row }">{{ row.timeWindow }}</template>
        </el-table-column>
        <el-table-column label="最小请求数" width="100" align="center">
          <template #default="{ row }">{{ row.minRequestAmount ?? '-' }}</template>
        </el-table-column>
        <el-table-column label="统计时长(ms)" width="110" align="center">
          <template #default="{ row }">{{ row.statIntervalMs ?? '-' }}</template>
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
          <el-input v-model="form.resource" placeholder="接口路径或 Feign 资源名" />
        </el-form-item>
        <el-form-item label="熔断策略">
          <el-radio-group v-model="form.grade">
            <el-radio :value="0">慢调用比例（RT）</el-radio>
            <el-radio :value="1">异常比例</el-radio>
            <el-radio :value="2">异常数</el-radio>
          </el-radio-group>
        </el-form-item>
        <el-form-item :label="grade === 0 ? 'RT 阈值(ms)' : grade === 1 ? '异常比例' : '异常数'" required>
          <el-input-number v-model="form.count" :min="0" :step="grade === 1 ? 0.1 : 1" style="width: 180px" />
        </el-form-item>
        <el-form-item label="熔断时长(秒)" required>
          <el-input-number v-model="form.timeWindow" :min="1" style="width: 180px" />
        </el-form-item>
        <el-form-item label="最小请求数">
          <el-input-number v-model="form.minRequestAmount" :min="1" style="width: 180px" />
        </el-form-item>
        <el-form-item label="统计时长(ms)">
          <el-input-number v-model="form.statIntervalMs" :min="1000" :step="1000" style="width: 180px" />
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
  listApps, listMachines, listDegradeRules, addDegradeRule, updateDegradeRule, deleteDegradeRule,
  type DegradeRule, type SentinelMachine
} from '@/api/sentinel'
import { checkButtonPermission } from '@/utils/permission'

const apps = ref<string[]>([])
const currentApp = ref('')
const machines = ref<SentinelMachine[]>([])
const currentMachine = ref('')
const tableData = ref<DegradeRule[]>([])
const loading = ref(false)
const saving = ref(false)
const dialogVisible = ref(false)
const dialogTitle = ref('新增降级规则')

const emptyForm = (): DegradeRule => ({
  id: undefined,
  app: currentApp.value,
  ip: '',
  port: 0,
  resource: '',
  grade: 0,
  count: 200,
  timeWindow: 10,
  minRequestAmount: 5,
  statIntervalMs: 1000
})
const form = ref<DegradeRule>(emptyForm())
const grade = computed(() => form.value.grade ?? 0)

const canAdd = computed(() => checkButtonPermission('sentinelDegrade', 'sentinel:degrade:add'))
const canEdit = computed(() => checkButtonPermission('sentinelDegrade', 'sentinel:degrade:edit'))
const canDelete = computed(() => checkButtonPermission('sentinelDegrade', 'sentinel:degrade:delete'))

const gradeLabel = (v?: number) => ({ 0: '慢调用比例', 1: '异常比例', 2: '异常数' })[v ?? 0] || 'RT'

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
    tableData.value = (await listDegradeRules(currentApp.value, ip, port)) || []
  } finally {
    loading.value = false
  }
}

const handleAdd = () => {
  form.value = emptyForm()
  dialogTitle.value = '新增降级规则'
  dialogVisible.value = true
}

const handleEdit = (row: DegradeRule) => {
  form.value = { ...row }
  dialogTitle.value = '编辑降级规则'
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
      await updateDegradeRule(form.value)
    } else {
      await addDegradeRule(form.value)
    }
    ElMessage.success('保存成功，已实时推送客户端')
    dialogVisible.value = false
    await loadData()
  } finally {
    saving.value = false
  }
}

const handleDelete = async (row: DegradeRule) => {
  await ElMessageBox.confirm(`确认删除资源「${row.resource}」的降级规则？`, '删除确认', { type: 'warning' })
  await deleteDegradeRule(row.id!)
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
