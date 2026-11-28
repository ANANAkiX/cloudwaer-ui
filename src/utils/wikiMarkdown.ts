import { marked } from 'marked'
import mermaid from 'mermaid'

let mermaidReady = false

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

/** 纯 SVG 文档（整篇就是 <svg>…）包装为可预览 HTML */
function wrapBareSvg(src: string): string | null {
  const t = src.trim()
  if (!/^<svg[\s>]/i.test(t)) return null
  if (!/<\/svg>\s*$/i.test(t)) return null
  return `<div class="wiki-svg-block">${t}</div>`
}

function isMermaidLang(lang: string | undefined | null): boolean {
  return (lang || '').trim().toLowerCase() === 'mermaid'
}

/** marked v17 code token（兼容 text/lang 字段） */
type CodeToken = { text: string; lang?: string | null }

const renderer = {
  code({ text, lang }: CodeToken): string {
    if (isMermaidLang(lang ?? undefined)) {
      return `<pre class="mermaid">${escapeHtml(text)}</pre>`
    }
    const l = (lang || '').trim()
    const cls = l ? `language-${escapeHtml(l)}` : ''
    const dataLang = l ? ` data-lang="${escapeHtml(l)}"` : ''
    return `<pre${dataLang}><code class="${cls}">${escapeHtml(text)}</code></pre>`
  }
}

marked.use({ renderer, gfm: true, breaks: false })

export function ensureMermaid(): void {
  if (mermaidReady) return
  mermaid.initialize({
    startOnLoad: false,
    securityLevel: 'strict',
    theme: window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'default',
    fontFamily: "inherit, -apple-system, 'PingFang SC', 'Microsoft YaHei', sans-serif"
  })
  mermaidReady = true
}

/** Markdown → HTML；识别 ```mermaid 与整篇裸 SVG */
export function renderWikiMarkdown(src: string): string {
  const bare = wrapBareSvg(src || '')
  if (bare) return bare
  try {
    return marked.parse(src || '') as string
  } catch {
    return ''
  }
}

/**
 * 渲染容器内所有 .mermaid 节点。
 * 每次 content 变化后调用；失败时保留源码可读。
 */
export async function renderMermaidIn(container: HTMLElement | null): Promise<void> {
  if (!container) return
  const nodes = Array.from(container.querySelectorAll<HTMLElement>('pre.mermaid'))
  if (!nodes.length) return
  ensureMermaid()
  for (const node of nodes) {
    if (node.dataset.rendered === '1') continue
    const raw = node.textContent || ''
    if (!raw.trim()) continue
    try {
      const { svg } = await mermaid.render(`mmd-${Math.random().toString(36).slice(2, 10)}`, raw)
      node.innerHTML = svg
      node.classList.add('mermaid-rendered')
      node.dataset.rendered = '1'
    } catch (e) {
      console.warn('mermaid render failed', e)
      node.classList.add('mermaid-error')
      node.dataset.rendered = '1'
      node.textContent = raw
    }
  }
}

/** 供 ShareView / DocManagement 在 v-html 更新后调用 */
export async function renderWikiHtmlIn(root: HTMLElement | null): Promise<void> {
  await renderMermaidIn(root)
}
