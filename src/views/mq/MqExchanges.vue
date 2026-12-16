<template>
  <div class="mq-page">
    <el-card>
      <template #header>
        <div class="card-header">
          <span>交换机</span>
          <div class="card-actions">
            <el-select v-model="vhostFilter" placeholder="VHost" clearable style="width: 140px" @change="loadExchanges">
              <el-option v-for="v in vhosts" :key="v.name" :label="v.name" :value="v.name" />
            </el-select>
            <el-input
              v-model="keyword"
              placeholder="搜索交换机名称"
              clearable
              style="width: 240px"
              @clear="loadExchanges"
              @keyup.enter="loadExchanges"
            >
              <template #prefix><el-icon><Search /></el-icon></template>
            </el-input>
            <el-button type="primary" plain @click="loadExchanges">
              <el-icon><Refresh /></el-icon>
              刷新
            </el-button>
            <el-button type="primary" @click="openCreate">
              <el-icon><Plus /></el-icon>
              新建交换机
            </el-button>
          </div>
        </div>
      </template>

      <el-alert v-if="connectError" type="error" :title="connectError" :closable="false" style="margin-bottom: 14px" />

      <el-table :data="pagedExchanges" border v-loading="loading">
        <el-table-column prop="name" label="交换机名称" min-width="220" show-overflow-tooltip>
          <template #default="{ row }">
            <span class="mono link" @click="openDetail(row)">{{ row.name }}</span>
          </template>
        </el-table-column>
        <el-table-column prop="vhost" label="VHost" width="110" show-overflow-tooltip />
        <el-table-column label="类型" width="110" align="center">
          <template #default="{ row }">
            <el-tag size="small" :type="typeTag(row.type)" effect="plain">{{ row.type }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column label="持久化" width="90" align="center">
          <template #default="{ row }">{{ row.durable ? '是' : '否' }}</template>
        </el-table-column>
        <el-table-column label="入速率" width="110" align="right">
          <template #default="{ row }">{{ rate(row.message_stats?.publish_details?.rate) }}</template>
        </el-table-column>
        <el-table-column label="出速率" width="110" align="right">
          <template #default="{ row }">{{ rate(row.message_stats?.deliver_get_details?.rate) }}</template>
        </el-table-column>
        <el-table-column label="操作" width="160" fixed="right" align="center">
          <template #default="{ row }">
            <el-button link type="primary" @click="openDetail(row)">详情</el-button>
            <el-button
              v-if="!isDefaultExchange(row)"
              link
              type="danger"
              @click="handleDelete(row)"
            >删除</el-button>
          </template>
        </el-table-column>
      </el-table>

      <div class="pagination-container">
        <el-pagination
          v-model:current-page="page"
          v-model:page-size="pageSize"
          :page-sizes="[10, 20, 50, 100]"
          :total="filteredExchanges.length"
          layout="total, sizes, prev, pager, next, jumper"
        />
      </div>
    </el-card>

    <!-- 新建交换机 -->
    <el-dialog v-model="createVisible" title="新建交换机" width="520px">
      <el-form :model="createForm" label-width="90px">
        <el-form-item label="VHost" required>
          <el-select v-model="createForm.vhost" style="width: 100%">
            <el-option v-for="v in vhosts" :key="v.name" :label="v.name" :value="v.name" />
          </el-select>
        </el-form-item>
        <el-form-item label="名称" required>
          <el-input v-model="createForm.name" placeholder="如 order.events" />
        </el-form-item>
        <el-form-item label="类型" required>
          <el-select v-model="createForm.type" style="width: 100%">
            <el-option label="direct（精确路由）" value="direct" />
            <el-option label="topic（主题匹配）" value="topic" />
            <el-option label="fanout（广播）" value="fanout" />
            <el-option label="headers（头匹配）" value="headers" />
          </el-select>
        </el-form-item>
        <el-form-item label="持久化">
          <el-switch v-model="createForm.durable" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="createVisible = false">取消</el-button>
        <el-button type="primary" :loading="creating" @click="handleCreate">创建</el-button>
      </template>
    </el-dialog>

    <!-- 详情抽屉 -->
    <el-drawer v-model="detailVisible" size="720px" :title="current?.name || '交换机详情'" destroy-on-close>
      <template v-if="current">
        <el-tabs v-model="detailTab">
          <el-tab-pane label="概览" name="overview">
            <el-descriptions :column="2" border size="small">
              <el-descriptions-item label="名称">{{ current.name }}</el-descriptions-item>
              <el-descriptions-item label="VHost">{{ current.vhost }}</el-descriptions-item>
              <el-descriptions-item label="类型">{{ current.type }}</el-descriptions-item>
              <el-descriptions-item label="持久化">{{ current.durable ? '是' : '否' }}</el-descriptions-item>
              <el-descriptions-item label="自动删除">{{ current.auto_delete ? '是' : '否' }}</el-descriptions-item>
              <el-descriptions-item label="内部交换机">{{ current.internal ? '是' : '否' }}</el-descriptions-item>
              <el-descriptions-item label="入速率">{{ rate(current.message_stats?.publish_details?.rate) }}</el-descriptions-item>
              <el-descriptions-item label="出速率">{{ rate(current.message_stats?.deliver_get_details?.rate) }}</el-descriptions-item>
            </el-descriptions>
          </el-tab-pane>

          <el-tab-pane label="绑定" name="bindings">
            <el-table :data="bindings" border size="small" v-loading="bindingsLoading">
              <el-table-column prop="routing_key" label="路由键" min-width="140" show-overflow-tooltip>
                <template #default="{ row }"><span class="mono">{{ row.routing_key || '(空)' }}</span></template>
              </el-table-column>
              <el-table-column prop="destination" label="目标" min-width="160" show-overflow-tooltip>
                <template #default="{ row }">
                  <span class="mono">{{ row.destination }}</span>
                </template>
              </el-table-column>
              <el-table-column prop="destination_type" label="类型" width="90" align="center" />
              <el-table-column label="操作" width="90" align="center">
                <template #default="{ row }">
                  <el-button link type="danger" @click="removeBinding(row)">解绑</el-button>
                </template>
              </el-table-column>
            </el-table>
            <el-empty v-if="!bindingsLoading && !bindings.length" description="暂无绑定" :image-size="60" />

            <!-- 新增绑定 -->
            <div class="bind-form">
              <div class="bind-title">新增绑定</div>
              <el-form inline size="small" @submit.prevent>
                <el-form-item label="目标类型">
                  <el-select v-model="bindForm.destType" style="width: 110px">
                    <el-option label="队列" value="queue" />
                    <el-option label="交换机" value="exchange" />
                  </el-select>
                </el-form-item>
                <el-form-item label="目标" required>
                  <el-input v-model="bindForm.destination" :placeholder="bindForm.destType === 'queue' ? '队列名' : '交换机名'" style="width: 180px" />
                </el-form-item>
                <el-form-item label="路由键">
                  <el-input v-model="bindForm.routingKey" placeholder="如 order.*" style="width: 160px" />
                </el-form-item>
                <el-form-item>
                  <el-button type="primary" size="small" :loading="bindLoading" @click="handleBind">绑定</el-button>
                </el-form-item>
              </el-form>
            </div>
          </el-tab-pane>

          <el-tab-pane label="发送消息" name="publish">
            <el-form label-width="90px" size="small">
              <el-form-item label="路由键">
                <el-input v-model="pub.routingKey" placeholder="如 order.created" />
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
                <el-input v-model="pub.payload" type="textarea" :rows="8" placeholder='{"event":"order.created"}' />
              </el-form-item>
              <el-form-item>
                <el-button type="primary" :loading="pubLoading" @click="handlePublish">发送</el-button>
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
  createBinding,
  createExchange,
  deleteBinding,
  deleteExchange,
  getBindings,
  getExchanges,
  getVhosts,
  publishToExchange,
  type MqBinding,
  type MqExchange,
  type MqVhost
} from '@/api/mq'

