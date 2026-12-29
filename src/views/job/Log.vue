<template>
  <div class="job-log-page">
    <el-card>
      <template #header>
        <div class="card-header">
          <span>执行日志</span>
          <div class="card-actions">
            <el-select v-model="query.jobGroup" placeholder="执行器" clearable style="width: 170px" @change="onGroupChange">
              <el-option v-for="g in groups" :key="g.id" :label="g.title" :value="g.id as number" />
            </el-select>
            <el-select v-model="query.jobId" placeholder="任务" clearable style="width: 200px">
              <el-option v-for="j in jobs" :key="j.id" :label="`${j.id} · ${j.jobDesc}`" :value="j.id as number" />
            </el-select>
            <el-select v-model="query.logStatus" placeholder="执行状态" clearable style="width: 130px">
              <el-option label="成功" :value="1" />
              <el-option label="失败" :value="2" />
              <el-option label="进行中" :value="3" />
            </el-select>
            <el-button type="primary" @click="reload">查询</el-button>
            <el-button v-if="canClear" @click="handleClear">清理日志</el-button>
          </div>
        </div>
      </template>

      <JobLogTable
        :key="reloadKey"
        :job-group="query.jobGroup"
        :job-id="query.jobId"
        :log-status="query.logStatus"
      />
    </el-card>
  </div>
</template>

<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { jobGroupApi, jobLogApi, type JobGroup, type JobInfo } from '@/api/job'
import { checkButtonPermission } from '@/utils/permission'
import JobLogTable from '@/components/job/JobLogTable.vue'

const canClear = checkButtonPermission('jobLog', 'job:log:clear')

const groups = ref<JobGroup[]>([])
const jobs = ref<JobInfo[]>([])
/** 换 key 让子组件重新拉数据（筛选条件变化由父级负责） */
const reloadKey = ref(0)

const query = reactive({
  jobGroup: undefined as number | undefined,
  jobId: undefined as number | undefined,
  logStatus: undefined as number | undefined
})

const reload = () => {
  reloadKey.value += 1
}

const onGroupChange = async (groupId?: number) => {
  query.jobId = undefined
  jobs.value = groupId ? await jobLogApi.jobsByGroup(groupId) : []
}

const handleClear = async () => {
  await ElMessageBox.confirm('确认清理日志（默认清理 1 个月前）？', '提示', { type: 'warning' })
  await jobLogApi.clear({ jobGroup: query.jobGroup, jobId: query.jobId, type: 1 })
  ElMessage.success('清理完成')
  reload()
}

onMounted(async () => {
  const res = await jobGroupApi.list()
  groups.value = res.data || []
  reload()
})
</script>

<style scoped>
.job-log-page {
  padding: 0;
}
.card-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
}
.card-header > span {
  white-space: nowrap;
  flex-shrink: 0;
}
.card-actions {
  display: flex;
  gap: 10px;
  align-items: center;
  flex-wrap: wrap;
  justify-content: flex-end;
}
</style>
