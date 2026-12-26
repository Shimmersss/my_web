<template>
  <div class="clips" :class="{ chosen: usingClips }">
    <n-icon size="23" aria-hidden="true"><ReaderOutline /></n-icon>
    <div role="status">
      <template v-if="usingClips">
        <strong>已摘取 {{ selection.pieces.length }} 段</strong>
        <p>这份资料只上传选中文字和原页码。PDF 留在本机。</p>
      </template>
      <template v-else>
        <strong>当前使用整份 PDF</strong>
        <p v-if="selection">生成时上传完整原件。已摘 {{ selection.pieces.length }} 段，可切回摘录。</p>
        <p v-else>提交时上传原件。也可以在本机挑出几段文字。</p>
      </template>
      <p v-if="error" class="error" role="alert">{{ error }}</p>
    </div>
    <div class="choices">
      <button type="button" :disabled="disabled || opening" aria-haspopup="dialog" @click="open">
        {{ opening ? '正在打开…' : selection ? '核对摘录' : '从 PDF 选段' }}
        <n-icon size="17" aria-hidden="true"><ChevronForwardOutline /></n-icon>
      </button>
      <button v-if="selection" type="button" class="switch" :disabled="disabled || opening"
        :aria-haspopup="usingClips ? 'dialog' : undefined" @click="emit('switch')">
        {{ usingClips ? '改用原件' : '改用摘录' }}
      </button>
    </div>
    <component :is="reader" v-if="reader" :file="file" staged :selected="selection?.pieces"
      @apply="emit('apply', $event)" @close="close" />
  </div>
</template>

<script setup>
import { onBeforeUnmount, ref, shallowRef, watch } from 'vue'
import { NIcon } from 'naive-ui'
import { ChevronForwardOutline, ReaderOutline } from '@vicons/ionicons5'

const props = defineProps({ file: { type: File, required: true }, selection: Object, usingClips: Boolean, disabled: Boolean })
const emit = defineEmits(['apply', 'editing', 'switch'])
const reader = shallowRef(null)
const opening = ref(false)
const error = ref('')
let generation = 0

function close() {
  generation++
  reader.value = null
  opening.value = false
  emit('editing', false)
}

async function open() {
  if (props.disabled || opening.value || reader.value) return
  const current = ++generation
  opening.value = true
  emit('editing', true)
  error.value = ''
  try {
    const module = await import('../Excerpt/LocalReader.vue')
    if (generation !== current) return
    reader.value = module.default
    opening.value = false
  } catch {
    if (generation !== current) return
    error.value = '阅读器未能加载，请检查网络后重试。'
    close()
  }
}

watch(() => props.file, () => { error.value = ''; close() })
onBeforeUnmount(close)
</script>

<style scoped>
.clips {
  display: flex; gap: 11px; flex-wrap: wrap; align-items: center; padding: 13px 16px; margin-top: 12px;
  color: var(--station-teal); background: var(--station-teal-soft); border-radius: 14px; font-size: 14px;
}
.clips > [role=status] { flex: 1 1 190px; min-width: 0; }
.choices { display: flex; align-items: center; gap: 5px; flex-wrap: wrap; }
.switch { background: none; border-color: transparent; font-weight: 500; padding: 6px 10px; }
.clips p { font-size: 13px; line-height: 1.6; margin-top: 3px; color: var(--desk-text); }
.clips p.error { color: var(--desk-accent); }
button {
  display: inline-flex; align-items: center; justify-content: center; gap: 3px; background: var(--desk-surface);
  border: 1px solid var(--desk-border); min-height: 40px; font: inherit; font-weight: 600; padding: 6px 10px 6px 14px;
  color: inherit; border-radius: 12px; cursor: pointer;
}
button:hover { border-color: currentColor; }
button:disabled { cursor: default; opacity: .6; }
@media (max-width: 520px) {
  .clips { padding: 12px; gap: 8px; }
  .choices { width: 100%; }
  button { flex: 1; min-height: 44px; white-space: nowrap; }
  .switch { flex: none; }
}
@media (prefers-reduced-motion: no-preference) {
  .chosen > i { animation: saved .44s var(--desk-ease); }
}
@keyframes saved {
  0% { transform: translateY(6px) rotate(15deg); }
  48% { transform: translateY(-3px) rotate(-10deg) scale(1.2); }
}
</style>
