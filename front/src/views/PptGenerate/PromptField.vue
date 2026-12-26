<template>
  <div class="prompt-field" :style="{ '--min-lines': min, '--max-lines': max }">
    <div class="lines">
      <textarea v-bind="$attrs" v-model="value" :maxlength="limit" :rows="min" />
      <span aria-hidden="true">{{ value + ' ' }}</span>
    </div>
    <small>{{ value.length }} / {{ limit }}</small>
  </div>
</template>

<script setup>
defineOptions({ inheritAttrs: false })
defineProps({ limit: { type: Number, required: true }, min: { type: Number, default: 4 }, max: { type: Number, default: 14 } })
const value = defineModel({ type: String, default: '' })
</script>

<style scoped>
.prompt-field {
  background: var(--desk-bg); border: 1px solid var(--desk-border); border-radius: 14px;
  transition: box-shadow .2s, border-color .2s;
}
.prompt-field:focus-within {
  border-color: var(--desk-accent);
  box-shadow: 0 0 0 3px var(--desk-tint);
}
/* Both cells size the same grid row. Long input can scroll independently
   once the cap is reached, without observing and rewriting the row height. */
.lines { display: grid; grid-template-columns: minmax(0, 1fr); }
textarea, .lines span {
  grid-area: 1 / 1; margin: 0; padding: 13px 15px 4px; border: 0; min-width: 0; width: 100%;
  font: inherit; font-size: 16px; line-height: 1.7; white-space: pre-wrap; overflow-wrap: anywhere;
  min-height: calc(var(--min-lines) * 1.7em + 17px);
  max-height: calc(var(--max-lines) * 1.7em + 17px);
}
textarea {
  display: block; resize: none; background: transparent; color: inherit; border-radius: 14px;
  align-self: stretch; box-shadow: none; outline: none;
}
textarea:focus-visible { outline: none; }
textarea::placeholder { color: var(--desk-subtle); }
.lines span { visibility: hidden; pointer-events: none; overflow: clip; }
small { display: block; text-align: right; font-size: 12px; color: var(--desk-muted); padding: 3px 14px 9px; font-variant-numeric: tabular-nums; }
@media (forced-colors: active) { textarea:focus-visible { outline: 2px solid Highlight; } }
</style>
