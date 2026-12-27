<template>
  <select v-if="index.choices.length > 1" v-model="season" aria-label="按季筛选分集">
    <option value="">全部季 · {{ index.items.length }} 集</option>
    <option v-for="group in index.choices" :key="group.value" :value="group.value">
      {{ group.label }} · {{ group.items.length }} 集
    </option>
  </select>
</template>

<script setup>
import { watch } from 'vue'
const props = defineProps({ index: { type: Object, required: true } })
const season = defineModel({ type: String, required: true })
watch(() => props.index.choices, choices => {
  if (season.value && (choices.length <= 1 || !choices.some(group => group.value === season.value))) season.value = ''
}, { immediate: true })
</script>
