<template>
  <button v-if="supported" type="button" class="sound-toggle" aria-label="海浪和翻牌音效" :aria-pressed="enabled" :title="label" @click="change">
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M3 9h4l5-5v16l-5-5H3Z"/>
      <path v-if="!enabled" d="m16 10 5 5m0-5-5 5"/>
      <path v-else d="M15.5 8a6 6 0 0 1 0 8M18.5 4.5a10 10 0 0 1 0 15"/>
    </svg>
    <span>{{ label }}</span>
  </button>
</template>
<script setup>
import { computed } from 'vue'
import { useMessage } from 'naive-ui'
import { useMoonSound } from '@/composables/useMoonSound'
const { enabled, starting, toggle, supported } = useMoonSound()
const message = useMessage()
const label = computed(() => starting.value ? '加载中' : enabled.value ? '关闭声音' : '开启声音')
function change() {
  toggle().catch(() => message.warning('声音加载失败，可稍后再试'))
}
</script>
<style scoped>
button { display:inline-flex; align-items:center; justify-content:center; padding:0; gap:7px; color:inherit; background:none; border:none; cursor:pointer; }
button[aria-pressed=true] { color:#ffe1ac; }
svg { fill:none; stroke:currentColor; stroke-width:1.55; stroke-linejoin:round; stroke-linecap:round; width:20px; height:20px; }
@media(max-width:720px){ span { display:none } }
</style>
