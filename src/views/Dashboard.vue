<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { InfoFilled } from '@element-plus/icons-vue'
import {
  DEFAULT_DASHBOARD_ITEMS,
  DASHBOARD_WIDGET_TITLES,
  getDashboardLayout,
  getDashboardSummary,
  getLatestArticles,
  getSentinelDashboardSummary,
  getWorkflowDashboardSummary,
  resetSentinelProbe,
  type DashboardArticle,
  type DashboardLayout,
  type DashboardSummary,
  type DashboardWidgetKey,
  type SentinelDashboardSummary,
  type WorkflowDashboardSummary
} from '@/api/dashboard'
import { applyAuthor } from '@/api/blog'
import { message } from '@/api/request.ts'
import { useUserStore } from '@/stores/user'
import DashboardWidgetCard from '@/components/dashboard/DashboardWidgetCard.vue'
import OnlineUsersWidget from '@/components/dashboard/widgets/OnlineUsersWidget.vue'
import TotalUsersWidget from '@/components/dashboard/widgets/TotalUsersWidget.vue'
import SystemMonitorWidget from '@/components/dashboard/widgets/SystemMonitorWidget.vue'
import WorkflowWidget from '@/components/dashboard/widgets/WorkflowWidget.vue'
import BlogLatestWidget from '@/components/dashboard/widgets/BlogLatestWidget.vue'
import '@/styles/dashboard.css'

const userStore = useUserStore()

const loading = ref(false)
const layoutLoading = ref(false)

const layout = ref<DashboardLayout | null>(null)
const items = ref(DEFAULT_DASHBOARD_ITEMS.map(i => ({ ...i })))

const summary = ref<DashboardSummary | null>(null)
const workflow = ref<WorkflowDashboardSummary | null>(null)
const sentinel = ref<SentinelDashboardSummary | null>(null)
const articles = ref<DashboardArticle[]>([])

/** 布局范围：仅 GLOBAL 生效；USER 为预留入口（后续扩展 sys_user 用户级配置） */
const scope = ref<'GLOBAL' | 'USER'>('GLOBAL')
const sourceTag = computed(() => layout.value?.source || 'DEFAULT')

/** 只渲染显隐开启的组件（编辑在服务器设置 · 数据大屏） */
const visibleItems = computed(() => items.value.filter(i => i.visible))

/** 申请博客主卡：ADMIN / BLOGGER 不显示（沿用原首页逻辑） */
const showApplyCard = computed(() => {
  if (!userStore.token) return false
  const roles = (userStore.userInfo?.roleIds || []).map(Number)
  return !roles.includes(1) && !roles.includes(4)
})

const reason = ref('')
const submitting = ref(false)

async function loadLayout(): Promise<void> {
  layoutLoading.value = true
  try {
    const data = await getDashboardLayout()
    layout.value = data
    if (data.items && data.items.length) {
      items.value = data.items.map(i => ({ ...i }))
    }
  } catch {
    // 接口失败时保留本地兜底布局，不打断页面
    layout.value = {
      version: 1,
      scope: 'GLOBAL',
      source: 'DEFAULT',
      userConfigurable: false,
      items: DEFAULT_DASHBOARD_ITEMS.map(i => ({ ...i }))
    }
  } finally {
    layoutLoading.value = false
  }
}

async function loadData(): Promise<void> {
  loading.value = true
  try {
    const [s, w, se, a] = await Promise.allSettled([
      getDashboardSummary(),
      getWorkflowDashboardSummary(),
      getSentinelDashboardSummary(),
      getLatestArticles(5)
    ])
    if (s.status === 'fulfilled') summary.value = s.value
    if (w.status === 'fulfilled') workflow.value = w.value
    // 单体模式下 Sentinel 接口 404 会静默降级为 null（见 api/dashboard.ts）
    if (se.status === 'fulfilled') sentinel.value = se.value
    if (a.status === 'fulfilled') articles.value = a.value?.records || []
  } finally {
    loading.value = false
  }
}

