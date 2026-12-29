<template>
  <div class="station-width home">
    <StationHero />
    <section id="quick-access" aria-labelledby="bench-title">
      <div class="heading-row">
        <h2 id="bench-title">我的工作台</h2>
        <router-link v-if="desk.byKey.has('Tasks')" class="tasks-link" to="/tasks">
          <ToolSymbol name="Tasks" :size="18" />我的任务<n-icon size="15"><ArrowForwardOutline /></n-icon>
        </router-link>
        <div role="group" class="filters" aria-label="筛选工具">
          <button v-for="category in categories" :key="category" :aria-pressed="current === category"
            type="button" @click="selected = category">{{ category }}</button>
        </div>
      </div>
      <TransitionGroup name="tool" tag="div" class="tool-grid"
        :class="{ 'wide-set': shown.length >= 9 || shown.length === 5, trio: shown.length === 3 }" appear>
        <article v-for="(tool, index) in shown" :key="tool.key" class="tool" :style="{ '--order': Math.min(index, 8) }"
          @pointermove="spotlight">
          <router-link :to="tool.path" class="tool-link">
            <DeskIllustration :name="tool.key" />
            <div class="tool-copy">
              <h3>{{ tool.title }}
                <n-icon v-if="tool.needsLogin" size="14" aria-label="需登录" title="需登录"><LockClosedOutline /></n-icon>
              </h3>
              <p v-if="tool.key === 'Focus' && focus.active">{{ focus.clock.phase === 'paused' ? '已暂停' : '剩余' }} {{ focus.label }}</p>
              <p v-else>{{ tool.description }}</p>
            </div>
          </router-link>
          <button type="button" class="pin" :aria-pressed="desk.pins.includes(tool.key)"
            :title="desk.pins.includes(tool.key) ? '取消固定' : '固定到最前'"
            :aria-label="(desk.pins.includes(tool.key) ? '取消固定' : '固定') + tool.title"
            @click="pin(tool)">
            <n-icon size="17"><Star v-if="desk.pins.includes(tool.key)" /><StarOutline v-else /></n-icon>
          </button>
        </article>
      </TransitionGroup>
      <div v-if="!shown.length" class="empty">
        <p>点工具右上角的星标，就能把它固定在这台设备上。</p>
        <button class="station-action" type="button" @click="selected = '全部'">浏览全部工具</button>
      </div>
    </section>
    <StationUpdates />
  </div>
</template>
<script setup>
import { computed, ref } from 'vue'
import { NIcon, useMessage } from 'naive-ui'
import { ArrowForwardOutline, StarOutline, Star, LockClosedOutline } from '@vicons/ionicons5'
import { useWorkbench } from '@/stores/workbench'
import { useFocus } from '@/stores/focus'
import ToolSymbol from '@/components/common/ToolSymbol.vue'
import DeskIllustration from './DeskIllustration.vue'
import StationHero from './StationHero.vue'
import StationUpdates from './StationUpdates.vue'

const desk = useWorkbench()
const focus = useFocus()
const message = useMessage()
const selected = ref('全部')
const tools = computed(() => desk.sorted.filter(item => !['社区', '个人'].includes(item.group)))
const categories = computed(() => ['全部', ...['研究', '创作', '休闲', '月下'].filter(category => tools.value.some(t => t.group === category)), '已固定'])
const current = computed(() => categories.value.includes(selected.value) ? selected.value : '全部')
const shown = computed(() => tools.value.filter(item => {
  if (current.value === '已固定') return desk.pins.includes(item.key)
  return current.value === '全部' || current.value === item.group
}))

function spotlight(event) {
  if (event.pointerType !== 'mouse') return
  const tile = event.currentTarget
  const bounds = tile.getBoundingClientRect()
  tile.style.setProperty('--x', (event.clientX - bounds.left) + 'px')
  tile.style.setProperty('--y', (event.clientY - bounds.top) + 'px')
}

let pinNotice
function pin(tool) {
  pinNotice?.destroy()
  pinNotice = desk.togglePin(tool.key)
    ? message.success(desk.pins.includes(tool.key) ? '已固定到最前' : '已取消固定', { duration: 1200 })
    : message.info('浏览器无法保存偏好，仅本次访问有效')
}
</script>

