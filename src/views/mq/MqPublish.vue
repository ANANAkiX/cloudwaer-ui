<template>
  <div class="mq-page">
    <el-row :gutter="20">
      <el-col :xs="24" :lg="14">
        <el-card>
          <template #header>
            <div class="card-header">
              <span>发送消息</span>
              <div class="card-actions">
                <el-button type="primary" plain :loading="loading" @click="loadData">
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

          <el-form :model="form" label-width="100px" :rules="rules" ref="formRef">
            <el-form-item label="VHost" prop="vhost">
              <el-select v-model="form.vhost" style="width: 100%" @change="onVhostChange">
                <el-option v-for="v in vhosts" :key="v.name" :label="v.name" :value="v.name" />
              </el-select>
            </el-form-item>
            <el-form-item label="交换机" prop="exchange">
              <el-select
                v-model="form.exchange"
                filterable
                allow-create
                default-first-option
                placeholder="选择或输入交换机"
                clearable
                style="width: 100%"
              >
                <el-option
                  v-for="e in exchanges"
                  :key="e.vhost + '|' + e.name"
                  :label="e.name || '(默认交换机)'"
                  :value="e.name"
                >
                  <div class="ex-option">
                    <span>{{ e.name || '(默认交换机)' }}</span>
                    <el-tag size="small" effect="plain" type="info">{{ e.type }}</el-tag>
                  </div>
                </el-option>
              </el-select>
            </el-form-item>
            <el-form-item label="路由键" prop="routingKey">
              <el-input v-model="form.routingKey" placeholder="如 order.created" />
            </el-form-item>
            <el-form-item label="内容类型">
              <el-select v-model="form.contentType" style="width: 100%">
                <el-option label="application/json" value="application/json" />
                <el-option label="text/plain" value="text/plain" />
                <el-option label="application/xml" value="application/xml" />
              </el-select>
            </el-form-item>
            <el-form-item label="持久化">
              <el-switch v-model="form.persistent" />
            </el-form-item>
            <el-form-item label="消息 ID">
              <el-input v-model="form.messageId" placeholder="可选，业务侧幂等标识" />
            </el-form-item>
            <el-form-item label="消息体" prop="payload">
              <el-input
                v-model="form.payload"
                type="textarea"
                :rows="12"
                placeholder='{"event":"order.created","orderId":10086,"amount":99.9}'
              />
            </el-form-item>
            <el-form-item>
              <el-button type="primary" :loading="pubLoading" @click="handlePublish">
                <el-icon><Promotion /></el-icon>
                发送
              </el-button>
              <el-button @click="formatPayload">格式化 JSON</el-button>
              <el-button @click="fillExample">填入示例</el-button>
            </el-form-item>
          </el-form>
        </el-card>
      </el-col>

      <el-col :xs="24" :lg="10">
        <el-card class="side-card">
          <template #header>
            <div class="card-header"><span>发送记录</span></div>
          </template>
          <el-table :data="records" border size="small" max-height="420">
            <el-table-column label="时间" width="86" align="center">
              <template #default="{ row }">{{ row.time }}</template>
            </el-table-column>
            <el-table-column label="目标" min-width="140" show-overflow-tooltip>
              <template #default="{ row }">
                <span class="mono">{{ row.exchange || '(默认)' }} → {{ row.routingKey || '-' }}</span>
              </template>
            </el-table-column>
            <el-table-column label="结果" width="90" align="center">
              <template #default="{ row }">
                <el-tag :type="row.routed ? 'success' : 'warning'" size="small" effect="plain">
                  {{ row.routed ? '已路由' : '未路由' }}
                </el-tag>
              </template>
            </el-table-column>
          </el-table>
          <el-empty v-if="!records.length" description="尚无发送记录" :image-size="60" />
        </el-card>

        <el-card class="side-card">
          <template #header>
            <div class="card-header"><span>可用交换机</span></div>
          </template>
          <div class="ex-list">
            <div v-for="e in exchanges" :key="e.vhost + '|' + e.name" class="ex-item" @click="pickExchange(e)">
              <span class="mono ex-name">{{ e.name || '(默认交换机)' }}</span>
              <el-tag size="small" effect="plain" type="info">{{ e.type }}</el-tag>
            </div>
            <el-empty v-if="!exchanges.length" description="无交换机" :image-size="50" />
          </div>
        </el-card>
      </el-col>
    </el-row>
  </div>