/** 手动刷新：重置 Sentinel 探测（单体↔微服务切换后可重新探测） */
function handleRefresh(): void {
  resetSentinelProbe()
  loadData()
}

async function onApply(): Promise<void> {
  submitting.value = true
  try {
    await applyAuthor(reason.value.trim() || undefined)
    message.success('申请已提交，管理员审核后将分配博客主角色')
    reason.value = ''
  } catch (e) {
    message.error(e instanceof Error ? e.message : '申请失败')
  } finally {
    submitting.value = false
  }
}

function titleOf(key: DashboardWidgetKey): string {
  return DASHBOARD_WIDGET_TITLES[key] || key
}

let refreshTimer: number | null = null

onMounted(async () => {
  await Promise.all([loadLayout(), loadData()])
  // 大屏数据每分钟自动刷新
  refreshTimer = window.setInterval(loadData, 60_000)
})

onUnmounted(() => {
  if (refreshTimer !== null) {
    window.clearInterval(refreshTimer)
    refreshTimer = null
  }
})
</script>

<template>
  <div class="dashboard-page" v-loading="layoutLoading">
    <el-card>
      <template #header>
        <div class="card-header">
          <span>数据大屏</span>
          <div class="card-actions">
            <el-select v-model="scope" class="scope-select" disabled>
              <el-option label="默认布局（全局）" value="GLOBAL" />
              <el-option label="我的布局（即将支持）" value="USER" disabled />
            </el-select>
            <el-tooltip
              content="个人布局将在后续版本支持（扩展 sys_user 用户级配置）"
              placement="top"
            >
              <el-icon class="scope-tip"><InfoFilled /></el-icon>
            </el-tooltip>
            <el-tag size="small" :type="sourceTag === 'DB' ? 'success' : 'info'">
              {{ sourceTag === 'DB' ? '自定义布局' : '默认布局' }}
            </el-tag>
            <el-button :loading="loading" @click="handleRefresh">刷新</el-button>
          </div>
        </div>
      </template>

      <div class="dash-grid">
        <div
          v-for="element in visibleItems"
          :key="element.key"
          class="dash-cell"
          :style="{ gridColumn: 'span ' + element.span }"
        >
          <DashboardWidgetCard :title="titleOf(element.key)">
            <OnlineUsersWidget
              v-if="element.key === 'onlineUsers'"
              :summary="summary"
              :loading="loading"
            />
            <TotalUsersWidget
              v-else-if="element.key === 'totalUsers'"
              :summary="summary"
              :loading="loading"
            />
            <SystemMonitorWidget
              v-else-if="element.key === 'systemMonitor'"
              :summary="summary"
              :sentinel="sentinel"
              :loading="loading"
            />
            <WorkflowWidget
              v-else-if="element.key === 'workflow'"
              :workflow="workflow"
              :loading="loading"
            />
            <BlogLatestWidget
              v-else-if="element.key === 'blogLatest'"
              :articles="articles"
              :loading="loading"
            />
          </DashboardWidgetCard>
        </div>
      </div>

      <el-card v-if="showApplyCard" class="apply-card">
        <template #header>
          <div class="card-header">
            <span>申请成为博客主</span>
          </div>
        </template>
        <p class="apply-tip">
          访客可自助申请开通博客主权限（文章完整 CRUD）。提交后由管理员在「博客管理 → 博客主申请」审核，并通过用户管理分配角色。
        </p>
        <div class="apply-form">
          <el-input
            v-model="reason"
            type="textarea"
            :rows="3"
            maxlength="255"
            show-word-limit
            placeholder="申请理由（可选）：例如写作方向、更新频率…"
          />
          <el-button
            type="primary"
            :loading="submitting"
            style="margin-top: 12px"
            @click="onApply"
          >
            提交申请
          </el-button>
        </div>
      </el-card>
    </el-card>
  </div>
</template>
