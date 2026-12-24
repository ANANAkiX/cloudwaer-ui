<script setup lang="ts">
import { computed } from 'vue'
import { Right } from '@element-plus/icons-vue'
import { blogArticleUrl, type DashboardArticle } from '@/api/dashboard'

const props = defineProps<{
  articles: DashboardArticle[]
  loading: boolean
}>()

const list = computed(() => props.articles.slice(0, 5))

const fmtDate = (time?: string | null): string => {
  if (!time) return ''
  // 2026-12-16 08:30:00 → 12-16
  const d = time.substring(0, 10)
  return d.length === 10 ? d.substring(5) : d
}
</script>

<template>
  <div v-loading="loading" class="blog-list">
    <a
      v-for="a in list"
      :key="String(a.id)"
      class="blog-row"
      :href="blogArticleUrl(a.id)"
      target="_blank"
      rel="noopener"
    >
      <span class="blog-row-title">{{ a.title }}</span>
      <span class="blog-row-date">{{ fmtDate(a.publishTime) }}</span>
      <el-icon class="blog-row-arrow"><Right /></el-icon>
    </a>
    <div v-if="!loading && !list.length" class="blog-empty">暂无已发布文章</div>
  </div>
</template>