</template>

<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue'
import { ElMessage, type FormInstance } from 'element-plus'
import { Promotion, Refresh } from '@element-plus/icons-vue'
import { getExchanges, getVhosts, publishToExchange, type MqExchange, type MqVhost } from '@/api/mq'

const loading = ref(false)
const connectError = ref('')
const pubLoading = ref(false)
const formRef = ref<FormInstance>()
const vhosts = ref<MqVhost[]>([])
const exchanges = ref<MqExchange[]>([])

const form = reactive({
  vhost: '/',
  exchange: '',
  routingKey: '',
  contentType: 'application/json',
  persistent: true,
  messageId: '',
  payload: ''
})

const rules = {
  vhost: [{ required: true, message: '请选择 VHost', trigger: 'change' }],
  payload: [{ required: true, message: '请输入消息体', trigger: 'blur' }]
}

interface PubRecord {
  time: string
  exchange: string
  routingKey: string
  routed: boolean
}

const records = ref<PubRecord[]>([])

async function loadData() {
  loading.value = true
  try {
    vhosts.value = (await getVhosts()) || []
    exchanges.value = (await getExchanges()) || []
    if (!vhosts.value.find(v => v.name === form.vhost)) {
      form.vhost = vhosts.value[0]?.name || '/'
    }
    await onVhostChange(form.vhost)
    connectError.value = ''
  } catch (e) {
    connectError.value = e instanceof Error ? e.message : String(e)
  } finally {
    loading.value = false
  }
}

async function onVhostChange(v: string) {
  try {
    exchanges.value = ((await getExchanges()) || []).filter(e => e.vhost === v)
  } catch {
    exchanges.value = []
  }
}

function pickExchange(e: MqExchange) {
  form.exchange = e.name
}

function fillExample() {
  form.payload = JSON.stringify(
    {
      event: 'order.created',
      orderId: Date.now(),
      amount: 99.9,
      ts: new Date().toISOString()
    },
    null,
    2
  )
}

function formatPayload() {
  try {
    form.payload = JSON.stringify(JSON.parse(form.payload), null, 2)
  } catch {
    ElMessage.warning('不是合法的 JSON')
  }
}

async function handlePublish() {
  const valid = await formRef.value?.validate().catch(() => false)
  if (!valid) return
  pubLoading.value = true
  try {
    const res = await publishToExchange(form.vhost, form.exchange || '', {
      routing_key: form.routingKey,
      payload: form.payload,
      properties: {
        content_type: form.contentType,
        delivery_mode: form.persistent ? 2 : 1,
        ...(form.messageId ? { message_id: form.messageId } : {})
      }
    })
    records.value.unshift({
      time: new Date().toTimeString().slice(0, 8),
      exchange: form.exchange,
      routingKey: form.routingKey,
      routed: !!res?.routed
    })
    if (res?.routed) {
      ElMessage.success('消息已发送并路由')
    } else {
      ElMessage.warning('消息已发布，但没有匹配的绑定（未路由）')
    }
  } catch (e) {
    ElMessage.error(e instanceof Error ? e.message : '发送失败')
  } finally {
    pubLoading.value = false
  }
}

onMounted(loadData)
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

.side-card {
  margin-bottom: 16px;
}

.mono {
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 12px;
}

.ex-option {
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.ex-list {
  max-height: 260px;
  overflow: auto;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.ex-item {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 8px 10px;
  border: 1px solid var(--border);
  border-radius: 8px;
  cursor: pointer;
  transition: background 0.15s;
}

.ex-item:hover {
  background: var(--accent-soft);
}

.ex-name {
  color: var(--ink);
}
</style>
