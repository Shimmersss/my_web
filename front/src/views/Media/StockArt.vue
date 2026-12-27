<template>
  <div class="stock" aria-hidden="true" :style="{ '--base': palette[0], '--ray': palette[1] }">
    <div class="light"></div>
    <span v-if="title" class="initial">{{ first }}</span>
    <span v-if="caption" class="frame-code">{{ caption }}</span>
  </div>
</template>

<script setup>
import { computed } from 'vue'

const props = defineProps({ seed: { type: String, required: true }, title: String, caption: String })
const palettes = [
  ['#13253b', '#6fc4c7'], ['#321b32', '#ec9470'], ['#292141', '#a59cfe'],
  ['#123837', '#b1df83'], ['#3d261c', '#f6c36f'], ['#0d2441', '#6aa7e8']
]
const palette = computed(() => palettes[Array.from(props.seed).reduce((sum, c) => sum + c.codePointAt(0), 0) % palettes.length])
const first = computed(() => Array.from(props.title || '')[0] || '映')
</script>

<style scoped>
.stock {
  position: relative; width: 100%; height: 100%; overflow: hidden; container-type: inline-size; color: white;
  background: radial-gradient(ellipse at 77% 22%, color-mix(in srgb, var(--ray) 22%, transparent), transparent 50%), var(--base);
}
.light {
  position: absolute; width: 95%; aspect-ratio: 1; left: 28%; top: -13%; border-radius: 50%;
  background: repeating-radial-gradient(circle, transparent 0 3px, #fffffb25 3.5px 4px), conic-gradient(from 225deg, var(--ray), transparent 40%, var(--ray));
  transform: scaleY(.72) rotate(-26deg) skew(13deg);
}
.initial { position: absolute; top: 14%; left: 8%; color: #fff8eb; font: 500 23cqw/1.1 var(--station-serif); }
.frame-code { position: absolute; left: 9%; top: 70%; max-width: 82%; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; letter-spacing: .14em; font-size: 3.4cqw; }
</style>
