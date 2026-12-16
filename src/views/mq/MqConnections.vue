<template>
  <div class="mq-page">
    <el-card>
      <template #header>
        <div class="card-header">
          <span>连接与通道</span>
          <div class="card-actions">
            <el-input
              v-model="keyword"
              placeholder="搜索名称 / 用户 / 主机"
              clearable
              style="width: 240px"
              @clear="activeTab === 'connections' ? loadConnections() : loadChannels()"
              @keyup.enter="activeTab === 'connections' ? loadConnections() : loadChannels()"
            >
              <template #prefix><el-icon><Search /></el-icon></template>
            </el-input>
            <el-button type="primary" :loading="loading" @click="refresh">
              <el-icon><Refresh /></el-icon>
              刷新
            </el-button>
          </div>
        </div>
      </template>

      <el-alert v-if="connectError" type="error" :title="connectError" :closable="false" style="margin-bottom: 14px" />

      <el-tabs v-model="activeTab" @tab-change="refresh">
        <!-- 连接 -->
        <el-tab-pane :label="`连接（${connections.length}）`" name="connections">
          <el-table :data="filteredConnections" border v-loading="loading">
            <el-table-column prop="name" label="名称" min-width="240" show-overflow-tooltip>
              <template #default="{ row }"><span class="mono">{{ row.name }}</span></template>
            </el-table-column>
            <el-table-column prop="user" label="用户" width="110" />
            <el-table-column prop="vhost" label="VHost" width="100" show-overflow-tooltip />
            <el-table-column label="协议" width="90" align="center">
              <template #default="{ row }">
                <el-tag size="small" effect="plain" type="info">{{ row.protocol || '-' }}</el-tag>
              </template>
            </el-table-column>
            <el-table-column label="对端" min-width="180" show-overflow-tooltip>
              <template #default="{ row }">
                <span class="mono">{{ row.peer_host }}:{{ row.peer_port }}</span>
              </template>
            </el-table-column>
            <el-table-column prop="channels" label="通道" width="80" align="center" />
            <el-table-column label="状态" width="100" align="center">
              <template #default="{ row }">
                <el-tag :type="row.state === 'running' ? 'success' : 'warning'" size="small">
                  {{ row.state || '-' }}
                </el-tag>
              </template>
            </el-table-column>
            <el-table-column label="SSL" width="70" align="center">
              <template #default="{ row }">
                <el-tag v-if="row.ssl" type="success" size="small" effect="plain">是</el-tag>
                <span v-else>-</span>
              </template>
            </el-table-column>
            <el-table-column label="操作" width="100" fixed="right" align="center">
              <template #default="{ row }">
                <el-button link type="danger" @click="handleCloseConnection(row)">断开</el-button>
              </template>
            </el-table-column>
          </el-table>
          <el-empty v-if="!loading && !filteredConnections.length" description="暂无连接" :image-size="70" />
        </el-tab-pane>

        <!-- 通道 -->
        <el-tab-pane :label="`通道（${channels.length}）`" name="channels">
          <el-table :data="filteredChannels" border v-loading="loading">
            <el-table-column prop="name" label="通道名" min-width="260" show-overflow-tooltip>
              <template #default="{ row }"><span class="mono">{{ row.name }}</span></template>
            </el-table-column>
            <el-table-column prop="connection_name" label="所属连接" min-width="200" show-overflow-tooltip>
              <template #default="{ row }"><span class="mono">{{ row.connection_name }}</span></template>
            </el-table-column>
            <el-table-column prop="user" label="用户" width="110" />
            <el-table-column prop="vhost" label="VHost" width="100" show-overflow-tooltip />
            <el-table-column prop="consumer_count" label="消费者" width="90" align="center" />
            <el-table-column prop="prefetch_count" label="预取" width="80" align="center" />
            <el-table-column prop="messages_unacknowledged" label="未确认" width="100" align="right" />
            <el-table-column label="状态" width="100" align="center">
              <template #default="{ row }">
                <el-tag :type="row.state === 'running' ? 'success' : 'warning'" size="small">
                  {{ row.state || '-' }}
                </el-tag>
              </template>
            </el-table-column>
            <el-table-column label="操作" width="100" fixed="right" align="center">
              <template #default="{ row }">
                <el-button link type="danger" @click="handleCloseChannel(row)">关闭</el-button>
              </template>
            </el-table-column>
          </el-table>
          <el-empty v-if="!loading && !filteredChannels.length" description="暂无通道" :image-size="70" />
        </el-tab-pane>
      </el-tabs>
    </el-card>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { Refresh, Search } from '@element-plus/icons-vue'
