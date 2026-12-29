<template>
  <div class="map-shell">
    <div class="firmament">
      <img :src="bay" class="shore" alt="" width="1536" height="1024">
      <span class="sky-state">{{ sky.status }} · {{ sky.points.length.toLocaleString() }} 颗恒星</span>
      <div class="sky-box">
        <button type="button" class="dial" aria-label="仰望星盘，点击星点，或使用左右方向键切换亮星"
          @keydown.left.prevent="cycle(-1)" @keydown.right.prevent="cycle(1)" @click="select">
          <canvas ref="canvas" aria-hidden="true"></canvas>
        </button>
      </div>
      <p class="caption" aria-live="polite" :aria-hidden="playing">
        {{ selected.name }} · {{ selected.altitude >= 0 ? direction(selected.azimuth) + '方 ' + Math.round(selected.altitude) + '°' : '地平线下' }}
      </p>
    </div>
    <div class="legend">
      <button v-if="featured" type="button" class="follow"
        :aria-label="'查看' + featured.title + '的下一颗星'" title="查看下一颗星"
        @click="emit('choose', featured.members[(member + 1) % featured.members.length])">
        {{ featured.title }}<span>{{ member + 1 }} / {{ featured.members.length }}</span>
        <n-icon aria-hidden="true" size="15"><ChevronForward /></n-icon>
      </button>
      <span v-else>上北下南，左东右西</span>
      <div class="layers" role="group" aria-label="星图图层">
        <button type="button" :aria-pressed="showNames" @click="showNames = !showNames">星名</button>
        <button type="button" :aria-pressed="showLines" @click="showLines = !showLines">连线</button>
        <button type="button" :aria-pressed="showGrid" @click="showGrid = !showGrid">网格</button>
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed, ref, watch } from 'vue'
import { NIcon } from 'naive-ui'
import { ChevronForward } from '@vicons/ionicons5'
import bay from '@/assets/images/observatory/bay.webp'
import { drawMap } from './drawing'
import { useDial } from './useDial'
import { direction } from './sky'

const props = defineProps({ sky: Object, selected: Object, playing: Boolean, featured: Object })
const emit = defineEmits(['choose'])
const showNames = ref(true)
const showLines = ref(true)
const showGrid = ref(true)
const member = computed(() => props.featured?.members.indexOf(props.selected.id))
watch(() => props.featured, pattern => { if (pattern) showLines.value = true })

const { canvas, pick } = useDial(
  [() => props.sky, () => props.selected, () => props.featured, showNames, showLines, showGrid],
  (ctx, size) => drawMap(ctx, size, {
    sky: props.sky, selected: props.selected, featured: props.featured, showGrid: showGrid.value,
    showNames: showNames.value, showLines: showLines.value
  })
)

function select(event) {
  if (!event.detail) return cycle(1)
  const entry = pick(event)
  if (entry) emit('choose', entry.id)
}

function cycle(step) {
  const options = [...props.sky.bodies.filter(p => p.altitude >= 0), ...props.sky.points.filter(p => p.named)]
  const current = options.indexOf(props.selected)
  const next = current < 0 ? 0 : (current + step + options.length) % options.length
  if (options[next]) emit('choose', options[next].id)
}
</script>

<style scoped>
.map-shell {
  display: grid; grid-template-rows: minmax(0, 1fr) auto;
  background: #051932; color: #eaf5ff; border-radius: 22px;
}
.firmament { position: relative; min-height: clamp(455px, 40vw, 580px); border-radius: inherit; }
.sky-box { position: absolute; inset: 0; container-type: size; }
.shore {
  position: absolute; left: 0; bottom: 0; width: 100%; height: auto; max-height: 100%;
  mask-image: linear-gradient(transparent, #000 20%); pointer-events: none;
  border-top-right-radius: inherit; border-top-left-radius: inherit;
}
.dial {
  position: absolute; width: min(97cqw, 87cqh); aspect-ratio: 1; top: 45%; left: 50%;
  transform: translate(-50%, -50%); background: none; border: none; cursor: crosshair;
  border-radius: 50%; -webkit-tap-highlight-color: transparent;
}
.dial:focus-visible { outline-color: #ffdb91; outline-offset: 1px; }
canvas { display: block; width: 100%; height: 100%; }
.sky-state { position: absolute; top: 17px; left: 21px; color: #c9dfef; font-size: 13px; }
.caption {
  position: absolute; bottom: 10px; left: 50%; transform: translateX(-50%); pointer-events: none;
  background: #061a31d9; padding: 6px 14px; white-space: nowrap; border-radius: 25px;
  color: #ffe6b4; border: 1px solid #e6c98f48; font-size: 14px;
}
.legend, .layers, .layers button { display: flex; align-items: center; }
.legend {
  gap: 8px; padding: 8px 19px; justify-content: space-between; font-size: 13px;
  color: #bfd1e5; border-top: 1px solid #dbe9f426;
}
.layers button {
  color: #bdc9d9; min-height: 40px; min-width: 48px; padding: 0 10px; gap: 6px;
  background: transparent; cursor: pointer; font: inherit; border: 0; border-radius: 9px;
}
.layers button::before { content: ''; width: 7px; height: 7px; border-radius: 50%; border: 1px solid currentColor; }
.layers button[aria-pressed=true] { color: #ffdf9e; }
.layers button[aria-pressed=true]::before { background: currentColor; }
.follow {
  display: flex; align-items: center; gap: 5px; background: none; border: 0;
  font: inherit; color: #ffdf9e; min-height: 40px; cursor: pointer;
}
.follow:hover { text-decoration: underline; text-underline-offset: 4px; }
.follow:focus-visible, .layers button:focus-visible { outline-color: #ffdf9e; }
.layers button:hover { background: #b5d4ff17; }
@media(max-width: 960px) {
  .firmament { min-height: min(95vw, 540px); }
}
@media(max-width: 640px) {
  .map-shell { border-radius: 17px; }
  .firmament { min-height: min(112vw, 500px); }
  .sky-state { top: 9px; left: 14px; font-size: 12px; }
  .dial { width: min(99cqw, 87cqh); top: 46%; }
  .caption { bottom: 6px; font-size: 13px; padding: 4px 12px; }
  .legend { padding: 3px 10px; gap: 2px; font-size: 12px; }
  .layers button { padding: 0 7px; min-width: 42px; gap: 4px; }
}
@media(max-width: 430px) { .follow span { display: none; } }
@media(max-width: 354px) {
  .legend { padding: 3px 7px; }
  .layers button { padding: 0 4px; }
}
</style>
