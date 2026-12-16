<template>
  <div class="sentinel-page">
    <el-card>
      <template #header>
        <div class="card-header">
          <span>机器列表</span>
          <div class="card-actions">
            <el-select v-model="currentApp" placeholder="选择应用" style="width: 220px" @change="loadMachines">
              <el-option v-for="a in apps" :key="a" :label="a" :value="a" />
            </el-select>
            <el-button type="primary" @click="loadApps">刷新</el-button>
          </div>
        </div>
      </template>

      <el-table v-loading="loading" :data="machines" border style="width: 100%"
        empty-text="暂无机器">
        <el-table-column prop="hostname" label="主机名" min-width="140" show-overflow-tooltip />
        <el-table-column prop="ip" label="IP" width="140" />
        <el-table-column prop="port" label="端口" width="90" align="center" />
        <el-table-column label="心跳状态" width="110" align="center">
          <template #default="{ row }">
            <el-tag :type="row.healthy ? 'success' : 'danger'" size="small">
              {{ row.healthy ? '健康' : '离线' }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="version" label="客户端版本" width="110" align="center" />
        <el-table-column label="最后心跳" width="180" align="center">
          <template #default="{ row }">{{ formatTime(row.lastHeartbeat) }}</template>
        </el-table-column>
        <el-table-column label="操作" width="120" fixed="right">
          <template #default="{ row }">
            <el-button v-if="canRemove" link type="danger" @click="handleRemove(row)">移除</el-button>
          </template>
        </el-table-column>
      </el-table>
    </el-card>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { listApps, listMachines, removeMachine, type SentinelMachine } from '@/api/sentinel'
import { checkButtonPermission } from '@/utils/permission'

const apps = ref<string[]>([])
const currentApp = ref('')
const machines = ref<SentinelMachine[]>([])
const loading = ref(false)

const canRemove = computed(() => checkButtonPermission('sentinelMachine', 'sentinel:machine:remove'))

const formatTime = (ts?: number) => {
  if (!ts) return '-'
  return new Date(ts).toLocaleString('zh-CN', { hour12: false })
}

const loadApps = async () => {
  try {
    apps.value = (await listApps()) || []
    if (!currentApp.value && apps.value.length) {
      currentApp.value = apps.value[0]
      await loadMachines()
    }
  } catch {
    apps.value = []
  }
}

const loadMachines = async () => {
  if (!currentApp.value) {
    machines.value = []
    return
  }
  loading.value = true
  try {
    const data = await listMachines(currentApp.value)
    machines.value = data?.machines || []
  } finally {
    loading.value = false
  }
}

const handleRemove = async (row: SentinelMachine) => {
  await ElMessageBox.confirm(`确认移除机器 ${row.ip}:${row.port}？移除后需等下次心跳自动恢复。`, '移除确认', {
    type: 'warning'
  })
  await removeMachine(currentApp.value, row.ip, row.port)
  ElMessage.success('已移除')
  await loadMachines()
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
