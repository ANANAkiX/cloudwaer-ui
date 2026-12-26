import request from './request.ts'

/** 统一按 form 提交：上游调度中心接口用 @RequestParam 接收 */
const post = (url: string, data?: Record<string, any>, silent = false) => {
  const body = new URLSearchParams()
  Object.entries(data || {}).forEach(([k, v]) => {
    if (v !== undefined && v !== null) body.append(k, String(v))
  })
  return request.post(url, body, silent ? ({ silent: true } as any) : undefined)
}

const get = (url: string, params?: Record<string, any>) => request.get(url, { params })

export interface JobGroup {
  id?: number
  appname: string
  title: string
  addressType: number
  addressList?: string
  registryList?: string[]
  updateTime?: string
}

export interface JobInfo {
  id?: number
  jobGroup: number
  jobDesc: string
  author?: string
  alarmEmail?: string
  scheduleType: 'NONE' | 'CRON' | 'FIX_RATE'
  scheduleConf?: string
  /** 运行模式；不用 GLUE，固定 BEAN（上游对非法值报“运行模式非法”） */
  glueType?: string
  /** 调度过期策略，上游必填：DO_NOTHING / FIRE_ONCE / IGNORE */
  misfireStrategy?: string
  executorHandler: string
  executorParam?: string
  executorRouteStrategy?: string
  executorBlockStrategy?: string
  executorTimeout?: number
  executorFailRetryCount?: number
  triggerStatus?: number
  triggerLastTime?: number
  triggerNextTime?: number
}

export interface JobLogItem {
  id: number
  jobGroup: number
  jobId: number
  executorAddress?: string
  executorHandler?: string
  executorParam?: string
  triggerTime?: string
  triggerCode?: number
  triggerMsg?: string
  handleTime?: string
  handleCode?: number
  handleMsg?: string
  alarmStatus?: number
}

export interface JobPageResult<T> {
  recordsTotal: number
  recordsFiltered: number
  data: T[]
}

/** 执行器组 */
export const jobGroupApi = {
  page: (params: { current: number; size: number; appname?: string; title?: string }) =>
    post('/job/jobgroup/pageList', {
      start: (params.current - 1) * params.size,
      length: params.size,
      appname: params.appname ?? '',
      title: params.title ?? ''
    }) as Promise<JobPageResult<JobGroup>>,
  list: () =>
    post('/job/jobgroup/pageList', { start: 0, length: 200, appname: '', title: '' }) as Promise<
      JobPageResult<JobGroup>
    >,
  save: (data: JobGroup) => post('/job/jobgroup/save', data as any),
  update: (data: JobGroup) => post('/job/jobgroup/update', data as any),
  remove: (id: number) => post('/job/jobgroup/remove', { id })
}

/** 任务 */
export const jobInfoApi = {
  page: (params: {
    current: number
    size: number
    jobGroup?: number
    jobDesc?: string
    executorHandler?: string
    author?: string
    triggerStatus?: number
    /** 是否把业务侧登记的一次性任务（内部维护）一并查出来，默认 false 只看常规任务 */
    includeOnce?: boolean
  }) =>
    post('/job/jobinfo/pageList', {
      start: (params.current - 1) * params.size,
      length: params.size,
      jobGroup: params.jobGroup ?? -1,
      triggerStatus: params.triggerStatus ?? -1,
      jobDesc: params.jobDesc ?? '',
      executorHandler: params.executorHandler ?? '',
      // 上游该参数为必填，缺省会 400（Missing request parameter 'author'）
      author: params.author ?? '',
      includeOnce: params.includeOnce === true
    }) as Promise<JobPageResult<JobInfo>>,
  add: (data: JobInfo) => post('/job/jobinfo/add', data as any),
  update: (data: JobInfo) => post('/job/jobinfo/update', data as any),
  remove: (id: number) => post('/job/jobinfo/remove', { id }),
  start: (id: number) => post('/job/jobinfo/start', { id }),
  stop: (id: number) => post('/job/jobinfo/stop', { id }),
  // 上游 addressList 为必填，留空表示按执行器注册地址路由
  trigger: (id: number, executorParam?: string) =>
    post('/job/jobinfo/trigger', { id, executorParam: executorParam ?? '', addressList: '' }),
  /** 某执行器已上报的 JobHandler 名单（前端下拉数据源） */
  handlers: (jobGroup: number) => get('/job/jobhandler/list', { jobGroup }) as Promise<string[]>,
  nextTriggerTime: (scheduleType: string, scheduleConf: string) =>
    post('/job/jobinfo/nextTriggerTime', { scheduleType, scheduleConf }) as Promise<string[]>
}

/** 执行日志 */
export const jobLogApi = {
  page: (params: {
    current: number
    size: number
    jobGroup?: number
    jobId?: number
    logStatus?: number
    filterTime?: string
  }) =>
    post('/job/joblog/pageList', {
      start: (params.current - 1) * params.size,
      length: params.size,
      jobGroup: params.jobGroup ?? -1,
      jobId: params.jobId ?? 0,
      logStatus: params.logStatus ?? -1,
      filterTime: params.filterTime ?? ''
    }) as Promise<JobPageResult<JobLogItem>>,
  jobsByGroup: (jobGroup: number) =>
    post('/job/joblog/getJobsByGroup', { jobGroup }) as Promise<JobInfo[]>,
  detailCat: (logId: number, fromLineNum: number) =>
    // silent：执行器不在线时上游会抛异常，页面自行降级提示，避免弹原始报错
    post('/job/joblog/logDetailCat', { logId, fromLineNum }, true) as Promise<{
      fromLineNum: number
      toLineNum: number
      logContent: string
      isEnd: boolean
    }>,
  kill: (id: number) => post('/job/joblog/logKill', { id }),
  clear: (params: { jobGroup?: number; jobId?: number; type: number }) =>
    post('/job/joblog/clearLog', {
      jobGroup: params.jobGroup ?? -1,
      jobId: params.jobId ?? 0,
      type: params.type
    })
}

/** 调度概览 */
export const jobDashboardApi = {
  chartInfo: (startDate: string, endDate: string) =>
    get('/job/chartInfo', { startDate, endDate }) as Promise<{
      triggerDayList: string[]
      triggerDayCountRunningList: number[]
      triggerDayCountSucList: number[]
      triggerDayCountFailList: number[]
      triggerCountRunningTotal: number
      triggerCountSucTotal: number
      triggerCountFailTotal: number
    }>,
  /** 统计 + 任务列表（含最近一次执行结果） */
  overview: (includeOnce = false) =>
    get('/job/dashboard/overview', { includeOnce }) as Promise<{
      job: { total: number; running: number; stopped: number; onceCount: number }
      today: { triggerCount: number; successCount: number; failCount: number; runningCount: number }
      executor: { groupCount: number; onlineCount: number }
      trend: { days: string[]; suc: number[]; fail: number[]; running: number[] }
      jobs: JobOverviewRow[]
    }>
}

export interface JobOverviewRow {
  id: number
  jobGroup: number
  jobDesc: string
  executorHandler: string
  triggerStatus: number
  triggerNextTime: number
  glueRemark?: string
  groupTitle?: string
  lastTriggerTime?: string
  lastHandleCode?: number
  lastHandleTime?: string
  lastDuration?: number
}
