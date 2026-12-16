<template>
  <div class="mq-page">
    <el-card>
      <template #header>
        <div class="card-header">
          <span>MQ 配置</span>
          <div class="card-actions">
            <el-button type="primary" plain :loading="loading" @click="loadList">
              <el-icon><Refresh /></el-icon>
              刷新
            </el-button>
            <el-button v-if="canAdd" type="primary" @click="openDialog()">
              <el-icon><Plus /></el-icon>
              新增配置
            </el-button>
          </div>
        </div>
      </template>

      <el-table :data="list" border v-loading="loading">
        <el-table-column label="状态" width="90" align="center">
          <template #default="{ row }">
            <el-tag v-if="row.isActive === 1" type="success" size="small">激活中</el-tag>
            <el-tag v-else type="info" size="small" effect="plain">未激活</el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="name" label="配置名称" min-width="140" show-overflow-tooltip>
          <template #default="{ row }"><span class="mono">{{ row.name }}</span></template>
        </el-table-column>
        <el-table-column prop="managementUrl" label="Management 地址" min-width="220" show-overflow-tooltip>
          <template #default="{ row }"><span class="mono">{{ row.managementUrl }}</span></template>
        </el-table-column>
        <el-table-column prop="username" label="账号" width="120" show-overflow-tooltip />
        <el-table-column prop="description" label="描述" min-width="160" show-overflow-tooltip>
          <template #default="{ row }">{{ row.description || '-' }}</template>
        </el-table-column>
        <el-table-column label="操作" width="260" fixed="right" align="center">
          <template #default="{ row }">
            <el-button
              v-if="canActivate && row.isActive !== 1"
              link
              type="success"
              @click="handleActivate(row)"
            >激活</el-button>
            <el-button v-if="canTest" link type="primary" @click="handleTest(row)">测试</el-button>
            <el-button v-if="canEdit" link type="warning" @click="openDialog(row)">编辑</el-button>
            <el-button
              v-if="canDelete"
              link
              type="danger"
              :disabled="row.isActive === 1"
              @click="handleDelete(row)"
            >删除</el-button>
          </template>
        </el-table-column>
      </el-table>

      <el-empty v-if="!loading && !list.length" description="暂无配置，请新增" />
    </el-card>

    <!-- 新增 / 编辑 -->
    <el-dialog
      v-model="dialogVisible"
      :title="dialogTitle"
      width="560px"
      @close="resetForm"
    >
      <el-form ref="formRef" :model="form" :rules="rules" label-width="130px">
        <el-form-item label="配置名称" prop="name">
          <el-input v-model="form.name" placeholder="如：本机 RabbitMQ / 测试环境" />
        </el-form-item>
        <el-form-item label="Management 地址" prop="managementUrl">
          <el-input v-model="form.managementUrl" placeholder="http://localhost:15672" />
        </el-form-item>
        <el-form-item label="账号" prop="username">
          <el-input v-model="form.username" placeholder="如 guest" autocomplete="off" />
        </el-form-item>
        <el-form-item :label="isEdit ? '密码（留空不改）' : '密码'" :prop="isEdit ? '' : 'password'">
          <el-input
            v-model="form.password"
            type="password"
            show-password
            :placeholder="isEdit ? '连接密码（留空不改）' : '连接密码'"
            autocomplete="new-password"
          />
        </el-form-item>
        <el-form-item label="描述">
          <el-input v-model="form.description" type="textarea" :rows="2" placeholder="可选" />
        </el-form-item>
        <el-form-item label="设为激活">
          <el-switch v-model="form.active" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="dialogVisible = false">取消</el-button>
        <el-button type="primary" :loading="testing" @click="handleTestForm">测试连接</el-button>
        <el-button type="primary" :loading="saving" @click="handleSave">保存</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { ElMessage, ElMessageBox, type FormInstance } from 'element-plus'
import { Plus, Refresh } from '@element-plus/icons-vue'
import {
  activateMqConfig,
  deleteMqConfig,
  listMqConfigs,
  saveMqConfig,
  testMqConfig,
  updateMqConfig,
  type MqConfigInfo
} from '@/api/mqConfig'
import { checkButtonPermission } from '@/utils/permission'

const loading = ref(false)
const saving = ref(false)
const testing = ref(false)
const list = ref<MqConfigInfo[]>([])

const dialogVisible = ref(false)
const isEdit = ref(false)
const formRef = ref<FormInstance>()
const form = reactive({
  id: undefined as string | undefined,
  name: '',
  managementUrl: '',
  username: '',
  password: '',
  description: '',
  active: false
})

