<template>
  <nav v-if="windowed.pages > 1" ref="bar" :aria-label="player ? '选集翻页' : '分集翻页'" :class="{ player }">
    <button type="button" :disabled="busy || windowed.current === 1" @click="turn(windowed.current - 1)">上一组</button>
    <select ref="range" aria-label="分集范围" :value="windowed.current" :disabled="busy"
      @change="turn(Number($event.target.value))">
      <option v-for="n in windowed.pages" :key="n" :value="n">
        {{ (n - 1) * pageSize + 1 }}–{{ Math.min(n * pageSize, count) }}
      </option>
    </select>
    <button type="button" :disabled="busy || windowed.current === windowed.pages" @click="turn(windowed.current + 1)">下一组</button>
    <span class="cine-hidden" role="status">共 {{ count }} 集，第 {{ windowed.current }} 组，共 {{ windowed.pages }} 组</span>
  </nav>
</template>

<script setup>
import { nextTick, ref } from 'vue'
import { pageSize } from './episodeWindow'
defineProps({ windowed: { type: Object, required: true }, count: Number, busy: Boolean, player: Boolean })
const emit = defineEmits(['turn'])
const bar = ref()
const range = ref()

function focus() {
  range.value?.focus({ preventScroll: true })
  range.value?.scrollIntoView({ block: 'center' })
}
async function turn(page) {
  const active = document.activeElement
  emit('turn', page)
  await nextTick()
  // A keyboard user who reaches the first or last page loses the active
  // button when it becomes disabled. Keep focus within the same controls.
  if (bar.value?.contains(active) && active.disabled) range.value?.focus({ preventScroll: true })
}
defineExpose({ focus })
</script>

<style scoped>
nav {
  display: flex; align-items: center; gap: 6px; justify-content: space-between;
  color: var(--station-teal); background: var(--desk-soft); border-radius: 12px;
  padding: 5px 8px; margin-bottom: 9px; font-variant-numeric: tabular-nums;
}
button { min-height: 42px; padding: 4px 6px; font-size: 14px; white-space: nowrap; }
button:disabled { opacity: .48; }
select {
  min-width: 0; max-width: 116px; min-height: 40px; background: var(--desk-surface);
  color: var(--desk-text); border: 1px solid var(--desk-border); border-radius: 8px;
  padding-inline: 6px; font-size: 14px; cursor: pointer;
}
nav.player { background: transparent; color: var(--light); padding: 0 15px 10px; margin: 0; }
.player button { min-height: 38px; font-size: 13px; }
.player select { max-width: 112px; min-height: 38px; background: #09101a; color: white; border-color: #ffffff2c; }
.player :focus-visible { outline: 2px solid var(--light); outline-offset: 2px; }
@media (max-width: 900px) { select { font-size: 16px; } }
</style>
