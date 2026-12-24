<script setup lang="ts">
import { ref } from 'vue'
import { Rank } from '@element-plus/icons-vue'
import {
  DASHBOARD_SPAN_OPTIONS,
  DASHBOARD_WIDGET_TITLES,
  type DashboardLayoutItem,
  type DashboardWidgetKey
} from '@/api/dashboard.ts'

/** 首页大屏布局编辑器（服务器设置 · 数据大屏）：拖拽排序 + 宽度 + 显隐 */
const props = defineProps<{
  modelValue: DashboardLayoutItem[]
}>()

const emit = defineEmits<{
  'update:modelValue': [items: DashboardLayoutItem[]]
  reset: []
}>()

const dragIdx = ref(-1)
const overIdx = ref(-1)

const titleOf = (key: DashboardWidgetKey): string => DASHBOARD_WIDGET_TITLES[key] || key

function updateItem(idx: number, patch: Partial<DashboardLayoutItem>): void {
  const next = props.modelValue.map((it, i) => (i === idx ? { ...it, ...patch } : it))
  emit('update:modelValue', next)
}

function onDragStart(idx: number): void {
  dragIdx.value = idx
}

function onDragOver(idx: number): void {
  overIdx.value = idx
}

function onDrop(idx: number): void {
  const from = dragIdx.value
  if (from < 0 || from === idx) {
    onDragEnd()
    return
  }
  const next = props.modelValue.map(it => ({ ...it }))
  const [moved] = next.splice(from, 1)
  next.splice(idx, 0, moved)
  emit('update:modelValue', next)
  onDragEnd()
}

function onDragEnd(): void {
  dragIdx.value = -1
  overIdx.value = -1
}
</script>

<template>
  <div class="layout-editor">
    <div class="layout-editor-toolbar">
      <el-button size="small" @click="emit('reset')">恢复默认布局</el-button>
      <span class="layout-editor-tip">拖拽调整顺序，右侧修改宽度与显隐；调整后点右上角「保存」，再点「发布设置」生效</span>
    </div>
    <div class="layout-editor-list">
      <div
        v-for="(item, idx) in props.modelValue"
        :key="item.key"
        class="layout-editor-item"
        :class="{ dragging: dragIdx === idx, 'drag-over': overIdx === idx && dragIdx !== idx }"
        draggable="true"
        @dragstart="onDragStart(idx)"
        @dragover.prevent="onDragOver(idx)"
        @drop.prevent="onDrop(idx)"
        @dragend="onDragEnd"
      >
        <el-icon class="layout-editor-handle"><Rank /></el-icon>
        <span class="layout-editor-name">{{ titleOf(item.key) }}</span>
        <el-select
          :model-value="item.span"
          size="small"
          style="width: 92px"
          @update:model-value="(v: number) => updateItem(idx, { span: v })"
        >
          <el-option v-for="s in DASHBOARD_SPAN_OPTIONS" :key="s" :label="`${s} 列`" :value="s" />
        </el-select>
        <el-switch
          :model-value="item.visible"
          size="small"
          @update:model-value="(v: boolean) => updateItem(idx, { visible: v })"
        />
      </div>
    </div>
  </div>
</template>
