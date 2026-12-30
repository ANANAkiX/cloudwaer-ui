import request from './request.ts'

/** MQ 消息日志（send/consume/exec） */

export interface MqLogRow {
  id: number
  logType: 'send' | 'consume' | 'exec'
  topic?: string
  tag?: string
  payload?: string
  result: 'success' | 'failed'
  errorMsg?: string
  source?: string
  consumer?: string
  detail?: string
  costMs?: number
  createTime?: string
}

export interface MqLogPage {
  records: MqLogRow[]
  total: number
  size: number
  current: number
  pages: number
}

export function getMqLogPage(params: {
  pageNum: number
  pageSize: number
  logType?: string
  topic?: string
  result?: string
}) {
  return request({ url: '/mq/log/list', method: 'get', params })
}
