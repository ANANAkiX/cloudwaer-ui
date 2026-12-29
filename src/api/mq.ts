import axios, { AxiosError, AxiosInstance } from 'axios'
import { useUserStore } from '@/stores/user'

/**
 * RabbitMQ Management API 客户端
 * 经后端代理 /api/admin/mq/api/** → 按「MQ 配置」中激活的连接转发（凭证在后端，前端不接触）
 */

const mqRequest: AxiosInstance = axios.create({
  baseURL: '/api/admin/mq',
  timeout: 30000
})

// 携带登录态（代理接口 @RequireLogin）
mqRequest.interceptors.request.use(config => {
  const userStore = useUserStore()
  if (userStore.token) {
    config.headers.Authorization = `Bearer ${userStore.token}`
    config.headers['X-Client-Id'] = 'admin'
  }
  return config
})

mqRequest.interceptors.response.use(
  resp => {
    const d = resp.data
    // 平台统一 Result 信封 {code, message, data, timestamp}：成功解包 data，失败 reject
    if (d && typeof d === 'object' && !Array.isArray(d) && 'code' in d && 'message' in d && 'timestamp' in d) {
      if (d.code === 200) {
        return d.data
      }
      return Promise.reject(new Error(d.message || '请求失败'))
    }
    return d
  },
  (error: AxiosError<any>) => {
    const data = error.response?.data
    // HTTP 错误若也是 Result 信封，取 message
    if (data && typeof data === 'object' && 'message' in data && 'code' in data) {
      return Promise.reject(new Error(String(data.message)))
    }
    const msg =
      (data && typeof data === 'object' && (data.error || data.reason || data.message)) ||
      (error.code === 'ECONNREFUSED' || (error.message && error.message.includes('Network'))
        ? '无法连接后端服务，请确认 cloudwaer 已启动'
        : error.message)
    return Promise.reject(new Error(msg))
  }
)

// ---------- 类型 ----------

export interface MqOverview {
  rabbitmq_version?: string
  erlang_version?: string
  management_version?: string
  cluster_name?: string
  node?: string
  uptime?: number
  object_totals?: {
    queues?: number
    consumers?: number
    connections?: number
    channels?: number
    exchanges?: number
  }
  queue_totals?: {
    messages?: number
    messages_ready?: number
    messages_unacknowledged?: number
  }
  message_stats?: Record<string, any>
}

export interface MqQueue {
  name: string
  vhost: string
  type?: string
  durable?: boolean
  auto_delete?: boolean
  /** 独占队列（Spring 匿名事件通道）：管理插件无法对其 basic.get */
  exclusive?: boolean
  arguments?: Record<string, any>
  messages?: number
  messages_ready?: number
  messages_unacknowledged?: number
  consumers?: number
  state?: string
  effective_policy_definition?: Record<string, any>
  message_stats?: Record<string, any>
}

export interface MqExchange {
  name: string
  vhost: string
  type?: string
  durable?: boolean
  auto_delete?: boolean
  internal?: boolean
  arguments?: Record<string, any>
  message_stats?: Record<string, any>
}

export interface MqBinding {
  source: string
  destination: string
  destination_type?: string
  vhost: string
  routing_key?: string
  arguments?: Record<string, any>
  properties_key?: string
}

export interface MqConnection {
  name: string
  state?: string
  channels?: number
  user?: string
  vhost?: string
  protocol?: string
  peer_host?: string
  peer_port?: number
  host?: string
  port?: number
  ssl?: boolean
  received_packets?: number
  sent_packets?: number
}

export interface MqChannel {
  name: string
  connection_name?: string
  vhost?: string
  user?: string
  consumer_count?: number
  prefetch_count?: number
  messages_unacknowledged?: number
  messages_uncommitted?: number
  state?: string
}

export interface MqMessage {
  payload: string
  payload_encoding?: string
  properties?: Record<string, any>
  redelivered?: boolean
  message_count?: number
}

export interface MqUser {
  name: string
  /** RabbitMQ 3.8+ 返回数组；老版本可能是逗号分隔字符串 */
  tags?: string | string[]
  is_superuser?: boolean
  is_monitor?: boolean
  is_internal?: boolean
  password_hash?: string
  hashing_algorithm?: string
  has_password?: boolean
  created?: string
}

export interface MqVhost {
  name: string
  description?: string
  tags?: string[]
  default_queue_type?: string
}

export interface MqNode {
  name?: string
  type?: string
  os_pid?: string
  mem_used?: number
  mem_limit?: number
  disk_free?: number
  disk_free_limit?: number
  fd_used?: number
  fd_used_max?: number
  proc_used?: number
  sockets_used?: number
  uptime?: number
}

// ---------- 编码 ----------

/** vhost 名称 URL 编码（默认 "/" → %2F） */
export const enc = (v: string): string => encodeURIComponent(v)

// ---------- 总览 ----------

export function getOverview(): Promise<MqOverview> {
  return mqRequest.get('/api/overview')
}

export function getNodes(): Promise<MqNode[]> {
  return mqRequest.get('/api/nodes')
}

// ---------- 队列 ----------

export function getQueues(params?: { page?: number; page_size?: number; name?: string; vhost?: string }): Promise<MqQueue[] | { items?: MqQueue[]; total_count?: number }> {
  return mqRequest.get('/api/queues', { params })
}

/** 分页拉取全部队列（RabbitMQ 管理 API：page_size 上限 100 超限 400；带分页参数时返回 {items:[...]}，不带则直接返回数组） */
export async function getAllQueues(name?: string, vhost?: string): Promise<MqQueue[]> {
  const out: MqQueue[] = []
  const pageSize = 100
  for (let page = 1; page <= 50; page++) {
    const res = await getQueues({ page, page_size: pageSize, name, vhost })
    const batch: MqQueue[] = Array.isArray(res) ? res : res?.items || []
    out.push(...batch)
    if (batch.length < pageSize) break
  }
  return out
}

