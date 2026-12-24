<script setup lang="ts">
defineProps<{
  title: string
}>()
</script>

<template>
  <el-card class="widget-card">
    <template #header>
      <div class="widget-header">
        <span class="widget-title">{{ title }}</span>
      </div>
    </template>
    <slot />
  </el-card>
</template>
