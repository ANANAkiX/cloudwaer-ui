<template>
  <div class="mq-page">
    <el-card>
      <template #header>
        <div class="card-header">
          <span>队列管理</span>
          <div class="card-actions">
            <el-select v-model="vhostFilter" placeholder="VHost" clearable style="width: 140px" @change="loadQueues">
              <el-option v-for="v in vhosts" :key="v.name" :label="v.name" :value="v.name" />
            </el-select>
            <el-input
              v-model="keyword"
              placeholder="搜索队列名称"
              clearable
              style="width: 240px"
              @clear="loadQueues"
              @keyup.enter="loadQueues"
            >
              <template #prefix><el-icon><Search /></el-icon></template>
            </el-input>
            <el-button type="primary" plain @click="loadQueues">
              <el-icon><Refresh /></el-icon>
              刷新
            </el-button>
            <el-button type="primary" @click="openCreate">
              <el-icon><Plus /></el-icon>
              新建队列
            </el-button>
          </div>
        </div>
      </template>

      <el-alert
        v-if="connectError"
        type="error"
        :title="connectError"
        :closable="false"
        style="margin-bottom: 14px"
      />

      <el-table :data="pagedQueues" border v-loading="loading" @row-click="openDetail" class="clickable-table">
        <el-table-column prop="name" label="队列名称" min-width="220" show-overflow-tooltip>
          <template #default="{ row }">
            <span class="mono link" @click.stop="openDetail(row)">{{ row.name }}</span>
          </template>
        </el-table-column>
        <el-table-column prop="vhost" label="VHost" width="110" show-overflow-tooltip />
        <el-table-column prop="type" label="类型" width="100">
          <template #default="{ row }">
            <el-tag size="small" effect="plain" type="info">{{ row.type || 'classic' }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column label="消息" width="90" align="right" sortable :sort-method="(a: any, b: any) => (a.messages ?? 0) - (b.messages ?? 0)">
          <template #default="{ row }">
            <el-tag :type="msgTagType(row.messages)" size="small" effect="plain">{{ fmt(row.messages) }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column label="就绪" width="80" align="right">
          <template #default="{ row }">{{ fmt(row.messages_ready) }}</template>
        </el-table-column>
        <el-table-column label="未确认" width="90" align="right">
          <template #default="{ row }">{{ fmt(row.messages_unacknowledged) }}</template>
        </el-table-column>
        <el-table-column label="消费者" width="90" align="center">
          <template #default="{ row }">
            <el-tag v-if="row.consumers > 0" type="success" size="small" effect="plain">{{ row.consumers }}</el-tag>
            <el-tag v-else type="info" size="small" effect="plain">0</el-tag>
          </template>
        </el-table-column>
        <el-table-column label="状态" width="90" align="center">
          <template #default="{ row }">
            <el-tag :type="row.state === 'running' ? 'success' : 'warning'" size="small">
              {{ row.state || '-' }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="操作" width="180" fixed="right" align="center">
          <template #default="{ row }">
            <el-button link type="primary" @click.stop="openDetail(row)">详情</el-button>
            <el-button link type="warning" @click.stop="handlePurge(row)">清空</el-button>
            <el-button link type="danger" @click.stop="handleDelete(row)">删除</el-button>
          </template>
        </el-table-column>
      </el-table>

      <div class="pagination-container">
        <el-pagination
          v-model:current-page="page"
          v-model:page-size="pageSize"
          :page-sizes="[10, 20, 50, 100]"
          :total="filteredQueues.length"
          layout="total, sizes, prev, pager, next, jumper"
        />
      </div>
    </el-card>

    <!-- 新建队列 -->
    <el-dialog v-model="createVisible" title="新建队列" width="520px">
      <el-form :model="createForm" label-width="90px">
        <el-form-item label="VHost" required>
          <el-select v-model="createForm.vhost" style="width: 100%">
            <el-option v-for="v in vhosts" :key="v.name" :label="v.name" :value="v.name" />
          </el-select>
        </el-form-item>
        <el-form-item label="队列名称" required>
          <el-input v-model="createForm.name" placeholder="如 order.created" />
        </el-form-item>
        <el-form-item label="持久化">
          <el-switch v-model="createForm.durable" />
        </el-form-item>
        <el-form-item label="自动删除">
          <el-switch v-model="createForm.autoDelete" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="createVisible = false">取消</el-button>
        <el-button type="primary" :loading="creating" @click="handleCreate">创建</el-button>
      </template>
    </el-dialog>

    <!-- 队列详情抽屉 -->
    <el-drawer v-model="detailVisible" size="720px" :title="current?.name || '队列详情'" destroy-on-close>
      <template v-if="current">
        <el-tabs v-model="detailTab">
          <!-- 概览 -->
          <el-tab-pane label="概览" name="overview">
            <el-descriptions :column="2" border size="small">
              <el-descriptions-item label="名称">{{ current.name }}</el-descriptions-item>
              <el-descriptions-item label="VHost">{{ current.vhost }}</el-descriptions-item>
              <el-descriptions-item label="类型">{{ current.type || 'classic' }}</el-descriptions-item>
              <el-descriptions-item label="状态">{{ current.state || '-' }}</el-descriptions-item>
              <el-descriptions-item label="持久化">{{ current.durable ? '是' : '否' }}</el-descriptions-item>
              <el-descriptions-item label="自动删除">{{ current.auto_delete ? '是' : '否' }}</el-descriptions-item>
              <el-descriptions-item label="消息总数">{{ fmt(current.messages) }}</el-descriptions-item>
              <el-descriptions-item label="就绪 / 未确认">
                {{ fmt(current.messages_ready) }} / {{ fmt(current.messages_unacknowledged) }}
              </el-descriptions-item>
              <el-descriptions-item label="消费者">{{ current.consumers ?? 0 }}</el-descriptions-item>
              <el-descriptions-item label="参数">
                <span class="mono">{{ argsText(current.arguments) }}</span>
              </el-descriptions-item>
            </el-descriptions>
          </el-tab-pane>

          <!-- 绑定 -->
          <el-tab-pane label="绑定" name="bindings">
            <el-table :data="bindings" border size="small" v-loading="bindingsLoading">
              <el-table-column prop="source" label="来源交换机" min-width="160" show-overflow-tooltip>
                <template #default="{ row }">
                  <span class="mono">{{ row.source || '(默认交换机)' }}</span>
                               </template>
              </el-table-column>
              <el-table-column prop="routing_key" label="路由键" min-width="140" show-overflow-tooltip>
                <template #default="{ row }"><span class="mono">{{ row.routing_key || '' }}</span></template>
              </el-table-column>
              <el-table-column prop="destination_type" label="目标类型" width="90" align="center" />
              <el-table-column label="操作" width="90" align="center">
                <template #default="{ row }">
                  <el-button link type="danger" @click="removeBinding(row)">解绑</el-button>
                </template>
              </el-table-column>
            </el-table>
            <el-empty v-if="!bindingsLoading && !bindings.length" description="暂无绑定" :image-size="60" />
          </el-tab-pane>

          <!-- 消息浏览 -->
          <el-tab-pane label="消息" name="messages">
            <el-alert
              v-if="current.exclusive"
              type="info"
              :closable="false"
              show-icon
              title="该队列为服务内部事件通道（匿名独占队列），RabbitMQ 不支持对其拉取消息"
              style="margin-bottom: 14px"
            />
            <div class="msg-toolbar" v-if="!current.exclusive">
              <el-input-number v-model="msgCount" :min="1" :max="100" size="small" style="width: 110px" />
              <el-select v-model="msgMode" size="small" style="width: 220px">
                <el-option label="查看并回队（不丢消息）" value="requeue" />
                <el-option label="查看并消费（移出队列）" value="ack" />
              </el-select>
              <el-button type="primary" size="small" :loading="msgLoading" @click="loadMessages">
                拉取消息
              </el-button>
            </div>
            <div v-for="(m, i) in messages" :key="i" class="msg-item">
              <div class="msg-meta">
                <el-tag size="small" type="info" effect="plain">#{{ i + 1 }}</el-tag>
                <el-tag v-if="m.redelivered" size="small" type="warning" effect="plain">重投</el-tag>
                <span class="msg-ct">{{ m.properties?.content_type || 'text/plain' }}</span>
                <span class="msg-ct" v-if="m.properties?.message_id">id: {{ m.properties.message_id }}</span>
              </div>
              <pre class="msg-payload">{{ prettyPayload(m.payload) }}</pre>
            </div>
            <el-empty v-if="!msgLoading && !messages.length" description="无消息或队列为空" :image-size="60" />
          </el-tab-pane>

          <!-- 快速发送 -->
          <el-tab-pane label="快速发送" name="publish">
            <el-form label-width="90px" size="small">
              <el-form-item label="路由键">
                <el-input :model-value="current.name" disabled />
              </el-form-item>
              <el-form-item label="内容类型">
                <el-select v-model="pub.contentType" style="width: 100%">
                  <el-option label="application/json" value="application/json" />
                  <el-option label="text/plain" value="text/plain" />
                </el-select>
              </el-form-item>
              <el-form-item label="持久化">
                <el-switch v-model="pub.persistent" />
              </el-form-item>
              <el-form-item label="消息体" required>
                <el-input
                  v-model="pub.payload"
                  type="textarea"
                  :rows="8"
                  placeholder='{"event":"order.created","orderId":10086}'
                />
              </el-form-item>
              <el-form-item>
                <el-button type="primary" :loading="pubLoading" @click="handleQuickPublish">发送</el-button>
              </el-form-item>
            </el-form>
          </el-tab-pane>
        </el-tabs>
      </template>
    </el-drawer>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { Plus, Refresh, Search } from '@element-plus/icons-vue'
import {
  createQueue,
  deleteBinding,
  deleteQueue,
  getAllQueues,
  getBindings,
  getQueue,
  getQueueMessages,
  getVhosts,
  publishToExchange,
  purgeQueue,
  type MqBinding,
  type MqMessage,
  type MqQueue,
  type MqVhost
} from '@/api/mq'

const loading = ref(false)
const connectError = ref('')
const keyword = ref('')
const vhostFilter = ref('')
const queues = ref<MqQueue[]>([])
const vhosts = ref<MqVhost[]>([])
const page = ref(1)
const pageSize = ref(20)

// 新建
const createVisible = ref(false)
const creating = ref(false)
const createForm = reactive({ vhost: '/', name: '', durable: true, autoDelete: false })

// 详情
const detailVisible = ref(false)
const detailTab = ref('overview')
const current = ref<MqQueue | null>(null)
const bindings = ref<MqBinding[]>([])
const bindingsLoading = ref(false)
const messages = ref<MqMessage[]>([])
const msgLoading = ref(false)
const msgCount = ref(10)
const msgMode = ref<'requeue' | 'ack'>('requeue')
const pub = reactive({ payload: '', contentType: 'application/json', persistent: true })
const pubLoading = ref(false)

const filteredQueues = computed(() => {
  const kw = keyword.value.trim().toLowerCase()
  return queues.value.filter(q => {
    if (vhostFilter.value && q.vhost !== vhostFilter.value) return false
    if (kw && !q.name.toLowerCase().includes(kw)) return false
    return true
  })
})

const pagedQueues = computed(() => {
  const start = (page.value - 1) * pageSize.value
  return filteredQueues.value.slice(start, start + pageSize.value)
})

function fmt(n?: number): string {
  if (n === undefined || n === null) return '-'
  return n.toLocaleString()
}

function msgTagType(m?: number): 'success' | 'warning' | 'danger' | 'info' {
  if (!m) return 'info'
  if (m > 10000) return 'danger'
  if (m > 100) return 'warning'
  return 'success'
}

function argsText(args?: Record<string, any>): string {
  if (!args || !Object.keys(args).length) return '-'
  return JSON.stringify(args)
}

function prettyPayload(p?: string): string {
  if (!p) return ''
  try {
    return JSON.stringify(JSON.parse(p), null, 2)
  } catch {
    return p
  }
}

async function loadQueues() {
  loading.value = true
  try {
    queues.value = (await getAllQueues()) || []
    connectError.value = ''
    page.value = 1
  } catch (e) {
    connectError.value = e instanceof Error ? e.message : String(e)
    queues.value = []
  } finally {
    loading.value = false
  }
}

async function loadVhosts() {
  try {
    vhosts.value = (await getVhosts()) || []
  } catch {
    vhosts.value = [{ name: '/' }]
  }
}

function openCreate() {
  createForm.vhost = vhostFilter.value || vhosts.value[0]?.name || '/'
  createForm.name = ''
  createForm.durable = true
  createForm.autoDelete = false
  createVisible.value = true
}

async function handleCreate() {
  if (!createForm.name.trim()) {
    ElMessage.warning('请输入队列名称')
    return
  }
  creating.value = true
  try {
    await createQueue(createForm.vhost, createForm.name.trim(), {
      durable: createForm.durable,
      auto_delete: createForm.autoDelete
    })
    ElMessage.success('队列创建成功')
    createVisible.value = false
    await loadQueues()
  } catch (e) {
    ElMessage.error(e instanceof Error ? e.message : '创建失败')
  } finally {
    creating.value = false
  }
}

async function handlePurge(row: MqQueue) {
  try {
    await ElMessageBox.confirm(`确认清空队列「${row.name}」的全部消息？`, '清空队列', {
      type: 'warning',
      confirmButtonText: '清空',
      cancelButtonText: '取消'
    })
  } catch {
    return
  }
  try {
    await purgeQueue(row.vhost, row.name)
    ElMessage.success('已清空')
    await loadQueues()
  } catch (e) {
    ElMessage.error(e instanceof Error ? e.message : '清空失败')
  }
}

async function handleDelete(row: MqQueue) {
  try {
    await ElMessageBox.confirm(`确认删除队列「${row.name}」？不可恢复。`, '删除队列', {
      type: 'error',
      confirmButtonText: '删除',
      cancelButtonText: '取消'
    })
  } catch {
    return
  }
  try {
    await deleteQueue(row.vhost, row.name)
    ElMessage.success('已删除')
    if (current.value?.name === row.name) detailVisible.value = false
    await loadQueues()
  } catch (e) {
    ElMessage.error(e instanceof Error ? e.message : '删除失败')
  }
}

async function openDetail(row: MqQueue) {
  detailTab.value = 'overview'
  messages.value = []
  bindings.value = []
  pub.payload = ''
  try {
    current.value = await getQueue(row.vhost, row.name)
  } catch {
    current.value = row
  }
  detailVisible.value = true
  loadBindings()
}

async function loadBindings() {
  if (!current.value) return
  bindingsLoading.value = true
  try {
    bindings.value =
      (await getBindings({
        destination: current.value.name,
        vhost: current.value.vhost
      })).filter(b => b.destination_type === 'queue' && b.destination === current.value!.name) || []
  } catch {
    bindings.value = []
  } finally {
    bindingsLoading.value = false
  }
}

async function removeBinding(row: MqBinding) {
  try {
    await ElMessageBox.confirm('确认解除该绑定？', '解绑', { type: 'warning' })
  } catch {
    return
  }
  try {
    await deleteBinding(row.vhost, row.source, row.destination, row.properties_key || '~', 'queue')
    ElMessage.success('已解绑')
    await loadBindings()
  } catch (e) {
    ElMessage.error(e instanceof Error ? e.message : '解绑失败')
  }
}

async function loadMessages() {
  if (!current.value) return
  msgLoading.value = true
  try {
    messages.value =
      (await getQueueMessages(current.value.vhost, current.value.name, {
        count: msgCount.value,
        requeue: msgMode.value === 'requeue',
        ackmode: msgMode.value === 'requeue' ? 'ack_requeue_true' : 'ack_requeue_false'
      })) || []
    if (!messages.value.length) ElMessage.info('队列中没有可拉取的消息')
  } catch (e) {
    ElMessage.error(e instanceof Error ? e.message : '拉取失败')
    messages.value = []
  } finally {
    msgLoading.value = false
  }
}

async function handleQuickPublish() {
  if (!current.value) return
  if (!pub.payload.trim()) {
    ElMessage.warning('请输入消息体')
    return
  }
  pubLoading.value = true
  try {
    const res = await publishToExchange(current.value.vhost, '', {
      routing_key: current.value.name,
      payload: pub.payload,
      properties: {
        content_type: pub.contentType,
        delivery_mode: pub.persistent ? 2 : 1
      }
    })
    if (res?.routed) {
      ElMessage.success('已发送并路由到队列')
      pub.payload = ''
    } else {
      ElMessage.warning('消息未路由到任何队列')
    }
  } catch (e) {
    ElMessage.error(e instanceof Error ? e.message : '发送失败')
  } finally {
    pubLoading.value = false
  }
}

onMounted(() => {
  loadVhosts()
  loadQueues()
})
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
  flex-wrap: wrap;
}

.pagination-container {
  margin-top: 20px;
  display: flex;
  justify-content: flex-end;
}

.mono {
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 12px;
}

.link {
  color: var(--accent);
  cursor: pointer;
}

.clickable-table :deep(tbody tr) {
  cursor: pointer;
}

.msg-toolbar {
  display: flex;
  gap: 10px;
  align-items: center;
  flex-wrap: wrap;
  margin-bottom: 14px;
}

.msg-item {
  border: 1px solid var(--border);
  border-radius: 8px;
  padding: 10px 12px;
  margin-bottom: 10px;
  background: color-mix(in srgb, var(--ink) 3%, var(--card));
}

.msg-meta {
  display: flex;
  gap: 8px;
  align-items: center;
  margin-bottom: 8px;
}

.msg-ct {
  font-size: 12px;
  color: var(--muted);
}

.msg-payload {
  margin: 0;
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 12px;
  line-height: 1.6;
  color: var(--ink);
  white-space: pre-wrap;
  word-break: break-all;
  max-height: 260px;
  overflow: auto;
}
</style>
