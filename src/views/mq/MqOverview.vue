<template>
  <div class="mq-page">
    <el-card>
      <template #header>
        <div class="card-header">
          <span>MQ 总览</span>
          <div class="card-actions">
            <el-switch v-model="autoRefresh" active-text="自动刷新" />
            <el-button type="primary" :loading="loading" @click="loadAll">
              <el-icon><Refresh /></el-icon>
              刷新
            </el-button>
          </div>
        </div>
      </template>

      <template v-if="!connectError">
        <!-- 核心指标 -->
        <div class="stat-grid">
          <div v-for="card in statCards" :key="card.label" class="stat-card">
            <div class="stat-icon" :style="{ background: card.bg, color: card.color }">
              <el-icon :size="22"><component :is="card.icon" /></el-icon>
            </div>
            <div class="stat-body">
              <div class="stat-value">{{ card.value }}</div>
              <div class="stat-label">{{ card.label }}</div>
            </div>
          </div>
        </div>

        <!-- 消息速率 -->
        <div class="rate-grid">
          <div v-for="r in rateCards" :key="r.label" class="rate-card">
            <div class="rate-head">
              <span class="rate-label">{{ r.label }}</span>
              <span class="rate-value">{{ r.value }}</span>
            </div>
            <div class="rate-bar">
              <div class="rate-bar-inner" :style="{ width: r.pct + '%', background: r.color }" />
            </div>
          </div>
        </div>

        <el-row :gutter="20" class="panel-row">
          <!-- 积压 TOP 队列 -->
          <el-col :xs="24" :lg="14">
            <el-card shadow="never" class="sub-card">
              <template #header>
                <div class="sub-head">
                  <span>消息积压 TOP 队列</span>
                  <el-button link type="primary" @click="$router.push('/mq/queues')">全部队列</el-button>
                </div>
              </template>
              <el-table :data="topQueues" border size="small" v-loading="loading">
                <el-table-column prop="name" label="队列" min-width="200" show-overflow-tooltip>
                  <template #default="{ row }">
                    <span class="mono">{{ row.name }}</span>
                  </template>
                </el-table-column>
                <el-table-column prop="vhost" label="VHost" width="100" show-overflow-tooltip />
                <el-table-column label="消息数" width="90" align="right">
                  <template #default="{ row }">
                    <el-tag :type="msgTagType(row.messages)" size="small" effect="plain">
                      {{ fmt(row.messages) }}
                    </el-tag>
                  </template>
                </el-table-column>
                <el-table-column label="消费者" width="80" align="center">
                  <template #default="{ row }">{{ row.consumers ?? 0 }}</template>
                </el-table-column>
                <el-table-column label="水位" min-width="140">
                  <template #default="{ row }">
                    <div class="mini-track">
                      <div
                        class="mini-fill"
                        :style="{ width: waterPct(row.messages) + '%' }"
                      />
                    </div>
                  </template>
                </el-table-column>
              </el-table>
              <el-empty v-if="!loading && !topQueues.length" description="暂无队列" :image-size="60" />
            </el-card>
          </el-col>

          <!-- 集群信息 -->
          <el-col :xs="24" :lg="10">
            <el-card shadow="never" class="sub-card">
              <template #header>
                <div class="sub-head"><span>集群信息</span></div>
              </template>
              <el-descriptions :column="1" border size="small">
                <el-descriptions-item label="集群名称">{{ overview?.cluster_name || '-' }}</el-descriptions-item>
                <el-descriptions-item label="当前节点">
                  <span class="mono">{{ overview?.node || '-' }}</span>
                </el-descriptions-item>
                <el-descriptions-item label="RabbitMQ">{{ overview?.rabbitmq_version || '-' }}</el-descriptions-item>
                <el-descriptions-item label="Erlang">{{ overview?.erlang_version || '-' }}</el-descriptions-item>
                <el-descriptions-item label="Management">{{ overview?.management_version || '-' }}</el-descriptions-item>
                <el-descriptions-item label="运行时长">{{ uptimeText }}</el-descriptions-item>
              </el-descriptions>

              <div class="node-block" v-if="node">
                <div class="node-title">节点资源</div>
                <div class="node-meters">
                  <div class="meter">
                    <div class="meter-label">
                      <span>内存</span>
                      <span>{{ fmtBytes(node.mem_used) }} / {{ fmtBytes(node.mem_limit) }}</span>
                    </div>
                    <div class="mini-track">
                      <div class="mini-fill" :style="{ width: pct(node.mem_used, node.mem_limit) + '%', background: 'var(--accent)' }" />
                    </div>
                  </div>
                  <div class="meter">
                    <div class="meter-label">
                      <span>磁盘</span>
                      <span>{{ fmtBytes(node.disk_free) }} 空闲</span>
                    </div>
                    <div class="mini-track">
                      <div
                        class="mini-fill"
                        :style="{
                          width: diskPct + '%',
                          background: diskPct < 20 ? 'var(--el-color-danger)' : 'var(--accent)'
                        }"
                      />
                    </div>
                  </div>
                  <div class="meter">
                    <div class="meter-label">
                      <span>文件句柄</span>
                      <span>{{ node.fd_used ?? '-' }} / {{ node.fd_used_max ?? '-' }}</span>
                    </div>
                    <div class="mini-track">
                      <div class="mini-fill" :style="{ width: pct(node.fd_used, node.fd_used_max) + '%', background: 'var(--accent)' }" />
                    </div>
                  </div>
                </div>
              </div>
            </el-card>
          </el-col>
        </el-row>
      </template>

      <!-- 连接失败 -->
      <el-result
        v-else
        icon="error"
        title="MQ 数据获取失败"
        :sub-title="connectError + '（检查「MQ 配置」中激活的连接与后端服务是否可用）'"
      >
        <template #extra>
          <el-button type="primary" :loading="loading" @click="loadAll">重试</el-button>
        </template>
      </el-result>
    </el-card>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import {
  Refresh,
  List,
  ChatDotRound,
  Connection,
  Share,
  User
} from '@element-plus/icons-vue'
import {
  getAllQueues,
  getNodes,
  getOverview,
  type MqNode,
  type MqOverview,
  type MqQueue
} from '@/api/mq'

