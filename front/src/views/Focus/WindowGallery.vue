<template>
  <section class="gallery" aria-labelledby="gallery-title" ref="gallery">
    <div class="caption">
      <h2 id="gallery-title">车窗漫游</h2>
      <p>不计时也能看海。用「光绘」给明信片添颗星。</p>
    </div>
    <div class="windows">
      <button v-for="view in views" :key="view.sky" type="button" :data-sky="view.sky"
        aria-haspopup="dialog" @click="boardTrain($event.currentTarget, () => emit('visit', view.sky))">
        <img :src="view.sky === 'rain' && theme.isDark ? drizzle : view.image" alt=""
          loading="lazy" decoding="async" width="560" height="315" draggable="false" />
        <svg class="glints" aria-hidden="true" viewBox="0 0 256 144" fill="currentColor">
          <g v-if="view.sky === 'rain'" stroke="currentColor" stroke-linecap="round">
            <path v-for="(x, i) in [19, 58, 84, 130, 173, 191, 223, 247]" :key="x"
              :d="'M' + x + ' ' + (i * 41 % 92) + 'l-5 10'" :style="{ animationDelay: i * 0.095 + 's' }" />
          </g>
          <g v-else>
            <path v-for="(p, i) in points[view.sky]" :key="i" :transform="'translate(' + p + ')'"
              d="M-6 0 Q0 0 0-9 Q0 0 6 0 Q0 0 0 9 Q0 0-6 0" :style="{ animationDelay: i * 0.14 + 's' }" />
          </g>
        </svg>
        <span>{{ view.name }}<n-icon size="17" aria-hidden="true"><ArrowForwardOutline /></n-icon></span>
      </button>
    </div>
  </section>
</template>

<script setup>
import { ref } from 'vue'
import { NIcon } from 'naive-ui'
import { ArrowForwardOutline } from '@vicons/ionicons5'
import { boardTrain } from '@/utils/boardTrain'
import { useThemeStore } from '@/stores/theme'
import sunset from '@/assets/images/station/windows/view-sunset.webp'
import night from '@/assets/images/station/windows/view-night.webp'
import rain from '@/assets/images/station/windows/view-rain.webp'
import drizzle from '@/assets/images/station/windows/view-drizzle.webp'
import aurora from '@/assets/images/station/windows/view-aurora.webp'

const theme = useThemeStore()
const emit = defineEmits(['visit'])
const gallery = ref(null)
// Only use fixed scene names from the controls on this page.
const views = [
  { sky: 'sunset', name: '黄昏流萤', image: sunset },
  { sky: 'rain', name: '雨天车窗', image: rain },
  { sky: 'night', name: '星夜航线', image: night },
  { sky: 'aurora', name: '极光海岸', image: aurora }
]
const points = {
  sunset: ['141 97', '178 94', '194 102', '221 97'],
  night: ['166 21', '145 31', '81 49', '51 59'],
  aurora: ['54 54', '114 66', '175 65', '216 44']
}
defineExpose({
  restore(sky) {
    const target = Array.from(gallery.value.querySelectorAll('button')).find(b => b.dataset.sky === sky)
    target?.focus()
  }
})
</script>

<style scoped>
.gallery { margin-top: 38px; }
.caption { display: flex; flex-wrap: wrap; align-items: baseline; gap: 5px 18px; margin-bottom: 16px; }
h2 { color: var(--desk-text); font-size: 23px; letter-spacing: .04em; }
p { font-size: 14px; color: var(--desk-muted); }
.windows { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 16px; }
button {
  position: relative; overflow: clip; isolation: isolate; display: flex; align-items: end; padding: 0; border: 0;
  aspect-ratio: 16/9; color: #fffdf5; background: #112c47; border-radius: 17px; width: 100%;
  cursor: pointer; font: inherit; box-shadow: var(--desk-shadow);
}
img, .glints { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; z-index: -1; }
.glints path { opacity: 0; }
span {
  display: flex; width: 100%; align-items: center; justify-content: space-between;
  font-size: 17px; letter-spacing: .05em; font-weight: 600; padding: 37px 18px 14px;
  background: linear-gradient(transparent, #061321bd); text-shadow: 0 1px 4px #021224b8;
}
@media (max-width: 830px) {
  .windows { gap: 12px; grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
@media (max-width: 540px) {
  .gallery { margin-top: 29px; }
  .caption { margin-bottom: 12px; }
  h2 { font-size: 20px; }
  p { font-size: 13px; }
  .windows { gap: 10px; }
  button { border-radius: 13px; aspect-ratio: 1.53; }
  span { padding: 26px 11px 9px; font-size: 14px; }
}
@media (prefers-reduced-motion: no-preference) {
  button, .n-icon { transition: transform .32s var(--desk-ease), box-shadow .32s; }
  button:is(:hover, :focus-visible) { transform: translateY(-3px); box-shadow: var(--desk-shadow-raised); }
  button:is(:hover, :focus-visible) .n-icon { transform: translateX(4px); }
  button:is(:hover, :focus-visible) .glints path { animation: sparkle 1.05s ease-in-out; transform-box: fill-box; transform-origin: center; }
  button[data-sky=rain]:is(:hover, :focus-visible) .glints path { animation-name: raindrop; animation-duration: .62s; }
}
@keyframes sparkle {
  0%, 100% { opacity: 0; scale: .1; }
  44% { opacity: 1; scale: 1; }
}
@keyframes raindrop {
  0% { transform: translate(12px, -24px); opacity: 0; }
  50% { opacity: .88; }
  100% { transform: translate(-22px, 44px); opacity: 0; }
}
</style>