<style scoped lang="scss">
.home { padding: 8px 0 48px; }
#quick-access { margin-top: clamp(26px, 2.5vw, 38px); scroll-margin-top: 16px; }
.heading-row, .tasks-link, .filters, .tool-copy h3 { display: flex; align-items: center; }
.heading-row { gap: 22px; margin-bottom: 18px; }
h2 { color: var(--desk-text); font-size: clamp(22px, 1.75vw, 26px); line-height: 1.5; letter-spacing: .015em; font-weight: 650; }
.tasks-link { order: 2; gap: 6px; margin-left: auto; font-size: 14px; text-decoration: none; color: var(--desk-accent); padding: 7px 0; font-weight: 600; }
.tasks-link:hover { text-decoration: underline; text-underline-offset: 4px; }
.filters { gap: 4px; }
.filters button, .pin { appearance: none; background: none; border: none; cursor: pointer; color: var(--desk-muted); }
.filters button { padding: 7px 14px; border-radius: 19px; font-size: 14px; font-weight: 500; white-space: nowrap; min-height: 36px; }
.filters button:hover { background: var(--desk-soft); }
.filters button[aria-pressed=true] { color: var(--desk-accent); background: var(--desk-tint); font-weight: 650; }
.tool-grid { display: grid; grid-template-columns: repeat(4,minmax(0,1fr)); gap: 16px; }
.tool { position: relative; min-width: 0; border-radius: var(--desk-radius); background: var(--desk-surface); border: 1px solid var(--desk-border); box-shadow: var(--desk-shadow); transition: transform .22s var(--desk-ease), box-shadow .22s, border-color .22s; }
.tool-link {
  display: flex; flex-direction: column; align-items: flex-start; gap: 12px; padding: 19px 22px 21px;
  height: 100%; min-width: 0; text-decoration: none; color: var(--desk-text); border-radius: inherit;
}
.tool-copy { min-width: 0; }
.tool-copy h3 { font-size: 18px; font-weight: 650; line-height: 1.4; gap: 8px; }
.tool-copy .n-icon { color: var(--desk-subtle); }
.tool-copy p { font-size: 13px; color: var(--desk-muted); line-height: 1.6; margin-top: 5px; text-wrap: balance; }
.art { margin-left: -3px; transition: transform .25s var(--desk-ease); }
.pin { display: grid; place-items: center; border-radius: 50%; position: absolute; top: 8px; right: 8px; width: 38px; height: 38px; color: var(--desk-subtle); }
.pin[aria-pressed=true] { color: #be741b; }
html.dark .pin[aria-pressed=true] { color: #ffc071; }
.empty { min-height: 176px; display: grid; place-content: center; justify-items: center; gap: 20px; padding: 24px; text-align: center; border: 1px dashed var(--desk-border); border-radius: var(--desk-radius); color: var(--desk-muted); }
@media (hover: hover) and (pointer: fine) {
  .tool:has(.tool-link:hover) { transform: translateY(-3px); box-shadow: var(--desk-shadow-raised); border-color: color-mix(in srgb, var(--desk-accent) 36%, var(--desk-border)); }
  .tool-link:hover .art { transform: rotate(-6deg) scale(1.06); }
  .pin:hover { background: var(--desk-soft); color: var(--desk-accent); }
}
@media (max-width: 1110px) {
  .tool-link { padding: 16px; }
  .tool-grid { gap: 12px; }
}
@media (min-width: 921px) {
  .tool-grid.trio { grid-template-columns: repeat(3, minmax(0,1fr)); }
  .tool-grid.wide-set {
    grid-template-columns: repeat(5, minmax(0,1fr));
    .tool-link { padding-inline: clamp(13px, 1.35vw, 19px); }
  }
}
@media (max-width: 920px) {
  .filters button { padding-inline: 10px; }
  .tool-grid { grid-template-columns: repeat(2, minmax(0,1fr)); }
  .tool-link { flex-direction: row; align-items: center; padding: 24px 35px 24px 16px; }
  .art { flex: none; width: 52px; }
  .pin { right: 1px; top: 1px; }
}
@media (max-width: 730px) {
  .home { padding-top: 3px; }
  .heading-row { flex-wrap: wrap; gap: 10px; margin-bottom: 13px; }
  .tasks-link { order: 0; }
  .filters { flex-basis: 100%; display: grid; grid-template-columns: repeat(5, 1fr) 1.3fr; gap: 2px; }
  .filters button { padding: 8px 2px; }
  .tool-link { flex-direction: column; align-items: flex-start; gap: 9px; padding: 14px; }
  .tool-copy h3 { font-size: 16px; }
  .tool-copy p { font-size: 12px; line-height: 1.55; }
  .art { width: 49px; }
  .pin { width: 40px; height: 40px; }
}
@media (max-width: 730px) and (max-height: 740px) {
  #quick-access { margin-top: 15px; }
  .heading-row { gap: 5px; margin-bottom: 9px; }
}
@media (max-width: 380px) {
  .filters button { padding-block: 7px; font-size: 13px; }
  .tool-grid { gap: 9px; }
  .tool-link { padding: 11px; }
}
@media (prefers-reduced-motion: no-preference) {
  .tool-grid { position: relative; }
  .tool.tool-enter-active { transition: opacity .4s, transform .52s var(--desk-ease); transition-delay: calc(36ms * var(--order)); }
  .tool-enter-from { opacity: 0; transform: translateY(15px); }
  .tool.tool-move { transition: transform .48s var(--desk-ease); }
  .pin[aria-pressed=true] .n-icon { animation: star-pop .4s var(--desk-ease); }
  .tool-link:hover { background: radial-gradient(145px circle at var(--x) var(--y), color-mix(in srgb, var(--desk-tint) 70%, transparent), transparent); }
  @keyframes star-pop { 50% { transform: scale(1.48) rotate(26deg); } }
}
</style>
