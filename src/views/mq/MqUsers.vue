<template>
  <div class="mq-page">
    <el-card>
      <template #header>
        <div class="card-header">
          <span>用户与 VHost</span>
          <div class="card-actions">
            <el-button type="primary" :loading="loading" @click="loadAll">
              <el-icon><Refresh /></el-icon>
              刷新
            </el-button>
          </div>
        </div>
      </template>

      <el-alert
        v-if="connectError"
        type="error"
        :title="connectError"
        :closable="false"
        style="margin-bottom: 14px"
      />

      <el-tabs v-model="activeTab">
        <!-- 用户 -->
        <el-tab-pane :label="`用户（${users.length}）`" name="users">
          <el-table :data="users" border v-loading="loading">
            <el-table-column prop="name" label="用户名" min-width="160" show-overflow-tooltip>
              <template #default="{ row }"><span class="mono">{{ row.name }}</span></template>
            </el-table-column>
            <el-table-column label="标签" min-width="200">
              <template #default="{ row }">
                <template v-if="tagList(row.tags).length">
                  <el-tag
                    v-for="t in tagList(row.tags)"
                    :key="t"
                    size="small"
                    :type="t === 'administrator' ? 'danger' : t === 'monitoring' ? 'warning' : 'info'"
                    effect="plain"
                    style="margin-right: 6px"
                  >
                    {{ t }}
                  </el-tag>
                </template>
                <span v-else class="muted">（无 / 普通用户）</span>
              </template>
            </el-table-column>
            <el-table-column label="超级用户" width="100" align="center">
              <template #default="{ row }">
                <el-tag v-if="hasTag(row, 'administrator')" type="danger" size="small" effect="plain">是</el-tag>
                <span v-else>-</span>
              </template>
            </el-table-column>
            <el-table-column label="监控" width="90" align="center">
              <template #default="{ row }">
                <el-tag v-if="hasTag(row, 'monitoring')" type="warning" size="small" effect="plain">是</el-tag>
                <span v-else>-</span>
              </template>
            </el-table-column>
            <el-table-column label="操作" width="110" fixed="right" align="center">
              <template #default="{ row }">
                <el-button link type="primary" @click="openTagEdit(row)">改标签</el-button>
              </template>
            </el-table-column>
          </el-table>
        </el-tab-pane>

        <!-- VHost -->
        <el-tab-pane :label="`VHost（${vhosts.length}）`" name="vhosts">
          <el-table :data="vhosts" border v-loading="loading">
            <el-table-column prop="name" label="名称" min-width="160" show-overflow-tooltip>
              <template #default="{ row }"><span class="mono">{{ row.name }}</span></template>
            </el-table-column>
            <el-table-column prop="description" label="描述" min-width="220">
              <template #default="{ row }">{{ row.description || '-' }}</template>
            </el-table-column>
            <el-table-column prop="default_queue_type" label="默认队列类型" width="140" align="center">
              <template #default="{ row }">{{ row.default_queue_type || 'classic' }}</template>
            </el-table-column>
            <el-table-column label="标签" min-width="160">
              <template #default="{ row }">
                <el-tag
                  v-for="t in row.tags || []"
                  :key="t"
                  size="small"
                  effect="plain"
                  type="info"
                  style="margin-right: 6px"
                >
                  {{ t }}
                </el-tag>
                <span v-if="!row.tags?.length" class="muted">-</span>
              </template>
            </el-table-column>
          </el-table>
        </el-tab-pane>
      </el-tabs>
    </el-card>

    <!-- 改标签 -->
    <el-dialog v-model="tagVisible" title="修改用户标签" width="520px">
      <el-form label-width="110px" :model="tagForm" :rules="tagRules" ref="tagFormRef">
        <el-form-item label="用户名">
          <el-input :model-value="tagForm.name" disabled />
        </el-form-item>
        <el-form-item label="标签" prop="tags">
          <el-select v-model="tagForm.tags" multiple style="width: 100%" placeholder="可多选">
            <el-option label="administrator（管理员）" value="administrator" />
            <el-option label="monitoring（监控）" value="monitoring" />
            <el-option label="policymaker（策略）" value="policymaker" />
            <el-option label="management（管理台）" value="management" />
            <el-option label="impersonator（模拟）" value="impersonator" />
            <el-option label="none（普通）" value="none" />
          </el-select>
        </el-form-item>
        <el-form-item label="该用户密码" prop="password">
          <el-input
            v-model="tagForm.password"
            type="password"
            show-password
            placeholder="输入原密码则登录不变，也可重置"
            autocomplete="new-password"
          />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="tagVisible = false">取消</el-button>
        <el-button type="primary" :loading="tagSaving" @click="saveTags">保存</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref, reactive } from 'vue'
import { ElMessage, type FormInstance } from 'element-plus'
import { Refresh } from '@element-plus/icons-vue'
import { getUsers, getVhosts, updateUser, type MqUser, type MqVhost } from '@/api/mq'

const loading = ref(false)
const connectError = ref('')
const activeTab = ref('users')
const users = ref<MqUser[]>([])
const vhosts = ref<MqVhost[]>([])

const tagVisible = ref(false)
const tagSaving = ref(false)
const tagFormRef = ref<FormInstance>()
const tagForm = reactive({ name: '', tags: [] as string[], password: '' })

const tagRules = {
  tags: [{ required: true, type: 'array', min: 1, message: '请选择至少一个标签', trigger: 'change' }],
  password: [{ required: true, message: '必须提交该用户密码（否则登录密码会被清空）', trigger: 'blur' }]
}

function tagList(tags?: string | string[]): string[] {
  if (!tags) return []
  if (Array.isArray(tags)) return tags.map(t => String(t).trim()).filter(Boolean)
  return tags
    .split(',')
    .map(t => t.trim())
    .filter(Boolean)
}

function hasTag(row: MqUser, tag: string): boolean {
  return tagList(row.tags).includes(tag)
}

async function loadAll() {
  loading.value = true
  try {
    const [us, vs] = await Promise.all([getUsers(), getVhosts()])
    users.value = us || []
    vhosts.value = vs || []
    connectError.value = ''
  } catch (e) {
    connectError.value = e instanceof Error ? e.message : String(e)
    users.value = []
    vhosts.value = []
  } finally {
    loading.value = false
  }
}

function openTagEdit(row: MqUser) {
  tagForm.name = row.name
  tagForm.tags = tagList(row.tags)
  tagForm.password = ''
  tagVisible.value = true
}

async function saveTags() {
  const valid = await tagFormRef.value?.validate().catch(() => false)
  if (!valid) return
  tagSaving.value = true
  try {
    await updateUser(tagForm.name, tagForm.password, tagForm.tags)
    ElMessage.success('标签已更新（密码已按提交值保留/重置）')
    tagVisible.value = false
    await loadAll()
  } catch (e) {
    ElMessage.error(e instanceof Error ? e.message : '更新失败')
  } finally {
    tagSaving.value = false
  }
}

onMounted(loadAll)
</script>

<style scoped>
.mq-page {
  padding: 0;
}

.card-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.card-actions {
  display: flex;
  gap: 10px;
  align-items: center;
}

.mono {
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 12px;
}

.muted {
  color: var(--muted);
}
</style>
