import request from './request.ts'

/**
 * MQ 连接配置（后端 sys_mq_config）
 */
export interface MqConfigInfo {
  id?: string
  name: string
  managementUrl: string
  username: string
  /** 编辑时留空表示不修改；列表不回显 */
  password?: string
  description?: string
  isActive?: number
}

/** 配置列表（不含密码） */
export function listMqConfigs(): Promise<MqConfigInfo[]> {
  return request({ url: '/admin/mq-config/list', method: 'get' })
}

/** 新增配置 */
export function saveMqConfig(data: MqConfigInfo): Promise<boolean> {
  return request({ url: '/admin/mq-config/save', method: 'post', data })
}

/** 更新配置（密码留空不修改） */
export function updateMqConfig(data: MqConfigInfo): Promise<boolean> {
  return request({ url: '/admin/mq-config/update', method: 'put', data })
}

/** 删除配置 */
export function deleteMqConfig(id: string): Promise<boolean> {
  return request({ url: '/admin/mq-config/delete', method: 'delete', params: { id } })
}

/** 激活配置（全局仅一条） */
export function activateMqConfig(id: string): Promise<boolean> {
  return request({ url: '/admin/mq-config/activate', method: 'post', params: { id } })
}

/** 测试连接，返回 { version } */
export function testMqConfig(data: MqConfigInfo): Promise<{ version: string }> {
  return request({ url: '/admin/mq-config/test', method: 'post', data })
}
