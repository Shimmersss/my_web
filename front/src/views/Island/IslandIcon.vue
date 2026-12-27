<template>
  <canvas ref="icon" width="96" height="96" aria-hidden="true"></canvas>
</template>
<script setup>
import { onMounted, ref } from 'vue'
import { drawIcon } from './sprites'
const props = defineProps({ name: String })
const icon = ref(null)
onMounted(() => drawIcon(icon.value, props.name))
</script>