import {
  closeChannel,
  closeConnection,
  getChannels,
  getConnections,
  type MqChannel,
  type MqConnection
} from '@/api/mq'

const loading = ref(false)
const connectError = ref('')
const activeTab = ref<'connections' | 'channels'>('connections')
const keyword = ref('')
const connections = ref<MqConnection[]>([])
const channels = ref<MqChannel[]>([])

const filteredConnections = computed(() => {
  const kw = keyword.value.trim().toLowerCase()
  if (!kw) return connections.value
  return connections.value.filter(
    c =>
      c.name?.toLowerCase().includes(kw) ||
      c.user?.toLowerCase().includes(kw) ||
      c.peer_host?.toLowerCase().includes(kw) ||
      c.vhost?.toLowerCase().includes(kw)
  )
})

const filteredChannels = computed(() => {
  const kw = keyword.value.trim().toLowerCase()
  if (!kw) return channels.value
  return channels.value.filter(
    c =>
      c.name?.toLowerCase().includes(kw) ||
      c.connection_name?.toLowerCase().includes(kw) ||
      c.user?.toLowerCase().includes(kw)
  )
})

async function loadConnections() {
  loading.value = true
  try {
    connections.value = (await getConnections()) || []
    connectError.value = ''
  } catch (e) {
    connectError.value = e instanceof Error ? e.message : String(e)
    connections.value = []
  } finally {
    loading.value = false
  }
}

async function loadChannels() {
  loading.value = true
  try {
    channels.value = (await getChannels()) || []
    connectError.value = ''
  } catch (e) {
    connectError.value = e instanceof Error ? e.message : String(e)
    channels.value = []
  } finally {
    loading.value = false
  }
}

function refresh() {
  if (activeTab.value === 'connections') loadConnections()
  else loadChannels()
}

async function handleCloseConnection(row: MqConnection) {
  try {
    await ElMessageBox.confirm(`确认断开连接「${row.name}」？其下通道会一并关闭。`, '断开连接', {
      type: 'error',
      confirmButtonText: '断开',
      cancelButtonText: '取消'
    })
  } catch {
    return
  }
  try {
    await closeConnection(row.name)
    ElMessage.success('已断开')
    await loadConnections()
  } catch (e) {
    ElMessage.error(e instanceof Error ? e.message : '断开失败')
  }
}

async function handleCloseChannel(row: MqChannel) {
  try {
    await ElMessageBox.confirm(`确认关闭通道「${row.name}」？`, '关闭通道', {
      type: 'warning',
      confirmButtonText: '关闭',
      cancelButtonText: '取消'
    })
  } catch {
    return
  }
  try {
    await closeChannel(row.name)
    ElMessage.success('已关闭')
    await loadChannels()
  } catch (e) {
    ElMessage.error(e instanceof Error ? e.message : '关闭失败')
  }
}

onMounted(refresh)
</script>

<style scoped>
.mq-page {
  padding: 0;
}

.card-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  flex-wrap: wrap;
  gap: 10px;
}

.card-actions {
  display: flex;
  gap: 10px;
  align-items: center;
}

.mono {
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 12px;
}
</style>