export function getQueue(vhost: string, name: string): Promise<MqQueue> {
  return mqRequest.get(`/api/queues/${enc(vhost)}/${enc(name)}`)
}

export function createQueue(
  vhost: string,
  name: string,
  body: { durable?: boolean; auto_delete?: boolean; arguments?: Record<string, any> }
): Promise<any> {
  return mqRequest.put(`/api/queues/${enc(vhost)}/${enc(name)}`, body)
}

export function purgeQueue(vhost: string, name: string): Promise<void> {
  // RabbitMQ 4.x：原 POST .../purge 已移除，清空改为 DELETE .../contents（旧路径会 405）
  return mqRequest.delete(`/api/queues/${enc(vhost)}/${enc(name)}/contents`)
}

export function deleteQueue(vhost: string, name: string): Promise<void> {
  return mqRequest.delete(`/api/queues/${enc(vhost)}/${enc(name)}`, { params: { if_empty: false, if_unused: false } })
}

/** 消息浏览（ack_requeue_true：查看后重回队列，不丢消息） */
export function getQueueMessages(
  vhost: string,
  name: string,
  opts: { count?: number; requeue?: boolean; ackmode?: 'ack_requeue_true' | 'ack_requeue_false' | 'reject_requeue_true' | 'reject_requeue_false' } = {}
): Promise<MqMessage[]> {
  return mqRequest.post(`/api/queues/${enc(vhost)}/${enc(name)}/get`, {
    count: opts.count ?? 10,
    requeue: opts.requeue ?? true,
    encoding: 'auto',
    ackmode: opts.ackmode ?? 'ack_requeue_true'
  })
}

// ---------- 交换机 ----------

export function getExchanges(params?: { vhost?: string }): Promise<MqExchange[]> {
  return mqRequest.get('/api/exchanges', { params })
}

export function createExchange(
  vhost: string,
  name: string,
  body: { type?: string; durable?: boolean; auto_delete?: boolean; arguments?: Record<string, any> }
): Promise<any> {
  return mqRequest.put(`/api/exchanges/${enc(vhost)}/${enc(name)}`, body)
}

export function deleteExchange(vhost: string, name: string): Promise<void> {
  return mqRequest.delete(`/api/exchanges/${enc(vhost)}/${enc(name)}`)
}

export function publishToExchange(
  vhost: string,
  exchange: string,
  body: {
    properties?: Record<string, any>
    routing_key?: string
    payload: string
    payload_encoding?: 'string' | 'base64'
  }
): Promise<{ routed: boolean }> {
  // 走专用端点：默认交换机名为空会在路径里产生「//」，vite 代理会把它折叠成「/」导致 405
  return mqRequest.post('/publish', {
    vhost,
    exchange,
    publishBody: { payload_encoding: 'string', ...body }
  })
}

// ---------- 绑定 ----------

export function getBindings(params?: { source?: string; destination?: string; vhost?: string }): Promise<MqBinding[]> {
  return mqRequest.get('/api/bindings', { params })
}

export function createBinding(
  vhost: string,
  source: string,
  destination: string,
  body: { routing_key?: string; arguments?: Record<string, any> },
  destinationType: 'queue' | 'exchange' = 'queue'
): Promise<void> {
  return mqRequest.post(
    `/api/bindings/${enc(vhost)}/e/${enc(source)}/${destinationType === 'queue' ? 'q' : 'e'}/${enc(destination)}`,
    body
  )
}

export function deleteBinding(
  vhost: string,
  source: string,
  destination: string,
  propertiesKey: string,
  destinationType: 'queue' | 'exchange' = 'queue'
): Promise<void> {
  return mqRequest.delete(
    `/api/bindings/${enc(vhost)}/e/${enc(source)}/${destinationType === 'queue' ? 'q' : 'e'}/${enc(destination)}/${enc(propertiesKey)}`
  )
}

// ---------- 连接 / 通道 ----------

export function getConnections(): Promise<MqConnection[]> {
  return mqRequest.get('/api/connections')
}

export function closeConnection(name: string): Promise<void> {
  return mqRequest.delete(`/api/connections/${enc(name)}`)
}

export function getChannels(): Promise<MqChannel[]> {
  return mqRequest.get('/api/channels')
}

export function closeChannel(name: string): Promise<void> {
  return mqRequest.delete(`/api/channels/${enc(name)}`)
}

// ---------- 用户 / VHost ----------

export function getUsers(): Promise<MqUser[]> {
  return mqRequest.get('/api/users')
}

/**
 * 更新用户（改标签等）。
 * 注意：RabbitMQ 4.x 的 PUT /api/users/{name} 是整体替换——必须带 password 或
 * password_hash，否则该用户登录密码会被清空（HTTP API 不回传 hash，故必须传密码）。
 */
export function updateUser(name: string, password: string, tags: string[]): Promise<void> {
  return mqRequest.put(`/api/users/${enc(name)}`, { password, tags })
}

export function getVhosts(): Promise<MqVhost[]> {
  return mqRequest.get('/api/vhosts')
}

// ---------- 消费者 ----------

export interface MqConsumer {
  consumer_tag?: string
  channel?: string
  connection?: string
  queue?: { name?: string; vhost?: string }
  vhost?: string
  exclusive?: boolean
  prefetch_count?: number
}

export function getConsumers(): Promise<MqConsumer[]> {
  return mqRequest.get('/api/consumers')
}
