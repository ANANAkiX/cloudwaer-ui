<script setup lang="ts">
import { ref, computed, watch, onMounted, onBeforeUnmount, nextTick } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import { Search, ArrowRight } from '@element-plus/icons-vue'
import {
  globalSearch,
  listSearchModules,
  type GlobalSearchResult,
  type SearchHit,
  type SearchModuleOption
} from '@/api/search'

const props = defineProps<{
  modelValue: boolean
}>()

const emit = defineEmits<{
  (e: 'update:modelValue', v: boolean): void
}>()

const router = useRouter()
const route = useRoute()
const keyword = ref('')
const loading = ref(false)
const result = ref<GlobalSearchResult | null>(null)
const activeTab = ref<'action' | 'list' | 'detail'>('action')
const inputRef = ref<HTMLInputElement | null>(null)
let timer: ReturnType<typeof setTimeout> | null = null

const moduleOptions = ref<SearchModuleOption[]>([])
let modulesLoaded = false

/** 空态示例（点击直接填入并搜索） */
const EXAMPLES = [
  { label: '@admin 权限', value: '@admin 权限' },
  { label: '@wiki 架构', value: '@wiki 架构' },
  { label: '权限码', value: '权限码' },
  { label: '@blog 白皮书', value: '@blog 白皮书' }
]

const visible = computed({
  get: () => props.modelValue,
  set: v => emit('update:modelValue', v)
})

const focusInput = async () => {
  await nextTick()
  await nextTick()
  inputRef.value?.focus()
  inputRef.value?.select()
}

const groups = computed(() => {
  const r = result.value
  return [
    { key: 'action' as const, label: '操作', items: r?.actions || [] },
    { key: 'list' as const, label: '列表', items: r?.lists || [] },
    { key: 'detail' as const, label: '详情', items: r?.details || [] }
  ]
})

const activeItems = computed(() => groups.value.find(g => g.key === activeTab.value)?.items || [])

const hasAny = computed(() => groups.value.some(g => g.items.length > 0))

const selectedModules = computed(() => {
  const matches = keyword.value.match(/(?:^|\s)@([a-zA-Z][a-zA-Z0-9_-]+)/g) || []
  const set = new Set(matches.map(m => m.trim().slice(1).toLowerCase()))
  return Array.from(set)
})

/** 横向 tag：始终展示可搜模块；@xxx 时过滤并高亮 */
const mentionQuery = computed(() => {
  const m = keyword.value.match(/(?:^|\s)@([a-zA-Z0-9_-]*)$/)
  return m ? (m[1] || '').toLowerCase() : null
})

const visibleModuleTags = computed(() => {
  const q = mentionQuery.value
  if (q == null) return moduleOptions.value
  return moduleOptions.value.filter(
    m =>
      m.module.toLowerCase().includes(q) ||
      (m.title || '').toLowerCase().includes(q)
  )
})

const ensureModules = async () => {
  if (modulesLoaded && moduleOptions.value.length) return
  try {
    moduleOptions.value = (await listSearchModules()) || []
    modulesLoaded = true
  }
  catch {
    moduleOptions.value = []
  }
}