const rules = {
  name: [{ required: true, message: '请输入配置名称', trigger: 'blur' }],
  managementUrl: [{ required: true, message: '请输入 Management 地址', trigger: 'blur' }],
  username: [{ required: true, message: '请输入账号', trigger: 'blur' }],
  password: [{ required: true, message: '请输入密码', trigger: 'blur' }]
}

const canAdd = computed(() => checkButtonPermission('mqConfig', 'admin:mq-config:add'))
const canEdit = computed(() => checkButtonPermission('mqConfig', 'admin:mq-config:edit'))
const canDelete = computed(() => checkButtonPermission('mqConfig', 'admin:mq-config:delete'))
const canActivate = computed(() => checkButtonPermission('mqConfig', 'admin:mq-config:activate'))
const canTest = computed(() => checkButtonPermission('mqConfig', 'admin:mq-config:test'))

const dialogTitle = computed(() => (isEdit.value ? '编辑 MQ 配置' : '新增 MQ 配置'))

async function loadList() {
  loading.value = true
  try {
    list.value = (await listMqConfigs()) || []
  } catch (e) {
    ElMessage.error(e instanceof Error ? e.message : '加载失败')
  } finally {
    loading.value = false
  }
}

function openDialog(row?: MqConfigInfo) {
  isEdit.value = !!row
  form.id = row?.id
  form.name = row?.name || ''
  form.managementUrl = row?.managementUrl || ''
  form.username = row?.username || ''
  form.password = ''
  form.description = row?.description || ''
  form.active = row?.isActive === 1
  dialogVisible.value = true
}

function resetForm() {
  formRef.value?.resetFields()
}

function buildPayload(): MqConfigInfo {
  return {
    id: form.id,
    name: form.name.trim(),
    managementUrl: form.managementUrl.trim(),
    username: form.username.trim(),
    password: form.password,
    description: form.description.trim(),
    isActive: form.active ? 1 : 0
  }
}

async function handleSave() {
  const valid = await formRef.value?.validate().catch(() => false)
  if (!valid) return
  saving.value = true
  try {
    const payload = buildPayload()
    if (isEdit.value) {
      await updateMqConfig(payload)
    } else {
      await saveMqConfig(payload)
    }
    ElMessage.success('保存成功')
    dialogVisible.value = false
    await loadList()
  } catch (e) {
    ElMessage.error(e instanceof Error ? e.message : '保存失败')
  } finally {
    saving.value = false
  }
}

async function handleTestForm() {
  const payload = buildPayload()
  if (!payload.managementUrl || !payload.username || (!isEdit.value && !payload.password)) {
    ElMessage.warning('请先填写地址与账号' + (isEdit.value ? '' : '、密码'))
    return
  }
  testing.value = true
  try {
    const res = await testMqConfig(payload)
    ElMessage.success(`连接成功（RabbitMQ ${res.version}）`)
  } catch (e) {
    ElMessage.error(e instanceof Error ? e.message : '连接失败')
  } finally {
    testing.value = false
  }
}

async function handleTest(row: MqConfigInfo) {
  testing.value = true
  try {
    const res = await testMqConfig({ id: row.id, name: row.name, managementUrl: row.managementUrl, username: row.username })
    ElMessage.success(`连接成功（RabbitMQ ${res.version}）`)
  } catch (e) {
    ElMessage.error(e instanceof Error ? e.message : '连接失败')
  } finally {
    testing.value = false
  }
}

async function handleActivate(row: MqConfigInfo) {
  try {
    await ElMessageBox.confirm(`确认激活「${row.name}」？`, '激活', {
      type: 'warning',
      confirmButtonText: '激活',
      cancelButtonText: '取消'
    })
  } catch {
    return
  }
  try {
    await activateMqConfig(row.id!)
    ElMessage.success('已激活')
    await loadList()
  } catch (e) {
    ElMessage.error(e instanceof Error ? e.message : '激活失败')
  }
}

async function handleDelete(row: MqConfigInfo) {
  try {
    await ElMessageBox.confirm(`确认删除配置「${row.name}」？`, '删除配置', {
      type: 'error',
      confirmButtonText: '删除',
      cancelButtonText: '取消'
    })
  } catch {
    return
  }
  try {
    await deleteMqConfig(row.id!)
    ElMessage.success('已删除')
    await loadList()
  } catch (e) {
    ElMessage.error(e instanceof Error ? e.message : '删除失败')
  }
}

onMounted(loadList)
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
</style>
