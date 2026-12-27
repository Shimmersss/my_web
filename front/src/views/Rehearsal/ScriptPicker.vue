<template>
  <button type="button" class="script-picker" :disabled="busy || disabled" @click="input.click()">
    <n-icon aria-hidden="true" :size="18"><DocumentTextOutline /></n-icon>{{ busy ? '读取中…' : title }}
  </button>
  <input ref="input" type="file" hidden accept=".txt,text/plain" aria-label="选择讲稿文件" @change="pick" />
</template>

<script setup>
import { ref, onBeforeUnmount } from 'vue'
import { NIcon, useMessage } from 'naive-ui'
import { DocumentTextOutline } from '@vicons/ionicons5'
import { parseScript, maxScriptBytes } from './timing'

const props = defineProps({ title: String, disabled: Boolean })
const emit = defineEmits(['open'])
const input = ref()
const busy = ref(false)
const message = useMessage()
let gone = false
onBeforeUnmount(() => { gone = true })

async function pick(event) {
  const file = event.target.files?.[0]
  event.target.value = ''
  if (!file || busy.value || props.disabled) return
  busy.value = true
  try {
    if (!file.size || file.size > maxScriptBytes) throw new Error('请选择 1 MB 以内的非空 UTF-8 文本文件。')
    const text = new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer())
    if (!gone && !props.disabled) emit('open', parseScript(text))
  } catch (error) {
    if (!gone) message.error(error instanceof DOMException || error instanceof TypeError
      ? '读取失败，请选择 UTF-8 编码的文本文件。' : error.message)
  } finally { busy.value = false }
}
</script>

<style scoped>
.script-picker {
  color: var(--station-teal); font: inherit; font-size: 14px; font-weight: 600; cursor: pointer;
  min-height: 42px; padding: 4px 0; display: inline-flex; align-items: center; gap: 6px;
  background: none; border: 0;
}
.script-picker:disabled { opacity: .55; cursor: default; }
.script-picker:not(:disabled):hover { text-decoration: underline; text-underline-offset: 4px; }
</style>
