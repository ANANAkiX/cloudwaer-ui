import request from './request.ts'

// ===== 类型定义 =====

/** Sentinel 应用机器 */
export interface SentinelMachine {
  app: string
  hostname: string
  ip: string
  port: number
  heartbeatVersion?: number
  lastHeartbeat?: number
  healthy?: boolean
  version?: string
}

/** 应用详情（含机器列表） */
export interface SentinelAppInfo {
  app: string
  healthy?: boolean
  machines?: SentinelMachine[]
}

/** 流控规则（限流） */
export interface FlowRule {
  id?: number
  app: string
  ip: string
  port: number
  resource: string
  limitApp?: string
  /** 0-线程数 1-QPS */
  grade?: number
  count?: number
  /** 0-直接 1-关联 2-链路 */
  strategy?: number
  refResource?: string
  /** 0-快速失败 1-Warm Up 2-排队等待 */
  controlBehavior?: number
  warmUpPeriodSec?: number
  maxQueueingTimeMs?: number
  clusterMode?: boolean
  gmtCreate?: string
  gmtModified?: string
}

/** 降级规则（熔断） */
export interface DegradeRule {
  id?: number
  app: string
  ip: string
  port: number
  resource: string
  /** 0-RT 1-异常比例 2-异常数 */
  grade?: number
  count?: number
  /** 熔断时长（秒） */
  timeWindow?: number
  minRequestAmount?: number
  statIntervalMs?: number
  /** 慢调用比例阈值（grade=0 时生效） */
  slowRatioThreshold?: number
  gmtCreate?: string
  gmtModified?: string
}

/** 热点规则（参数级限流） */
export interface HotspotRuleInner {
  resource: string
  /** 参数索引（第几个参数） */
  paramIdx?: number
  grade?: number
  count?: number
  durationInSec?: number
  burstCount?: number
  controlBehavior?: number
  maxQueueingTimeMs?: number
  paramFlowItemList?: Array<{ object: string | number; classType?: string; count?: number }>
}

export interface HotspotRule {
  id?: number
  app: string
  ip: string
  port: number
  rule?: HotspotRuleInner
  /** 列表反序列化时的扁平视图 */
  resource?: string
  paramIdx?: number
  count?: number
  durationInSec?: number
  gmtCreate?: string
  gmtModified?: string
}

/** 监控点 */
export interface MetricVo {
  timestamp: number
  gmtCreate?: number
  passQps?: number
  blockQps?: number
  successQps?: number
  rt?: number
  concurrency?: number
}

/** 监控排行响应 */
export interface MetricTopResult {
  totalCount: number
  totalPage: number
  pageIndex: number
  pageSize: number
  metric: Record<string, MetricVo[]>
}

// ===== 机器/应用 =====

export function listApps() {
  return request.get<string[]>('/sentinel/machine/apps')
}

export function listMachines(app: string) {
  return request.get<SentinelAppInfo>('/sentinel/machine/list', { params: { app } })
}

export function removeMachine(app: string, ip: string, port: number) {
  return request.delete<boolean>('/sentinel/machine/remove', { params: { app, ip, port } })
}

// ===== 流控规则 =====

export function listFlowRules(app: string, ip: string, port: number) {
  return request.get<FlowRule[]>('/sentinel/rule/flow/list', { params: { app, ip, port } })
}

export function addFlowRule(data: FlowRule) {
  return request.post<FlowRule>('/sentinel/rule/flow/add', data)
}

export function updateFlowRule(data: FlowRule) {
  return request.post<FlowRule>('/sentinel/rule/flow/update', data)
}

export function deleteFlowRule(id: number) {
  return request.delete<number>('/sentinel/rule/flow/delete', { params: { id } })
}

// ===== 降级规则 =====

export function listDegradeRules(app: string, ip: string, port: number) {
  return request.get<DegradeRule[]>('/sentinel/rule/degrade/list', { params: { app, ip, port } })
}

export function addDegradeRule(data: DegradeRule) {
  return request.post<DegradeRule>('/sentinel/rule/degrade/add', data)
}

export function updateDegradeRule(data: DegradeRule) {
  return request.post<DegradeRule>('/sentinel/rule/degrade/update', data)
}

export function deleteDegradeRule(id: number) {
  return request.delete<number>('/sentinel/rule/degrade/delete', { params: { id } })
}

// ===== 热点规则 =====

export function listHotspotRules(app: string, ip: string, port: number) {
  return request.get<HotspotRule[]>('/sentinel/rule/hotspot/list', { params: { app, ip, port } })
}

export function addHotspotRule(data: HotspotRule) {
  return request.post<HotspotRule>('/sentinel/rule/hotspot/add', data)
}

export function updateHotspotRule(data: HotspotRule) {
  return request.post<HotspotRule>('/sentinel/rule/hotspot/update', data)
}

export function deleteHotspotRule(id: number) {
  return request.delete<number>('/sentinel/rule/hotspot/delete', { params: { id } })
}

// ===== 实时监控 =====

export function metricTop(params: {
  app: string
  pageIndex?: number
  pageSize?: number
  desc?: boolean
  startTime?: number
  endTime?: number
  searchKey?: string
}) {
  return request.get<MetricTopResult | null>('/sentinel/metric/top', { params })
}

export function metricResource(app: string, identity: string, startTime?: number, endTime?: number) {
  return request.get<MetricVo[]>('/sentinel/metric/resource', {
    params: { app, identity, startTime, endTime }
  })
}