const parseQuery = (raw: string) => {
  const modules: string[] = []
  const re = /(?:^|\s)@([a-zA-Z][a-zA-Z0-9_-]*)/g
  let m: RegExpExecArray | null
  while ((m = re.exec(raw)) !== null) {
    const mod = m[1].toLowerCase()
    if (mod && !modules.includes(mod)) modules.push(mod)
  }
  const text = raw
    .replace(/(?:^|\s)@[a-zA-Z0-9_-]*/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  return { keyword: text, modules }
}

const doSearch = async () => {
  if (mentionQuery.value !== null && keyword.value.trim().endsWith('@')) {
    // 仅在输入未完成的裸 @ 时不搜
    const tail = keyword.value.trim()
    if (/@$/.test(tail)) return
  }
  const parsed = parseQuery(keyword.value)
  if (!parsed.keyword) {
    result.value = null
    return
  }
  loading.value = true
  try {
    const data = await globalSearch({
      keyword: parsed.keyword,
      modules: parsed.modules.length ? parsed.modules.join(',') : undefined,
      limit: 8
    })
    result.value = data
    const first = groups.value.find(g => g.items.length > 0)
    activeTab.value = first ? first.key : 'action'
  }
  finally {
    loading.value = false
  }
}

const scheduleSearch = () => {
  if (timer) clearTimeout(timer)
  timer = setTimeout(() => {
    doSearch()
  }, 300)
}

watch(keyword, () => {
  const isBareAt = /(?:^|\s)@$/.test(keyword.value)
  if (isBareAt) {
    result.value = null
    ensureModules()
    if (timer) clearTimeout(timer)
    return
  }
  scheduleSearch()
})

watch(visible, v => {
  if (v) {
    keyword.value = ''
    result.value = null
    focusInput()
    ensureModules()
  }
})

/** 点横向模块 tag：追加/移除 @module */
const toggleModuleTag = (mod: SearchModuleOption) => {
  const key = mod.module.toLowerCase()
  const token = `@${key}`
  const parts = keyword.value.split(/\s+/).filter(Boolean)
  const idx = parts.findIndex(t => t.toLowerCase() === token)
  let next: string[]
  if (idx >= 0) {
    next = parts.filter((_, i) => i !== idx)
  }
  else {
    // 去掉未完成的 @xxx 片段后追加
    next = parts.filter(t => !/^@[a-zA-Z0-9_-]*$/.test(t) || t.length > 1)
    next = parts.filter(t => !(t.startsWith('@') && t.length <= 1))
    next = [...parts.filter(t => t !== token && !/^@$/.test(t)), token]
    // 去重
    next = Array.from(new Set(next.map(t => t.toLowerCase())))
    // 保留原大小写模块名
    next = next.map(t => {
      const hit = moduleOptions.value.find(m => `@${m.module}`.toLowerCase() === t)
      return hit ? `@${hit.module}` : t
    })
  }
  keyword.value = next.length ? `${next.join(' ')} ` : ''
  nextTick(() => inputRef.value?.focus())
  scheduleSearch()
}

const applyExample = (value: string) => {
  keyword.value = value
  nextTick(() => {
    inputRef.value?.focus()
    scheduleSearch()
  })
}

const clearKeyword = () => {
  keyword.value = ''
  result.value = null
  nextTick(() => inputRef.value?.focus())
}

const removeModuleFilter = (mod: string) => {
  const key = mod.toLowerCase()
  keyword.value = keyword.value
    .split(/\s+/)
    .filter(t => t.toLowerCase() !== `@${key}`)
    .join(' ')
    .trim()
  if (keyword.value) keyword.value += ' '
  scheduleSearch()
}

const onInputKeydown = (e: KeyboardEvent) => {
  if (e.key === 'Escape') {
    visible.value = false
  }
}

const isSearchHotkey = (e: KeyboardEvent) => {
  const key = e.key.toLowerCase()
  return (e.ctrlKey || e.metaKey) && e.shiftKey && key === 's'
}

const onGlobalKeydown = (e: KeyboardEvent) => {
  if (!isSearchHotkey(e)) return
  e.preventDefault()
  e.stopPropagation()
  visible.value = !visible.value
}

onMounted(() => {
  window.addEventListener('keydown', onGlobalKeydown)
})

onBeforeUnmount(() => {
  if (timer) clearTimeout(timer)
  window.removeEventListener('keydown', onGlobalKeydown)
})

const onSelect = async (hit: SearchHit) => {
  if (!hit.route) return
  visible.value = false
  const raw = hit.route.trim()
  const full = raw.startsWith('/') ? raw : `/${raw}`
  const qIdx = full.indexOf('?')
  const pathname = qIdx >= 0 ? full.slice(0, qIdx) : full
  const query: Record<string, string> = {}
  if (qIdx >= 0) {
    new URLSearchParams(full.slice(qIdx + 1)).forEach((value, key) => {
      query[key] = value
    })
  }

  const samePath = pathname === route.path
  const sameQuery =
    Object.keys(query).length === Object.keys(route.query).length &&
    Object.entries(query).every(([k, v]) => String(route.query[k] ?? '') === v)
  if (samePath && sameQuery) return

  try {
    const resolved = router.resolve({ path: pathname, query })
    if (resolved.matched.length === 0 || resolved.name === 'CatchAll') {
      const { reloadRoutes } = await import('@/router')
      await reloadRoutes()
    }
    await router.push({ path: pathname, query })
  }
  catch (e) {
    console.error('搜索跳转失败:', full, e)
  }
}

const parsed = computed(() => parseQuery(keyword.value))
const showEmpty = computed(() => !result.value && !loading.value)
</script>

<template>
  <el-dialog
    v-model="visible"
    class="search-palette-dialog"
    width="min(640px, 94vw)"
    :show-close="false"
    append-to-body
    @keydown="(e: KeyboardEvent) => e.key === 'Escape' && (visible = false)"
    @opened="focusInput"
  >
    <!-- 卡片式标题栏：对齐管理页 el-card header -->
    <template #header>
      <div class="palette-card-head">
        <div class="palette-title-row">
          <span class="palette-title">全局搜索</span>
          <span class="palette-hint">Ctrl+Shift+S · Esc</span>
        </div>

        <div class="palette-input-row">
          <el-icon class="palette-input-icon"><Search /></el-icon>
          <input
            ref="inputRef"
            v-model="keyword"
            class="palette-input"
            placeholder="搜点什么…"
            autocomplete="off"
            @keydown="onInputKeydown"
          />
          <button
            v-if="keyword"
            type="button"
            class="palette-clear"
            title="清空"
            @click="clearKeyword"
          >
            ×
          </button>
        </div>

        <!-- 横向模块 tag（工具条风格） -->
        <div class="palette-toolbar">
          <span class="toolbar-label">模块</span>
          <button
            v-for="m in visibleModuleTags"
            :key="m.module"
            type="button"
            class="module-tag"
            :class="{ active: selectedModules.includes(m.module) }"
            :title="`${m.title} · ${m.sourceCount} 源`"
            @click="toggleModuleTag(m)"
          >
            @{{ m.module }}
          </button>
          <span v-if="selectedModules.length" class="toolbar-tip">点击可取消筛选</span>
        </div>

        <!-- 已选模块 chips（可删） -->
        <div v-if="selectedModules.length" class="palette-filters">
          <button
            v-for="m in selectedModules"
            :key="m"
            type="button"
            class="filter-chip"
            :title="`移除 @${m}`"
            @click="removeModuleFilter(m)"
          >
            @{{ m }} ×
          </button>
        </div>
      </div>
    </template>

    <div v-loading="loading" class="palette-stage">
      <!-- 有结果 -->
      <template v-if="result">
        <div class="palette-tabs">
          <button
            v-for="g in groups"
            :key="g.key"
            type="button"
            class="palette-tab"
            :class="{ active: activeTab === g.key }"
            :disabled="g.items.length === 0"
            @click="activeTab = g.key"
          >
            {{ g.label }}
            <span class="palette-tab-count">{{ g.items.length }}</span>
          </button>
        </div>

        <div v-if="!hasAny && !loading" class="palette-empty">
          未找到与「{{ parsed.keyword }}」相关的内容
        </div>

        <ul v-else class="palette-list">
          <li
            v-for="hit in activeItems"
            :key="`${hit.sourceKey}-${hit.id}`"
            class="palette-item"
            @click="onSelect(hit)"
          >
            <div class="palette-item-main">
              <div class="palette-item-title">{{ hit.title }}</div>
              <div class="palette-item-snippet">{{ hit.snippet }}</div>
            </div>
            <div class="palette-item-meta">
              <span class="palette-item-module">{{ hit.module }}</span>
              <el-icon class="palette-item-arrow"><ArrowRight /></el-icon>
            </div>
          </li>
        </ul>
      </template>

      <!-- 空态：示例 chip，对齐系统工具条 -->
      <div v-else class="palette-empty-state">
        <div class="empty-label">最近可试</div>
        <div class="example-chips">
          <button
            v-for="ex in EXAMPLES"
            :key="ex.value"
            type="button"
            class="example-chip"
            @click="applyExample(ex.value)"
          >
            {{ ex.label }}
          </button>
        </div>
        <p class="empty-hint">
          用 <code>@模块</code> 限定范围，或直接输入关键词
        </p>
      </div>
    </div>
  </el-dialog>
</template>

<style scoped>
/* ========== 标题栏（对齐 el-card header） ========== */
.palette-card-head {
  display: flex;
  flex-direction: column;
  gap: 10px;
  width: 100%;
}

.palette-title-row {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 12px;
}

.palette-title {
  font-size: 15px;
  font-weight: 600;
  color: var(--cw-text);
  letter-spacing: 0.01em;
}

.palette-hint {
  font-size: 11px;
  color: var(--el-text-color-secondary);
  flex-shrink: 0;
}

.palette-input-row {
  display: flex;
  align-items: center;
  gap: 8px;
  height: 40px;
  padding: 0 12px;
  background: color-mix(in srgb, var(--cw-text) 4%, var(--cw-surface));
  border: 1px solid var(--cw-border);
  border-radius: 8px;
}

.palette-input-row:focus-within {
  border-color: var(--cw-accent);
  background: var(--cw-surface);
}

.palette-input-icon {
  color: var(--el-text-color-secondary);
  font-size: 16px;
  flex-shrink: 0;
}

.palette-input {
  flex: 1;
  min-width: 0;
  border: none;
  outline: none;
  background: transparent;
  color: var(--cw-text);
  font-size: 14px;
}

.palette-input::placeholder {
  color: var(--el-text-color-secondary);
}

.palette-clear {
  border: none;
  background: transparent;
  color: var(--el-text-color-secondary);
  font-size: 16px;
  line-height: 1;
  cursor: pointer;
  padding: 0 2px;
}

.palette-clear:hover {
  color: var(--cw-text);
}

/* ========== 横向模块 tag 工具条 ========== */
.palette-toolbar {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
}

.toolbar-label {
  font-size: 11px;
  color: var(--el-text-color-secondary);
  margin-right: 2px;
}

.module-tag {
  border: 1px solid var(--cw-border);
  background: var(--cw-surface);
  color: var(--cw-text);
  border-radius: 6px;
  padding: 3px 10px;
  font-size: 12px;
  cursor: pointer;
  transition: all 0.15s ease;
}

.module-tag:hover {
  border-color: color-mix(in srgb, var(--cw-accent) 45%, var(--cw-border));
  color: var(--cw-accent);
}

.module-tag.active {
  border-color: var(--cw-accent);
  background: var(--cw-control-bg);
  color: var(--cw-accent);
  font-weight: 500;
}

.toolbar-tip {
  font-size: 11px;
  color: var(--el-text-color-secondary);
  margin-left: 4px;
}

.palette-filters {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.filter-chip {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  border: 1px solid color-mix(in srgb, var(--cw-accent) 40%, transparent);
  background: var(--cw-control-bg);
  color: var(--cw-accent);
  border-radius: 999px;
  padding: 2px 10px;
  font-size: 12px;
  cursor: pointer;
}

/* ========== 内容区固定高度 ========== */
.palette-stage {
  position: relative;
  height: 260px;
  overflow: auto;
}

/* ========== 分组 tab ========== */
.palette-tabs {
  display: flex;
  gap: 8px;
  margin-bottom: 12px;
  padding-bottom: 10px;
  border-bottom: 1px solid var(--cw-border);
}

.palette-tab {
  border: 1px solid var(--cw-border);
  background: var(--cw-surface);
  color: var(--cw-text);
  border-radius: 999px;
  padding: 4px 12px;
  font-size: 12px;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.palette-tab.active {
  border-color: var(--cw-accent);
  color: var(--cw-accent);
  background: var(--cw-control-bg);
}

.palette-tab:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}

.palette-tab-count {
  font-size: 11px;
  opacity: 0.75;
}

/* ========== 结果列表 ========== */
.palette-list {
  list-style: none;
  margin: 0;
  padding: 0;
}

.palette-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 10px 12px;
  border-radius: 8px;
  cursor: pointer;
}

.palette-item:hover {
  background: color-mix(in srgb, var(--cw-text) 6%, var(--cw-surface));
}

.palette-item-main {
  min-width: 0;
  flex: 1;
}

.palette-item-title {
  font-size: 14px;
  font-weight: 500;
  color: var(--cw-text);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.palette-item-snippet {
  margin-top: 2px;
  font-size: 12px;
  color: var(--el-text-color-secondary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.palette-item-meta {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-shrink: 0;
}

.palette-item-module {
  font-size: 11px;
  color: var(--el-text-color-secondary);
  background: color-mix(in srgb, var(--cw-text) 6%, var(--cw-surface));
  border-radius: 4px;
  padding: 2px 6px;
}

.palette-item-arrow {
  color: var(--el-text-color-secondary);
  font-size: 14px;
}

.palette-empty {
  padding: 40px 12px;
  text-align: center;
  color: var(--el-text-color-secondary);
  font-size: 13px;
}

/* ========== 空态示例 ========== */
.palette-empty-state {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 12px;
  padding: 8px 4px;
}

.empty-label {
  font-size: 12px;
  font-weight: 500;
  color: var(--el-text-color-secondary);
}

.example-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.example-chip {
  border: 1px solid var(--cw-border);
  background: var(--cw-surface);
  color: var(--cw-text);
  border-radius: 6px;
  padding: 6px 12px;
  font-size: 13px;
  cursor: pointer;
  transition: all 0.15s ease;
}

.example-chip:hover {
  border-color: var(--cw-accent);
  color: var(--cw-accent);
  background: var(--cw-control-bg);
}

.empty-hint {
  margin: 0;
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.empty-hint code {
  background: color-mix(in srgb, var(--cw-text) 6%, var(--cw-surface));
  padding: 1px 6px;
  border-radius: 4px;
  font-size: 12px;
}
</style>

<!-- append-to-body：全局样式 + --cw-* -->
<style>
.search-palette-dialog {
  --el-dialog-bg-color: var(--cw-surface);
  border-radius: 12px;
  padding: 0;
  overflow: visible;
}

.search-palette-dialog .el-dialog {
  background: var(--cw-surface);
  color: var(--cw-text);
  overflow: visible;
  border-radius: 12px;
}

.search-palette-dialog .el-dialog__header {
  padding: 14px 16px 12px;
  margin-right: 0;
  border-bottom: 1px solid var(--cw-border);
  background: var(--cw-surface);
  color: var(--cw-text);
  overflow: visible;
  position: relative;
  z-index: 1;
}

.search-palette-dialog .el-dialog__body {
  padding: 12px 16px 16px;
  color: var(--cw-text);
  background: var(--cw-surface);
}

.search-palette-dialog .el-overlay {
  background-color: rgba(0, 0, 0, 0.45);
}
</style>