const loading = ref(false)
const connectError = ref('')
const autoRefresh = ref(true)
const overview = ref<MqOverview | null>(null)
const node = ref<MqNode | null>(null)
const queues = ref<MqQueue[]>([])

let timer: number | null = null

const statCards = computed(() => {
  const o = overview.value
  return [
    { label: '队列', value: fmt(o?.object_totals?.queues), icon: List, color: '#1f6feb', bg: 'rgba(31,111,235,0.12)' },
    { label: '消息总数', value: fmt(o?.queue_totals?.messages), icon: ChatDotRound, color: '#16a34a', bg: 'rgba(22,163,74,0.12)' },
    { label: '待取消息', value: fmt(o?.queue_totals?.messages_ready), icon: ChatDotRound, color: '#d97706', bg: 'rgba(217,119,6,0.12)' },
    { label: '连接', value: fmt(o?.object_totals?.connections), icon: Connection, color: '#7c3aed', bg: 'rgba(124,58,237,0.12)' },
    { label: '通道', value: fmt(o?.object_totals?.channels), icon: Share, color: '#0891b2', bg: 'rgba(8,145,178,0.12)' },
    { label: '消费者', value: fmt(o?.object_totals?.consumers), icon: User, color: '#db2777', bg: 'rgba(219,39,119,0.12)' }
  ]
})

const rateCards = computed(() => {
  const stats = overview.value?.message_stats || {}
  const rates = [
    { label: '发布速率', value: stats.publish_details?.rate ?? stats.publish ?? 0, color: '#1f6feb' },
    { label: '投递速率', value: stats.deliver_get_details?.rate ?? stats.deliver_details?.rate ?? 0, color: '#16a34a' },
    { label: '确认速率', value: stats.ack_details?.rate ?? stats.ack ?? 0, color: '#7c3aed' },
    { label: '取消速率', value: stats.cancel_details?.rate ?? 0, color: '#dc2626' }
  ]
  const max = Math.max(...rates.map(r => Number(r.value) || 0), 1)
  return rates.map(r => ({
    label: r.label,
    value: `${Number(r.value || 0).toFixed(1)} msg/s`,
    pct: Math.min(100, ((Number(r.value) || 0) / max) * 100),
    color: r.color
  }))
})

const topQueues = computed(() =>
  [...queues.value].sort((a, b) => (b.messages ?? 0) - (a.messages ?? 0)).slice(0, 8)
)

const maxTopMsg = computed(() => Math.max(...topQueues.value.map(q => q.messages ?? 0), 1))

const uptimeText = computed(() => {
  const s = overview.value?.uptime
  if (!s) return '-'
  const d = Math.floor(s / 86400)
  const h = Math.floor((s % 86400) / 3600)
  const m = Math.floor((s % 3600) / 60)
  if (d > 0) return `${d} 天 ${h} 小时`
  if (h > 0) return `${h} 小时 ${m} 分`
  return `${m} 分钟`
})