const loading = ref(false)
const connectError = ref('')
const keyword = ref('')
const vhostFilter = ref('')
const exchanges = ref<MqExchange[]>([])
const vhosts = ref<MqVhost[]>([])
const page = ref(1)
const pageSize = ref(20)

const createVisible = ref(false)
const creating = ref(false)
const createForm = reactive({ vhost: '/', name: '', type: 'direct', durable: true })

const detailVisible = ref(false)
const detailTab = ref('overview')
const current = ref<MqExchange | null>(null)
const bindings = ref<MqBinding[]>([])
const bindingsLoading = ref(false)
const bindForm = reactive({ destType: 'queue' as 'queue' | 'exchange', destination: '', routingKey: '' })
const bindLoading = ref(false)
const pub = reactive({ routingKey: '', payload: '', contentType: 'application/json', persistent: true })
const pubLoading = ref(false)

const filteredExchanges = computed(() => {
  const kw = keyword.value.trim().toLowerCase()
  return exchanges.value.filter(e => {
    if (vhostFilter.value && e.vhost !== vhostFilter.value) return false
    if (kw && !e.name.toLowerCase().includes(kw)) return false
    return true
  })
})

const pagedExchanges = computed(() => {
  const start = (page.value - 1) * pageSize.value
  return filteredExchanges.value.slice(start, start + pageSize.value)
})

