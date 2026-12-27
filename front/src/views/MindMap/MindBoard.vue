<template>
  <div class="map-board" @keydown="onKey">
    <div ref="canvas" class="drawing" />
    <p v-if="problem" role="alert">{{ problem }}</p>
    <div v-else class="view-controls" role="group" aria-label="导图视角">
      <button type="button" @click="zoom(-.15)" :disabled="scale <= .21" aria-label="缩小导图"><n-icon aria-hidden="true"><RemoveOutline /></n-icon></button>
      <button type="button" @click="zoom(1 - scale)" aria-label="恢复原大">{{ Math.round(scale * 100) }}%</button>
      <button type="button" @click="zoom(.15)" :disabled="scale >= 1.99" aria-label="放大导图"><n-icon aria-hidden="true"><AddOutline /></n-icon></button>
      <button type="button" @click="fit()" aria-label="总览整张导图" title="总览整张导图"><n-icon aria-hidden="true"><ScanOutline /></n-icon></button>
    </div>
  </div>
</template>

<script setup>
import { onMounted, onBeforeUnmount, ref, watch } from 'vue'
import { NIcon, useMessage } from 'naive-ui'
import { RemoveOutline, AddOutline, ScanOutline } from '@vicons/ionicons5'
import MindElixir, { SIDE, RIGHT } from 'mind-elixir'
import 'mind-elixir/style.css'
import { useThemeStore } from '@/stores/theme'
import { readTree, entries } from './outline'
import { drawPicture } from './picture'

const props = defineProps({ root: Object, selection: String, right: Boolean })
const emit = defineEmits(['select', 'change', 'action', 'ready'])
const theme = useThemeStore()
const message = useMessage()
const canvas = ref()
const scale = ref(1)
const problem = ref('')
let engine, observer, initialized = false

function colors() {
  const dark = theme.isDark
  return {
    name: 'Coast', type: dark ? 'dark' : 'light',
    palette: dark ? ['#8bd4bd', '#efaa7f', '#93b9ea', '#d2accd', '#d9ca90']
      : ['#47988e', '#de845f', '#6091bb', '#a67899', '#c09954'],
    cssVar: {
      '--bgcolor': 'transparent', '--color': 'var(--desk-text)', '--main-color': 'var(--desk-text)',
      '--root-color': dark ? '#182c37' : '#fffaf1', '--root-bgcolor': dark ? '#f8c48a' : '#ae412d',
      '--main-bgcolor': 'var(--desk-surface)', '--selected': dark ? '#ffbe82' : '#28726b',
      '--main-border': '1.5px solid var(--desk-border)', '--root-radius': '16px', '--main-radius': '12px',
      '--node-gap-x': '27px', '--node-gap-y': '10px', '--main-gap-x': '42px', '--main-gap-y': '30px',
      '--map-padding': '42px 25px 62px', '--topic-padding': '5px 7px'
    }
  }
}

function zoom(step) {
  if (initialized) engine.scale(Math.min(2, Math.max(.2, scale.value + step)))
}
function fit(readable = false) {
  if (!initialized || !canvas.value?.clientWidth) return
  engine.scaleFit()
  if (readable && engine.scaleVal < .685) {
    engine.scale(.685)
    highlight()
  }
}
function highlight(center = false) {
  if (!initialized) return
  const target = engine.nodes.querySelector('[data-nodeid="me' + props.selection + '"]')
  if (target) {
    engine.selectNode(target)
    if (center) engine.scrollIntoView(target, true)
  }
}
function refresh() {
  if (!initialized) return
  engine.refresh({ nodeData: props.root })
  highlight()
}
function readOperation() {
  // The engine mutates parent pointers and can move several nodes together.
  // Keep a clean snapshot and reject a drop that would exceed the depth limit.
  if (!initialized) return
  try {
    const value = readTree(engine.getData().nodeData)
    const visible = entries(value).filter(row => !row.ancestors.some(node => node.expanded === false))
    const selected = visible.some(row => row.node.id === props.selection) ? props.selection : value.id
    emit('change', { root: value, selection: selected })
  } catch (error) {
    message.warning(error.message)
    refresh()
  }
}
function onKey(event) {
  if (!initialized || !engine.container.contains(event.target) || event.isComposing || event.ctrlKey || event.metaKey || event.altKey) return
  const action = { Enter: 'edit', Insert: 'add', Delete: 'remove' }[event.key]
  if (action) {
    event.preventDefault()
    emit('action', action)
  } else if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Home'].includes(event.key)) {
    event.preventDefault()
    const rows = entries(props.root).filter(row => !row.ancestors.some(node => node.expanded === false))
    const i = Math.max(0, rows.findIndex(row => row.node.id === props.selection))
    const row = rows[i]
    const next = {
      ArrowUp: rows[i - 1]?.node, ArrowDown: rows[i + 1]?.node, ArrowLeft: row.parent,
      ArrowRight: row.node.expanded !== false && row.node.children[0], Home: props.root
    }[event.key]
    if (next) emit('select', next.id)
  }
}

