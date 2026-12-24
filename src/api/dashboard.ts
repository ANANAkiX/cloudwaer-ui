import request from './request.ts'

// ===== 类型 =====

export type DashboardWidgetKey =
  | 'onlineUsers'
  | 'totalUsers'
  | 'systemMonitor'
  | 'workflow'
  | 'blogLatest'

/** 布局项：12 列栅格，span ∈ {3,4,5,6,7,8,12} */
export interface DashboardLayoutItem {
  key: DashboardWidgetKey
  span: number
  visible: boolean
}

/** 组件显示名（设置页编辑器与首页卡片共用） */
export const DASHBOARD_WIDGET_TITLES: Record<DashboardWidgetKey, string> = {
  onlineUsers: '在线数',
  totalUsers: '用户数',
  systemMonitor: '系统监控',
  workflow: '工作流',
  blogLatest: 'Blog 最新文章'
}

/** 允许的栅格宽度（与后端 ALLOWED_SPANS 一致） */
export const DASHBOARD_SPAN_OPTIONS = [3, 4, 5, 6, 7, 8, 12]

/** 代码默认布局（与后端 DashboardService.defaultLayout() 一致） */
export const DEFAULT_DASHBOARD_ITEMS: DashboardLayoutItem[] = [
  { key: 'onlineUsers', span: 6, visible: true },
  { key: 'totalUsers', span: 6, visible: true },
  { key: 'systemMonitor', span: 7, visible: true },
  { key: 'workflow', span: 5, visible: true },
  { key: 'blogLatest', span: 12, visible: true }
]

/**
 * 大屏布局。scope 预留 USER：后续扩展 sys_user 用户级配置后，
 * 后端 get/saveLayout 增加 scope 参数即可，前端契约不变。
 */
export interface DashboardLayout {
  version: number
  scope: 'GLOBAL' | 'USER'
  source?: 'DB' | 'DEFAULT'
  userConfigurable?: boolean
  items: DashboardLayoutItem[]
}

export interface DailyCount {
  date: string
  count: number
}

/** 平台统计（admin） */
export interface DashboardSummary {
  onlineUsers: number
  totalUsers: number
  gatewayRoutes: number
  unreadMessages: number
  userTrend: DailyCount[]
}

/** 工作流统计（workflow） */
export interface WorkflowDashboardSummary {
  todoCount: number
  myApplyCount: number
  initiatedCount: number
  runningCount: number
  todayDoneCount: number
  timeoutCount: number
}

export interface SentinelQpsPoint {
  timestamp: number
  qps: number
  rt: number
}

/** Sentinel 统计（sentinel） */
export interface SentinelDashboardSummary {
  appCount: number
  machineCount: number
  flowRuleCount: number
  degradeRuleCount: number
  qpsPoints: SentinelQpsPoint[]
}

/**
 * Sentinel 接口可用性探测（单体 boot 未内嵌 sentinel 管理模块，接口恒 404）。
 * 首次 404 后记入 sessionStorage，本标签页内不再请求；点「刷新」重探测。
 */
const SENTINEL_PROBE_KEY = 'cloudwaer.dashboard.sentinel'

function sentinelMissing(): boolean {
  try {
    return sessionStorage.getItem(SENTINEL_PROBE_KEY) === 'missing'
  } catch {
    return false
  }
}

/** 手动刷新时重置探测（如单体↔微服务切换后恢复调用） */
export function resetSentinelProbe(): void {
  try {
    sessionStorage.removeItem(SENTINEL_PROBE_KEY)
  } catch {
    // ignore
  }
}

/** 单体模式下跳过 Sentinel 请求 */
export function shouldLoadSentinel(): boolean {
  return !sentinelMissing()
}

/** 博客最新文章（公开读） */
export interface DashboardArticle {
  id: string | number
  title: string
  publishTime?: string | null
}

// ===== API =====

/** 读取大屏布局（未保存时 source=DEFAULT） */
export function getDashboardLayout(): Promise<DashboardLayout> {
  return request.get('/admin/dashboard/layout')
}

/** 保存布局并立即发布为全局默认 */
export function saveDashboardLayout(layout: DashboardLayout): Promise<boolean> {
  return request.put('/admin/dashboard/layout', layout)
}

/** 恢复代码默认布局 */
export function resetDashboardLayout(): Promise<boolean> {
  return request.post('/admin/dashboard/layout/reset')
}

/** 平台统计 */
export function getDashboardSummary(): Promise<DashboardSummary> {
  return request.get('/admin/dashboard/summary')
}

/** 工作流统计 */
export function getWorkflowDashboardSummary(): Promise<WorkflowDashboardSummary> {
  return request.get('/workflow/dashboard/summary')
}

/** Sentinel 统计；单体模式 404 静默降级为 null（不弹 toast、记标记后本会话不再请求） */
export async function getSentinelDashboardSummary(): Promise<SentinelDashboardSummary | null> {
  if (!shouldLoadSentinel()) return null
  try {
    return await request.get('/sentinel/dashboard/summary', { silent: true })
  } catch (e: unknown) {
    const err = e as { response?: { status?: number }; message?: string }
    const status = err?.response?.status
    const notFound = status === 404 || (status == null && String(err?.message || '').includes('不存在'))
    if (notFound) {
      try {
        sessionStorage.setItem(SENTINEL_PROBE_KEY, 'missing')
      } catch {
        // ignore
      }
      return null
    }
    throw e
  }
}

/** 博客最新已发布文章 */
export function getLatestArticles(size = 5): Promise<{ records: DashboardArticle[] }> {
  return request.get('/blog/open/article/list', { params: { current: 1, size } })
}

/** 博客前台文章详情地址（跳转用） */
export function blogArticleUrl(id: string | number): string {
  const origin = import.meta.env.VITE_BLOG_ORIGIN || 'http://localhost:4100'
  return `${origin}/article/${id}`
}
