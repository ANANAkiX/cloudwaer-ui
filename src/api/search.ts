import request from './request.ts'

/** 全局检索命中 */
export interface SearchHit {
  id?: string
  sourceKey?: string
  module?: string
  sourceType?: string
  title?: string
  snippet?: string
  route?: string
  score?: number
  icon?: string
  extra?: Record<string, unknown>
}

/** 全局检索结果 */
export interface GlobalSearchResult {
  keyword?: string
  total?: number
  costMs?: number
  actions?: SearchHit[]
  lists?: SearchHit[]
  details?: SearchHit[]
}

/** 可检索字段 */
export interface SearchField {
  id?: string
  sourceKey?: string
  fieldKey?: string
  columnName?: string
  label?: string
  matchMode?: string
  boost?: number
  enabled?: number
  sort?: number
}

/** 检索源 */
export interface SearchSource {
  id?: string
  sourceKey: string
  module: string
  sourceType: string
  title: string
  description?: string
  routePath?: string
  icon?: string
  weight?: number
  enabled?: number
  engine?: string
  indexName?: string
  permissionCode?: string
  /** 模块私有扩展 JSON（owner / feignPath） */
  configJson?: string
  fields?: SearchField[]
}

export interface SearchSourceSave {
  source: SearchSource
  fields?: SearchField[]
}

/** 可检索模块（@ 提及下拉） */
export interface SearchModuleOption {
  module: string
  title: string
  sourceCount: number
  icon?: string
}

/** 顶栏全局搜索 */
export function globalSearch(params: {
  keyword: string
  modules?: string
  sourceKeys?: string
  types?: string
  limit?: number
}): Promise<GlobalSearchResult> {
  return request({
    url: '/search/global',
    method: 'get',
    params
  })
}

/** 可检索模块列表（@ 下拉，登录即可） */
export function listSearchModules(): Promise<SearchModuleOption[]> {
  return request({
    url: '/search/modules',
    method: 'get'
  })
}

/** 检索源列表 */
export function listSearchSources(module?: string): Promise<SearchSource[]> {
  return request({
    url: '/search/source/list',
    method: 'get',
    params: module ? { module } : undefined
  })
}

/** 保存检索源与字段 */
export function saveSearchSource(data: SearchSourceSave): Promise<boolean> {
  return request({
    url: '/search/source/save',
    method: 'post',
    data
  })
}

/** 启用/停用检索源 */
export function toggleSearchSource(sourceKey: string, enabled: number): Promise<boolean> {
  return request({
    url: '/search/source/toggle',
    method: 'post',
    params: { sourceKey, enabled }
  })
}