onMounted(async () => {
  try {
    engine = new MindElixir({
      el: canvas.value, direction: props.right ? RIGHT : SIDE, theme: colors(),
      toolBar: false, contextMenu: false, keypress: false, allowUndo: false,
      alignment: 'nodes', editable: true, mouseSelectionButton: 2, scaleMax: 2,
      before: {
        beginEdit(element) {
          if (element) emit('select', element.nodeObj.id)
          emit('action', 'edit')
          return false
        }
      }
    })
    engine.container.setAttribute('aria-label', '思维导图。上下选择，左右切换层级，回车改名，Insert 加分支。')
    engine.container.setAttribute('role', 'group')
    await engine.init({ nodeData: props.root })
    if (!engine) return
    // A layout pass recreates the SVG branches. Their accessible content is
    // already available as text nodes and the keyboard-accessible outline.
    engine.bus.addListener('linkDiv', () => {
      for (const line of engine.nodes.querySelectorAll('svg.lines,svg.subLines,svg.topiclinks,svg.summary')) {
        line.setAttribute('aria-hidden', 'true')
      }
    })
    engine.bus.addListener('scale', factor => { scale.value = factor })
    engine.bus.addListener('selectNodes', nodes => {
      const node = nodes.at(-1)
      if (node && node.id !== props.selection) emit('select', node.id)
    })
    engine.bus.addListener('operation', () => queueMicrotask(readOperation))
    initialized = true
    refresh()
    fit(true)
    observer = new ResizeObserver(() => fit(true))
    observer.observe(canvas.value)
    emit('ready')
  } catch {
    if (canvas.value) problem.value = '画布暂时无法显示，仍可编辑和保存文字大纲。'
  }
})
watch(() => [props.root, props.selection], ([root], [previous]) => {
  if (root !== previous) refresh()
  else highlight()
}, { flush: 'post' })
watch(() => props.right, right => {
  if (!initialized) return
  if (right) engine.initRight()
  else engine.initSide()
  highlight()
  fit(true)
})
watch(() => theme.isDark, () => {
  if (!initialized) return
  engine.changeTheme(colors())
  highlight()
})
onBeforeUnmount(() => {
  initialized = false
  observer?.disconnect()
  engine?.destroy()
  engine = null
})
defineExpose({ fit, center: () => highlight(true), picture: () => initialized ? drawPicture(engine, props.root) : null })
</script>

<style scoped>
.map-board {
  position: relative; isolation: isolate; background-color: var(--desk-surface);
  background-image: radial-gradient(color-mix(in srgb, var(--desk-text) 13%, transparent) .82px, transparent 1px);
  background-size: 17px 17px;
}
.drawing { position: absolute; inset: 0; width: 100%; height: 100%; }
p { position: absolute; inset: 25% 8% auto; color: var(--desk-accent); }
.drawing :deep(.map-container:focus-visible) { outline: 2px solid var(--station-teal); outline-offset: -3px; }
.drawing :deep(.map-container .me-tpc) { max-width: 13em; overflow-wrap: anywhere; line-height: 1.55; font-size: 16px; }
.drawing :deep(.map-container .me-root .me-tpc) { padding: 11px 19px; font-size: 21px; font-weight: 650; box-shadow: 0 4px 0 #62280c25; }
.drawing :deep(.map-container .me-main > .me-wrapper > .me-parent > .me-tpc) {
  font-weight: 600; font-size: 17px; padding: 8px 15px;
  background: var(--desk-soft); box-shadow: var(--desk-shadow);
}
.drawing :deep(.map-container .me-tpc.selected) { outline-offset: 3px; }
.drawing :deep(.map-container .me-epd) { background: var(--desk-surface); color: var(--desk-text); }
.view-controls {
  display: flex; position: absolute; bottom: 12px; left: 12px; align-items: center; border: 1px solid var(--desk-border);
  border-radius: 12px; background: var(--desk-glass); padding: 1px; box-shadow: var(--desk-shadow);
}
.view-controls button {
  border: 0; border-radius: 9px; color: var(--desk-text); font: inherit; font-variant-numeric: tabular-nums; font-size: 14px;
  padding: 4px; min-width: 37px; min-height: 38px; background: none; cursor: pointer; display: grid; place-content: center;
}
.view-controls button:disabled { opacity: .4; cursor: default; }
.view-controls button:enabled:hover { background: var(--desk-soft); }
.view-controls .n-icon { font-size: 20px; }
@media (prefers-reduced-motion: reduce) {
  .drawing :deep(.map-container *) { transition: none !important; animation: none !important; }
}
@media (max-width: 740px) {
  .drawing { height: calc(100% - 53px); }
  .view-controls { bottom: 8px; left: 50%; transform: translateX(-50%); }
  .drawing :deep(.map-container) {
    --main-gap-x: 22px !important; --node-gap-x: 16px !important; --node-gap-y: 4px !important;
    --main-gap-y: 12px !important; --map-padding: 16px 10px !important;
  }
  .drawing :deep(.map-container .me-tpc) { font-size: 15px; line-height: 1.35; max-width: 7.8em; }
  .drawing :deep(.map-container .me-root .me-tpc) { padding: 8px 9px; font-size: 17px; max-width: 5.5em; }
  .drawing :deep(.map-container .me-main > .me-wrapper > .me-parent > .me-tpc) {
    font-size: 16px; max-width: 5.5em; padding: 7px 8px;
  }
}
</style>
