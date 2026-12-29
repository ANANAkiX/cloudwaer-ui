<template>
  <div class="job-log-viewer">
    <div class="log-toolbar">
      <span class="log-meta">{{ meta }}</span>
      <div class="log-actions">
        <el-checkbox v-model="wrap" size="small">自动换行</el-checkbox>
        <el-button size="small" :disabled="loading || !content" @click="copyLog">复制</el-button>
      </div>
    </div>

    <div class="log-box" :class="{ 'is-wrap': wrap }">
      <!-- 加载中：骨架 + 提示，避免只有一行「加载中…」悬在空框里 -->
      <div v-if="loading" class="log-loading">
        <el-skeleton animated :rows="6" />
        <span>正在拉取执行日志…</span>
      </div>

      <div v-else-if="!lines.length" class="log-empty-state">
        <el-empty :description="emptyText" :image-size="80" />
      </div>

      <template v-else>
        <div v-for="(line, idx) in lines" :key="idx" class="log-line" :class="line.kind">
          <span v-if="line.time" class="log-time">{{ line.time }}</span>
          <span class="log-text">
            <span v-if="line.tag" class="log-tag">{{ line.tag }}</span>
            <span v-for="(part, i) in line.parts" :key="i" :class="part.cls">{{ part.text }}</span>
          </span>
        </div>
      </template>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { ElMessage } from 'element-plus'
import '@/styles/job-log.css'

const props = defineProps<{
  /** 日志正文（上游是带 <br> 的整串文本） */
  content: string
  /** 是否正在拉取 */
  loading: boolean
  /** 空态文案 */
  emptyText?: string
}>()

const wrap = ref(true)

type LogPart = { text: string; cls: string }

type ParsedLine = { time?: string; tag?: string; msg: string; kind?: string; parts: LogPart[] }

const LEVEL_CLASS: Record<string, string> = {
  ERROR: 'lv-error',
  WARN: 'lv-warn',
  INFO: 'lv-info',
  DEBUG: 'lv-debug'
}

/** 上游执行日志是带 <br> 的整串文本，先还原成纯文本 */
const plainLog = (raw: string) =>
  (raw || '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')

/** 把一行正文切成带颜色的小段：日志级别、handleCode、handleMsg、Result 标签 */
const highlight = (msg: string): LogPart[] => {
  const parts: LogPart[] = []
  const re = /(ERROR|WARN|INFO|DEBUG)|(handleCode=(\d+))|(handleMsg\s*=\s*[^,]*)|(Result:)|(Param:)/g
  let last = 0
  let m: RegExpExecArray | null
  while ((m = re.exec(msg)) !== null) {
    if (m.index > last) parts.push({ text: msg.slice(last, m.index), cls: '' })
    if (m[1]) parts.push({ text: m[1], cls: LEVEL_CLASS[m[1]] || '' })
    else if (m[2]) parts.push({ text: m[2], cls: m[3] === '200' ? 'code-ok' : 'code-bad' })
    else if (m[4]) parts.push({ text: m[4], cls: 'kv' })
    else if (m[5]) parts.push({ text: m[5], cls: 'label' })
    else if (m[6]) parts.push({ text: m[6], cls: 'label' })
    last = re.lastIndex
  }
  if (last < msg.length) parts.push({ text: msg.slice(last), cls: '' })
  return parts
}

/** 逐行拆解出时间、来源标签、内容，并按内容打标用于着色 */
const lines = computed<ParsedLine[]>(() => {
  const text = plainLog(props.content)
  if (!text.trim()) return []
  const merged: string[] = []
  for (const raw of text
    .split('\n')
    .map((l) => l.trimEnd())
    .filter((l) => l.length > 0)) {
    const prevIdx = merged.length - 1
    // 上游一行是「时间 [线程]-[行号]-[logger] <br> 正文」，转换后标签会单独成行，这里并回去
    if (prevIdx >= 0 && /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}\s+(\[[^\]]*\]-?){1,3}$/.test(merged[prevIdx])) {
      merged[prevIdx] = merged[prevIdx] + ' ' + raw.trim()
    } else {
      merged.push(raw)
    }
  }
  return merged.map((line) => {
    const withTime = line.match(/^(\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2})\s*(.*)$/)
    const time = withTime ? withTime[1] : undefined
    let body = withTime ? withTime[2] : line

    let tag = ''
    const withTag = body.match(/^((?:\[[^\]]*\]-?){1,3})\s*(.*)$/)
    if (withTag) {
      tag = withTag[1]
      body = withTag[2]
    }

    const kind = /job execute (start|end)|job callback finish|^-{3,}/.test(body)
      ? 'sep'
      : /handleCode=200/.test(body)
        ? 'ok'
        : /handleCode=(?!200)\d+/.test(body)
          ? 'bad'
          : ''
    return { time, tag, msg: body, kind, parts: highlight(body) }
  })
})

const meta = computed(() => {
  if (props.loading) return '加载中'
  return lines.value.length ? `共 ${lines.value.length} 行` : ''
})

const emptyText = computed(() => props.emptyText || '暂无日志内容')

const copyLog = async () => {
  try {
    await navigator.clipboard.writeText(plainLog(props.content))
    ElMessage.success('已复制')
  } catch {
    ElMessage.warning('复制失败，请手动选择文本')
  }
}
</script>
