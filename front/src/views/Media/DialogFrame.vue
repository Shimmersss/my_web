<template>
  <dialog ref="dialog" class="cine-dialog" :aria-labelledby="labelledby"
    @cancel.prevent="cancel" @pointerdown="backdropStart" @click="backdropEnd">
    <slot />
  </dialog>
</template>

<script setup>
import { onBeforeUnmount, onMounted, ref } from 'vue'
const props = defineProps({ labelledby: { type: String, required: true }, busy: Boolean })
const emit = defineEmits(['close'])
const dialog = ref()
let trigger
let outside = false
function cancel() {
  if (document.fullscreenElement) { document.exitFullscreen?.(); return }
  if (!props.busy) emit('close')
}
function isBackdrop(e) {
  if (e.target !== dialog.value) return false
  const { left, top, right, bottom } = dialog.value.getBoundingClientRect()
  return e.clientX < left || e.clientX > right || e.clientY < top || e.clientY > bottom
}
function backdropStart(e) { outside = isBackdrop(e) }
function backdropEnd(e) {
  if (outside && isBackdrop(e)) cancel()
  outside = false
}
onMounted(() => {
  trigger = document.activeElement
  dialog.value.showModal()
})
onBeforeUnmount(() => {
  const tab = dialog.value?.closest('.cine-room')?.querySelector('.room-tabs [aria-current=page]')
  dialog.value?.close()
  if (trigger?.isConnected) trigger.focus({ preventScroll: true })
  if (!trigger?.isConnected || !trigger.getClientRects().length) tab?.focus({ preventScroll: true })
})
</script>

<style scoped>
.cine-dialog {
  position: fixed; inset: 0; margin: auto; border: 1px solid var(--desk-border);
  width: min(calc(100vw - 36px), 770px);
  max-width: none; max-height: min(900px, calc(100vh - 48px)); max-height: min(900px, calc(100dvh - 48px));
  padding: 0; border-radius: 22px; overflow: auto; overscroll-behavior: contain;
  background: var(--desk-surface); color: var(--desk-text); box-shadow: 0 28px 95px #0005;
}
.cine-dialog::backdrop { background: rgb(4 11 22 / 69%); backdrop-filter: blur(10px); }
@media (prefers-reduced-motion: no-preference) {
  .cine-dialog[open] { animation: unfold .32s var(--desk-ease); }
  @keyframes unfold { from { transform: translateY(12px) scale(.98); opacity: .5; } }
}
@media (max-width: 600px) {
  .cine-dialog { width: calc(100vw - 16px); border-radius: 16px; max-height: calc(100dvh - 20px); }
}
</style>