function isDefaultExchange(row: MqExchange): boolean {
  return row.name === ''
}

function typeTag(t?: string): 'primary' | 'success' | 'warning' | 'info' {
  switch (t) {
    case 'topic':
      return 'success'
    case 'fanout':
      return 'warning'
    case 'headers':
      return 'info'
    default:
      return 'primary'
  }
}

function rate(v?: number): string {
  if (v === undefined || v === null) return '-'
  return `${Number(v).toFixed(1)} /s`
}

async function loadExchanges() {
  loading.value = true
  try {
    exchanges.value = (await getExchanges()) || []
    connectError.value = ''
    page.value = 1
  } catch (e) {
    connectError.value = e instanceof Error ? e.message : String(e)
    exchanges.value = []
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
  createForm.type = 'direct'
  createForm.durable = true
  createVisible.value = true
}

async function handleCreate() {
  if (!createForm.name.trim()) {
    ElMessage.warning('请输入交换机名称')
    return
  }
  creating.value = true
  try {
    await createExchange(createForm.vhost, createForm.name.trim(), {
      type: createForm.type,
      durable: createForm.durable
    })
    ElMessage.success('交换机创建成功')
    createVisible.value = false
    await loadExchanges()
  } catch (e) {
    ElMessage.error(e instanceof Error ? e.message : '创建失败')
  } finally {
    creating.value = false
  }
}

async function handleDelete(row: MqExchange) {
  try {
    await ElMessageBox.confirm(`确认删除交换机「${row.name}」？相关绑定会一并失效。`, '删除交换机', {
      type: 'error',
      confirmButtonText: '删除',
      cancelButtonText: '取消'
    })
  } catch {
    return
  }
  try {
    await deleteExchange(row.vhost, row.name)
    ElMessage.success('已删除')
    if (current.value?.name === row.name) detailVisible.value = false
    await loadExchanges()
  } catch (e) {
    ElMessage.error(e instanceof Error ? e.message : '删除失败')
  }
}

async function openDetail(row: MqExchange) {
  detailTab.value = 'overview'
  current.value = row
  bindings.value = []
  pub.payload = ''
  pub.routingKey = ''
  bindForm.destination = ''
  bindForm.routingKey = ''
  detailVisible.value = true
  loadBindings()
}

async function loadBindings() {
  if (!current.value) return
  bindingsLoading.value = true
  try {
    bindings.value = (await getBindings({ source: current.value.name, vhost: current.value.vhost })) || []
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
    await deleteBinding(
      row.vhost,
      row.source,
      row.destination,
      row.properties_key || '~',
      row.destination_type === 'exchange' ? 'exchange' : 'queue'
    )
    ElMessage.success('已解绑')
    await loadBindings()
  } catch (e) {
    ElMessage.error(e instanceof Error ? e.message : '解绑失败')
  }
}

async function handleBind() {
  if (!current.value || !bindForm.destination.trim()) {
    ElMessage.warning('请输入绑定目标')
    return
  }
  bindLoading.value = true
  try {
    await createBinding(
      current.value.vhost,
      current.value.name,
      bindForm.destination.trim(),
      { routing_key: bindForm.routingKey },
      bindForm.destType
    )
    ElMessage.success('绑定成功')
    bindForm.destination = ''
    bindForm.routingKey = ''
    await loadBindings()
  } catch (e) {
    ElMessage.error(e instanceof Error ? e.message : '绑定失败')
  } finally {
    bindLoading.value = false
  }
}

async function handlePublish() {
  if (!current.value) return
  if (!pub.payload.trim()) {
    ElMessage.warning('请输入消息体')
    return
  }
  pubLoading.value = true
  try {
    const res = await publishToExchange(current.value.vhost, current.value.name, {
      routing_key: pub.routingKey,
      payload: pub.payload,
      properties: {
        content_type: pub.contentType,
        delivery_mode: pub.persistent ? 2 : 1
      }
    })
    if (res?.routed) {
      ElMessage.success('已发布并路由')
      pub.payload = ''
    } else {
      ElMessage.warning('消息已发布，但没有匹配的绑定（未路由）')
    }
  } catch (e) {
    ElMessage.error(e instanceof Error ? e.message : '发送失败')
  } finally {
    pubLoading.value = false
  }
}

onMounted(() => {
  loadVhosts()
  loadExchanges()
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

.bind-form {
  margin-top: 16px;
  padding-top: 14px;
  border-top: 1px solid var(--border);
}

.bind-title {
  font-size: 13px;
  font-weight: 600;
  color: var(--ink);
  margin-bottom: 10px;
}
</style>
