<template>
  <div class="mq-log-page">
    <el-card>
      <template #header>
        <div class="card-header">
          <span>消息日志</span>
          <div class="card-actions">
            <el-select v-model="query.logType" placeholder="类型" clearable style="width: 120px" @change="handleSearch">
              <el-option label="发送" value="send" />
              <el-option label="消费" value="consume" />
              <el-option label="执行" value="exec" />
            </el-select>
            <el-select v-model="query.result" placeholder="结果" clearable style="width: 110px" @change="handleSearch">
              <el-option label="成功" value="success" />
              <el-option label="失败" value="failed" />
            </el-select>
            <el-input
              v-model="query.topic"
              placeholder="主题模糊搜索"
              clearable
              style="width: 200px"
              @keyup.enter="handleSearch"
            />
            <el-button type="primary" @click="handleSearch">搜索</el-button>
            <el-button @click="handleReset">重置</el-button>
          </div>
        </div>
      </template>

      <el-table v-loading="loading" :data="tableData" border style="width: 100%">
        <el-table-column label="类型" width="80" align="center">
          <template #default="{ row }">
            <el-tag :type="typeTag(row.logType)" disable-transitions>{{ typeText(row.logType) }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="topic" label="主题" min-width="140" show-overflow-tooltip />
        <el-table-column prop="tag" label="标签" width="90" show-overflow-tooltip />
        <el-table-column prop="payload" label="消息体" min-width="200" show-overflow-tooltip />
        <el-table-column label="结果" width="80" align="center">
          <template #default="{ row }">
            <el-tag :type="row.result === 'success' ? 'success' : 'danger'" disable-transitions>
              {{ row.result === 'success' ? '成功' : '失败' }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="source" label="来源" width="130" show-overflow-tooltip />
        <el-table-column prop="consumer" label="消费方" width="120" show-overflow-tooltip />
        <el-table-column prop="costMs" label="耗时(ms)" width="90" align="center" />
        <el-table-column prop="errorMsg" label="错误" min-width="140" show-overflow-tooltip />
        <el-table-column prop="createTime" label="记录时间" width="170" align="center" />
      </el-table>

      <div class="pagination-container">
        <el-pagination
          v-model:current-page="query.pageNum"
          v-model:page-size="query.pageSize"
          :total="total"
          :page-sizes="[10, 20, 50, 100]"
          layout="total, sizes, prev, pager, next, jumper"
          @size-change="fetchData"
          @current-change="fetchData"
        />
      </div>
    </el-card>
  </div>
</template>

<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue'
import { ElMessage } from 'element-plus'
import { getMqLogPage, type MqLogRow } from '@/api/mqLog.ts'

const loading = ref(false)
const tableData = ref<MqLogRow[]>([])
const total = ref(0)

const query = reactive({
  pageNum: 1,
  pageSize: 20,
  logType: '',
  result: '',
  topic: ''
})

function typeText(t?: string) {
  return t === 'send' ? '发送' : t === 'consume' ? '消费' : t === 'exec' ? '执行' : t || '-'
}

function typeTag(t?: string) {
  return t === 'send' ? 'primary' : t === 'consume' ? 'success' : t === 'exec' ? 'warning' : 'info'
}

async function fetchData() {
  loading.value = true
  try {
    const res: any = await getMqLogPage({
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      logType: query.logType || undefined,
      result: query.result || undefined,
      topic: query.topic || undefined
    })
    tableData.value = res.records || []
    total.value = Number(res.total) || 0
  } catch (e: any) {
    ElMessage.error(e?.message || '加载消息日志失败')
  } finally {
    loading.value = false
  }
}

function handleSearch() {
  query.pageNum = 1
  fetchData()
}

function handleReset() {
  query.logType = ''
  query.result = ''
  query.topic = ''
  handleSearch()
}

onMounted(fetchData)
</script>

<style scoped>
.mq-log-page {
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

.pagination-container {
  margin-top: 20px;
  display: flex;
  justify-content: flex-end;
}
</style>