const diskPct = computed(() => {
  const n = node.value
  if (!n?.disk_free || !n?.disk_free_limit) return 0
  // 磁盘空闲相对限制的余量：空闲越多条越满（展示占用感）
  const usedRatio = 1 - n.disk_free / Math.max(n.disk_free_limit * 10, n.disk_free)
  return Math.min(100, Math.max(0, usedRatio * 100))
})

function fmt(n?: number): string {
  if (n === undefined || n === null) return '-'
  return n.toLocaleString()
}

function fmtBytes(n?: number): string {
  if (n === undefined || n === null) return '-'
  const units = ['B', 'KB', 'MB', 'GB', 'TB']
  let v = n
  let i = 0
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024
    i++
  }
  return `${v.toFixed(v >= 10 || i === 0 ? 0 : 1)} ${units[i]}`
}

function pct(a?: number, b?: number): number {
  if (!a || !b) return 0
  return Math.min(100, Math.round((a / b) * 100))
}

function msgTagType(m?: number): 'success' | 'warning' | 'danger' | 'info' {
  if (!m) return 'info'
  if (m > 10000) return 'danger'
  if (m > 100) return 'warning'
  return 'success'
}

function waterPct(m?: number): number {
  return Math.min(100, ((m ?? 0) / maxTopMsg.value) * 100)
}

async function loadAll() {
  loading.value = true
  try {
    const [ov, qs, ns] = await Promise.all([getOverview(), getAllQueues(), getNodes()])
    overview.value = ov
    queues.value = qs || []
    node.value = (ns || []).find(n => n.name === ov.node) || (ns || [])[0] || null
    connectError.value = ''
  } catch (e) {
    connectError.value = e instanceof Error ? e.message : String(e)
  } finally {
    loading.value = false
  }
}

function setupTimer() {
  if (timer) window.clearInterval(timer)
  timer = window.setInterval(() => {
    if (autoRefresh.value && !document.hidden) loadAll()
  }, 10000)
}

onMounted(() => {
  loadAll()
  setupTimer()
})

onUnmounted(() => {
  if (timer) window.clearInterval(timer)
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
}

.card-actions {
  display: flex;
  gap: 10px;
  align-items: center;
}

.stat-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(180px, 1fr));
  gap: 14px;
  margin-bottom: 16px;
}

.stat-card {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 16px;
  border: 1px solid var(--border);
  border-radius: var(--radius);
  background: var(--card);
  transition: box-shadow 0.2s;
}

.stat-card:hover {
  box-shadow: 0 4px 16px rgba(0, 0, 0, 0.06);
}

.stat-icon {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 44px;
  height: 44px;
  border-radius: 10px;
  flex-shrink: 0;
}

.stat-value {
  font-size: 22px;
  font-weight: 700;
  color: var(--ink);
  line-height: 1.2;
  font-variant-numeric: tabular-nums;
}

.stat-label {
  font-size: 12px;
  color: var(--muted);
  margin-top: 2px;
}

.rate-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(200px, 1fr));
  gap: 14px;
  margin-bottom: 20px;
}

.rate-card {
  padding: 12px 14px;
  border: 1px solid var(--border);
  border-radius: var(--radius);
  background: var(--card);
}

.rate-head {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  margin-bottom: 8px;
}

.rate-label {
  font-size: 12px;
  color: var(--muted);
}

.rate-value {
  font-size: 15px;
  font-weight: 600;
  color: var(--ink);
  font-variant-numeric: tabular-nums;
}

.rate-bar {
  height: 6px;
  border-radius: 3px;
  background: color-mix(in srgb, var(--ink) 8%, var(--card));
  overflow: hidden;
}

.rate-bar-inner {
  height: 100%;
  border-radius: 3px;
  transition: width 0.4s ease;
}

.panel-row {
  margin-top: 4px;
}

.sub-card {
  margin-bottom: 16px;
}

.sub-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  font-weight: 600;
  color: var(--ink);
}

.mono {
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 12px;
}

.mini-track {
  height: 8px;
  border-radius: 4px;
  background: color-mix(in srgb, var(--ink) 8%, var(--card));
  overflow: hidden;
}

.mini-fill {
  height: 100%;
  border-radius: 4px;
  background: var(--accent);
  transition: width 0.4s ease;
}

.node-block {
  margin-top: 16px;
}

.node-title {
  font-size: 13px;
  font-weight: 600;
  color: var(--ink);
  margin-bottom: 10px;
}

.node-meters {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.meter-label {
  display: flex;
  justify-content: space-between;
  font-size: 12px;
  color: var(--muted);
  margin-bottom: 4px;
}
</style>
