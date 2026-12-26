<template>
  <div class="job-group-page">
    <el-card>
      <template #header>
        <div class="card-header">
          <span>执行器管理</span>
          <div class="card-actions">
            <el-input v-model="query.appname" placeholder="AppName" clearable style="width: 180px" />
            <el-input v-model="query.title" placeholder="名称" clearable style="width: 160px" />
            <el-button type="primary" @click="loadData">查询</el-button>
            <el-button v-if="canSave" type="success" @click="openDialog()">新增执行器</el-button>
          </div>
        </div>
      </template>

      <el-table v-loading="loading" :data="tableData" border style="width: 100%">
        <el-table-column prop="id" label="ID" width="80" />
        <el-table-column prop="appname" label="AppName" min-width="200" />
        <el-table-column prop="title" label="名称" min-width="140" />
        <el-table-column label="注册方式" width="120">
          <template #default="{ row }">
            <el-tag :type="row.addressType === 0 ? 'success' : 'info'" size="small">
              {{ row.addressType === 0 ? '自动注册' : '手动录入' }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="在线地址" min-width="240">
          <template #default="{ row }">
            <span v-if="row.registryList && row.registryList.length">{{ row.registryList.join('、') }}</span>
            <span v-else class="muted">无在线实例</span>
          </template>
        </el-table-column>
        <el-table-column label="更新时间" width="180">
        <template #default="{ row }">{{ formatTime(row.updateTime) }}</template>
      </el-table-column>
        <el-table-column label="操作" width="180" fixed="right">
          <template #default="{ row }">
            <el-button v-if="canUpdate" link type="primary" @click="openDialog(row)">编辑</el-button>
            <el-button v-if="canRemove" link type="danger" @click="handleRemove(row)">删除</el-button>
          </template>
        </el-table-column>
      </el-table>

      <div class="pagination-container">
        <el-pagination
          v-model:current-page="query.current"
          v-model:page-size="query.size"
          :total="total"
          :page-sizes="[10, 20, 50]"
          layout="total, sizes, prev, pager, next, jumper"
          @current-change="loadData"
          @size-change="loadData"
        />
      </div>
    </el-card>

    <el-dialog v-model="dialogVisible" :title="form.id ? '编辑执行器' : '新增执行器'" width="560px">
      <el-form :model="form" label-width="100px">
        <el-form-item label="AppName" required>
          <el-input v-model="form.appname" placeholder="如 cloudwaer-blog-serve" />
        </el-form-item>
        <el-form-item label="名称" required>
          <el-input v-model="form.title" placeholder="如 博客服务" />
        </el-form-item>
        <el-form-item label="注册方式">
          <el-radio-group v-model="form.addressType">
            <el-radio :value="0">自动注册</el-radio>
            <el-radio :value="1">手动录入</el-radio>
          </el-radio-group>
        </el-form-item>
        <el-form-item v-if="form.addressType === 1" label="地址列表">
          <el-input v-model="form.addressList" type="textarea" :rows="3" placeholder="多个地址换行分隔" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="dialogVisible = false">取消</el-button>
        <el-button type="primary" :loading="saving" @click="handleSave">确定</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { jobGroupApi, type JobGroup } from '@/api/job'
import { checkButtonPermission } from '@/utils/permission'

/** 后端返回的是 UTC 的 ISO 字符串，转本地时区展示（不能直接截字符串） */
const formatTime = (val?: string | null) => {
  if (!val) return '-'
  const d = new Date(val)
  if (Number.isNaN(d.getTime())) return String(val)
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`
}

const canSave = checkButtonPermission('jobGroup', 'job:group:save')
const canUpdate = checkButtonPermission('jobGroup', 'job:group:update')
const canRemove = checkButtonPermission('jobGroup', 'job:group:remove')

const loading = ref(false)
const saving = ref(false)
const dialogVisible = ref(false)
const tableData = ref<JobGroup[]>([])
const total = ref(0)

const query = reactive({ current: 1, size: 10, appname: '', title: '' })
const form = reactive<JobGroup>({ appname: '', title: '', addressType: 0, addressList: '' })

const loadData = async () => {
  loading.value = true
  try {
    const res = await jobGroupApi.page(query)
    tableData.value = res.data || []
    total.value = res.recordsTotal || 0
  } finally {
    loading.value = false
  }
}

const openDialog = (row?: JobGroup) => {
  if (row) {
    Object.assign(form, row)
  } else {
    Object.assign(form, { id: undefined, appname: '', title: '', addressType: 0, addressList: '' })
  }
  dialogVisible.value = true
}

const handleSave = async () => {
  if (!form.appname || !form.title) {
    ElMessage.warning('AppName 与名称必填')
    return
  }
  saving.value = true
  try {
    if (form.id) {
      await jobGroupApi.update(form)
    } else {
      await jobGroupApi.save(form)
    }
    ElMessage.success('保存成功')
    dialogVisible.value = false
    await loadData()
  } finally {
    saving.value = false
  }
}

const handleRemove = async (row: JobGroup) => {
  await ElMessageBox.confirm(`确认删除执行器「${row.title}」？`, '提示', { type: 'warning' })
  await jobGroupApi.remove(row.id as number)
  ElMessage.success('删除成功')
  await loadData()
}

onMounted(loadData)
</script>

<style scoped>
.job-group-page {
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
.muted {
  color: var(--muted);
}
</style>
