import request from './request.ts'

/** 请求日志记录 */
export interface RequestLogItem {
  id?: number
  service: string
  ip: string
  httpMethod: string
  uri: string
  className: string
  methodName: string
  success: boolean
  level: string
  error: string
  createTime: string
}

/** 分页结果 */
export interface RequestLogPage {
  records: RequestLogItem[]
  total: number
  current: number
  size: number
  pages: number
}

/** 查询条件 */
export interface RequestLogQuery {
  current?: number
  size?: number
  service?: string
  level?: string
  keyword?: string
  startTime?: number
  endTime?: number
}

/** 分页查询 */
export const pageRequestLog = (params: RequestLogQuery): Promise<RequestLogPage> => {
  return request({
    url: '/admin/request-log/page',
    method: 'get',
    params
  })
}

/** 服务名下拉（去重） */
export const listRequestLogServices = (): Promise<string[]> => {
  return request({
    url: '/admin/request-log/services',
    method: 'get'
  })
}

/** 导出 Excel（当前筛选条件，全量上限 5000 条） */
export const exportRequestLog = async (params: RequestLogQuery): Promise<void> => {
  const blob = await request({
    url: '/admin/request-log/export',
    method: 'get',
    params,
    responseType: 'blob'
  })
  const url = URL.createObjectURL(blob as Blob)
  const link = document.createElement('a')
  link.href = url
  link.download = `request-log-${new Date().getTime()}.xlsx`
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}
