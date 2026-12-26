<template>
  <section class="inspiration" aria-label="灵感样册">
    <header>
      <h2>灵感样册</h2>
      <div class="page-controls">
        <button aria-label="上一个灵感" @click="move(-1)"><n-icon size="20"><ChevronBackOutline /></n-icon></button>
        <span aria-live="polite">{{ index + 1 }} / {{ examples.length }}</span>
        <button aria-label="下一个灵感" @click="move(1)"><n-icon size="20"><ChevronForwardOutline /></n-icon></button>
      </div>
    </header>
    <div class="desk" :class="item.style" @touchstart.passive="start" @touchend.passive="swipe">
      <Transition name="picture">
        <img :key="item.title" :src="item.src" :alt="item.title + ' · ' + item.kind + '示例'" />
      </Transition>
    </div>
    <footer>
      <div aria-live="polite">
        <h3>{{ item.title }}</h3>
        <p>{{ item.kind }} · {{ item.shape }}</p>
      </div>
      <button type="button" class="station-action" @click="emit('use', item)">
        <n-icon size="18"><AddOutline /></n-icon>{{ append ? '追加风格' : '使用示例' }}
      </button>
    </footer>
    <p class="idea">{{ append ? item.finish : item.prompt + item.finish }}</p>
    <small>{{ append ? '保留原描述和画幅，追加示例风格。' : '填入示例描述和画幅。' }}点击「开始生成」才会提交任务。</small>
  </section>
</template>
<script setup>
import { computed, ref } from 'vue'
import { NIcon } from 'naive-ui'
import { ChevronBackOutline, ChevronForwardOutline, AddOutline } from '@vicons/ionicons5'
import paper from '@/assets/images/inspiration/paper.webp'
import marine from '@/assets/images/inspiration/marine.webp'
import sunset from '@/assets/images/station/sunset.webp'

defineProps({ append: Boolean })
const emit = defineEmits(['use'])
const examples = [
  {
    title: '书页间的小站', src: paper, kind: '微缩纸雕', shape: '方形', style: 'paper', size: '1024x1024',
    prompt: '摊开的旧书里升起一座海边车站，朱红列车驶过拱桥，橘猫坐在纸花丛中。',
    finish: '用层叠纸雕做微缩场景，侧光照亮纸张纤维，衬以柔和的鼠尾草绿。'
  },
  {
    title: '浅海来信', src: marine, kind: '自然图鉴', shape: '竖版', style: 'marine', size: '1024x1536',
    prompt: '橙色海马游在珊瑚与海藻之间，水面掠过两尾银鱼，海底散落贝壳。',
    finish: '用手工着色铜版画的线条表现细节，普鲁士蓝与赭石色相映，带有细微的纸纹。'
  },
  {
    title: '暮色入海', src: sunset, kind: '电影感插画', shape: '横版', style: 'sunset', size: '1536x1024',
    prompt: '落日停在远山之上，金色倒影延伸到岸边，一叶白帆穿过静谧的海湾。',
    finish: '手绘水彩背景，宽阔的留白和细腻的冷暖渐变，营造夏日黄昏的电影感。'
  }
]
const index = ref(0)
const item = computed(() => examples[index.value])
function move(by) { index.value = (index.value + by + examples.length) % examples.length }
let touch
function start(event) { touch = event.touches.length === 1 ? event.touches[0] : null }
function swipe(event) {
  if (!touch || event.touches.length) return
  const x = event.changedTouches[0].clientX - touch.clientX
  const y = event.changedTouches[0].clientY - touch.clientY
  if (Math.abs(x) > 48 && Math.abs(x) > Math.abs(y) * 1.5) move(x > 0 ? -1 : 1)
  touch = null
}
</script>
<style scoped>
.inspiration { width: 100%; min-width: 0; padding: 22px 26px 26px; color: var(--desk-text); }
header, footer, .page-controls { display: flex; gap: 8px; justify-content: space-between; align-items: center; }
header { margin-bottom: 12px; }
h2 { font-size: 18px; font-weight: 600; }
.page-controls button { width: 40px; height: 40px; border: 1px solid var(--desk-border); color: var(--desk-text); border-radius: 50%; background: none; cursor: pointer; display: grid; place-items: center; }
.page-controls button:hover { background: var(--desk-soft); }
.page-controls span, p, small { color: var(--desk-muted); }
.page-controls span { font-size: 13px; font-variant-numeric: tabular-nums; padding-inline: 5px; }
.desk {
  position: relative; isolation: isolate; display: grid; place-items: center; height: clamp(305px, 30vw, 408px);
  background: var(--desk-soft); border-radius: 13px; overflow: clip; touch-action: pan-y pinch-zoom;
}
.desk::before {
  content: ''; position: absolute; inset: 0; z-index: -1; opacity: .7;
  background: radial-gradient(ellipse 100% 100% at top left, #ffffff25, transparent), repeating-linear-gradient(46deg, #ffffff12 0 1px, transparent 1px 6px);
}
.paper { background-color: color-mix(in srgb, #9aa269 35%, var(--desk-soft)); }
.marine { background-color: color-mix(in srgb, #278095 36%, var(--desk-soft)); }
.sunset { background-color: color-mix(in srgb, #ca845d 36%, var(--desk-soft)); }
.desk img {
  position: absolute; max-height: 88%; max-width: 88%; object-fit: contain; border: 9px solid #fffaf1;
  border-radius: 2px; box-shadow: 0 16px 28px #0e1b292d, 0 1px 3px #0f131839; transform: rotate(-2.5deg);
}
.marine img { transform: rotate(2deg); }
.sunset img { transform: rotate(-1deg); }
footer { margin-top: 19px; flex-wrap: wrap; }
h3 { font-size: 20px; font-weight: 620; margin-bottom: 3px; }
p { font-size: 14px; }
.idea { line-height: 1.8; margin: 12px 0 8px; color: var(--desk-text); }
small { display: block; font-size: 12px; }
@media (prefers-reduced-motion: no-preference) {
  .desk { transition: background-color .4s; }
  .picture-enter-active, .picture-leave-active { transition: transform .48s var(--desk-ease), opacity .32s; }
  .desk .picture-enter-from { opacity: 0; transform: translateX(26%) rotate(6deg); }
  .desk .picture-leave-to { opacity: 0; transform: translateX(-26%) rotate(-7deg); }
}
@media (max-width: 620px) {
  .inspiration { padding: 12px 14px 20px; }
  .desk { height: clamp(240px, 80vw, 330px); }
  h3 { font-size: 17px; }
  .station-action { padding-inline: 9px; font-size: 14px; gap: 3px; }
  .idea { font-size: 13px; }
  .desk img { border-width: 6px; }
}
</style>
