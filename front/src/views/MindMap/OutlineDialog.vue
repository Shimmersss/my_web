<template>
  <dialog ref="sheet" aria-labelledby="map-form-title" :class="{ wide }" @close="reset">
    <form @submit.prevent="submit">
      <h2 id="map-form-title">{{ titles[mode] }}</h2>
      <template v-if="wide">
        <p>首行写中心主题，下面每行一个要点。缩进两格写下一级，也支持 Markdown 标题和列表。</p>
        <div class="tools">
          <button type="button" @click="picker.click()" :disabled="loading">打开文本文件</button>
          <input ref="picker" type="file" hidden accept=".md,.txt,text/plain,text/markdown" aria-label="选择大纲文件" @change="read" />
          <button type="button" @click="text = example" :disabled="loading">填入示例</button>
          <button type="button" @click="text = ''" :disabled="loading">清空输入</button>
        </div>
        <textarea v-model="text" ref="editor" aria-label="文字大纲" rows="12" :disabled="loading" spellcheck="false"
          :placeholder="example" @keydown.ctrl.enter.prevent="submit" @keydown.meta.enter.prevent="submit" />
        <small>最多 8 层、160 个节点。全部按纯文字处理。按 Esc 取消，按 Ctrl / ⌘ + 回车应用。</small>
      </template>
      <template v-else>
        <label for="map-label">{{ mode === 'new' ? '新导图的中心主题' : '节点文字' }}</label>
        <input v-model="text" id="map-label" ref="editor" autocomplete="off" :maxlength="limits.length"
          placeholder="写一个简短的想法" />
        <small>{{ text.length }} / {{ limits.length }}</small>
      </template>
      <p role="alert" v-if="error" class="error">{{ error }}</p>
      <div class="actions">
        <button class="station-action" type="button" @click="sheet.close()">取消</button>
        <button class="station-action primary" type="submit" :disabled="loading || !text.trim()">
          {{ wide ? '应用大纲' : mode === 'new' ? '创建导图' : '确定' }}
        </button>
      </div>
    </form>
  </dialog>
</template>
<script setup>
import { computed, nextTick, ref, onBeforeUnmount } from 'vue'
import { example, parseOutline, createNode, limits } from './outline'

const emit = defineEmits(['apply', 'draft'])
const titles = { new: '新建导图', edit: '修改节点', add: '添加分支', sibling: '添加同级', outline: '编辑大纲' }
const sheet = ref()
const picker = ref()
const editor = ref()
const mode = ref('')
const wide = computed(() => mode.value === 'outline')
const text = ref('')
const error = ref('')
const loading = ref(false)
let request = 0
function reset() {
  request++
  text.value = error.value = ''
  loading.value = false
  emit('draft', false)
}
async function show(action, value = '') {
  if (sheet.value?.open) return
  reset()
  mode.value = action
  text.value = value
  await nextTick()
  if (!sheet.value) return
  sheet.value.showModal()
  editor.value.focus()
  if (wide.value) editor.value.setSelectionRange(0, 0)
  else editor.value.select()
  emit('draft', true)
}
async function read(event) {
  const file = event.target.files?.[0]
  event.target.value = ''
  if (!file) return
  const id = ++request
  loading.value = true
  error.value = ''
  try {
    if (file.size > 192000) throw new Error('请选择 192 KB 以内的 UTF-8 文本。')
    const value = new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer())
    if (id !== request) return
    if (!value.trim() || value.includes('\0') || value.length > limits.input) throw new Error('请打开 1 至 48,000 字符的 UTF-8 文本。')
    text.value = value
  } catch (reason) {
    if (id === request) error.value = reason instanceof TypeError || reason instanceof DOMException ? '请打开有效的 UTF-8 文本文件。' : reason.message
  } finally { if (id === request) loading.value = false }
}
function submit() {
  if (loading.value) return
  try {
    const value = wide.value ? parseOutline(text.value) : mode.value === 'new' ? createNode(text.value) : text.value
    emit('apply', mode.value, value)
    sheet.value.close()
  } catch (reason) { error.value = reason.message }
}
onBeforeUnmount(() => { request++ })
defineExpose({ show })
</script>
<style scoped>
dialog {
  margin: auto; width: min(430px, 94vw); max-width: 94vw; max-height: 90dvh; box-sizing: border-box;
  background: var(--desk-surface); color: var(--desk-text); border: 1px solid var(--desk-border);
  padding: clamp(17px, 3vw, 30px); border-radius: 20px; box-shadow: var(--desk-shadow-raised);
}
dialog.wide { width: min(650px, 94vw); }
dialog::backdrop { background: #07182d96; }
h2 { font: 600 22px/1.4 var(--station-serif); margin: 0 0 14px; }
p, small { color: var(--desk-muted); font-size: 14px; }
small { display: block; margin: 4px 0; font-size: 13px; }
input:not([hidden]), textarea {
  display: block; width: 100%; font: inherit; font-size: 16px; border: 1px solid var(--desk-border);
  padding: 10px; border-radius: 9px; color: var(--desk-text); background: var(--desk-bg); margin-top: 8px;
}
textarea { resize: vertical; max-height: 42dvh; min-height: 120px; line-height: 1.7; tab-size: 2; }
.error { margin-top: 8px; color: var(--desk-accent); }
.tools, .actions { display: flex; flex-wrap: wrap; gap: 6px 16px; margin-top: 14px; }
.actions { justify-content: end; margin-top: 20px; }
.tools button { padding: 0; color: var(--station-teal); font-weight: 550; background: transparent; border: none; cursor: pointer; min-height: 36px; }
</style>
