<template>
  <StationLandscape home class="home-hero">
    <div class="hero-copy">
      <div class="date-line">
        <span aria-hidden="true"></span>{{ date }}
      </div>
      <h1>闪闪小站<svg aria-hidden="true" viewBox="0 0 48 48" fill="currentColor">
        <path d="M18 1Q20 17 32 19Q20 21 18 37Q16 21 4 19Q16 17 18 1Z"/><path d="M37 23Q38 32 46 34Q38 35 37 45Q36 35 29 34Q36 32 37 23Z"/>
      </svg></h1>
      <p>读论文，做创作，偶尔放空一下。</p>
      <button type="button" class="search-entry" aria-haspopup="dialog" @click="desk.searchOpen = true">
        <n-icon size="21" aria-hidden="true"><SearchOutline /></n-icon>
        <span>查找工具或功能</span>
        <kbd aria-hidden="true">{{ shortcut }} K</kbd>
      </button>
    </div>
  </StationLandscape>
</template>
<script setup>
import { onBeforeUnmount, ref } from 'vue'
import { NIcon } from 'naive-ui'
import { SearchOutline } from '@vicons/ionicons5'
import StationLandscape from '@/components/common/StationLandscape.vue'
import { useWorkbench } from '@/stores/workbench'

const desk = useWorkbench()
const shortcut = /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘' : 'Ctrl'
const format = new Intl.DateTimeFormat('zh-CN', { month: 'long', day: 'numeric', weekday: 'long' })
const today = () => format.format(new Date()).replace('星期', '  星期')
const date = ref(today())
const timer = window.setInterval(() => { date.value = today() }, 60000)
onBeforeUnmount(() => window.clearInterval(timer))
</script>
<style scoped>
.home-hero { display: grid; align-items: center; min-height: clamp(300px, 26.5vw, 375px); }
.hero-copy { padding: 36px 5.4%; }
.date-line { white-space: pre; display: flex; align-items: center; gap: 10px; font-weight: 600; color: var(--desk-accent); font-size: 14px; letter-spacing: .06em; }
.date-line span { height: 2px; background: currentColor; width: 26px; }
h1 { font-family: var(--station-serif); font-size: clamp(44px, 4.3vw, 62px); font-weight: 600; margin: 11px 0 12px; line-height: 1.3; letter-spacing: .015em; }
h1 svg { width: .63em; color: var(--desk-accent); margin-left: .14em; vertical-align: top; margin-top: .1em; }
p { font-size: clamp(15px, 1.25vw, 18px); letter-spacing: .045em; }
.search-entry {
  margin-top: clamp(22px, 2.35vw, 34px); width: min(370px, 39%); padding: 10px 14px 10px 18px;
  min-height: 54px; border: 1px solid #53350d1f; border-radius: 16px;
  display: flex; align-items: center; gap: 10px; color: var(--desk-muted); background: var(--desk-glass);
  font-size: 15px; text-align: left; box-shadow: 0 5px 16px #502b1112; cursor: pointer;
  transition: box-shadow .2s, border-color .2s;
}
.search-entry:hover { box-shadow: 0 6px 28px #502b1124; border-color: var(--desk-accent); }
kbd { margin-left: auto; border: 1px solid var(--desk-border); padding: 2px 8px; font: 500 13px/1.55 system-ui; border-radius: 7px; background: var(--desk-soft); }
@media (max-width: 900px) {
  .search-entry { width: min(300px, 48%); }
}
@media (max-width: 710px) {
  .home-hero {
    /* Reserve the whole day/night target below the search field, even in landscape. */
    min-height: 0; padding-bottom: max(calc(var(--land-height) * .81 + 29px), calc(var(--land-height) * .905 + 4px));
  }
  .hero-copy { padding: 24px 6% 0; }
  .date-line { font-size: 12px; }
  h1 { font-size: 36px; margin: 8px 0 6px; }
  p { font-size: 14px; letter-spacing: .01em; }
  .search-entry { width: 100%; margin-top: 17px; min-height: 46px; font-size: 14px; padding: 9px 13px; }
}
@media (max-width: 710px) and (max-height: 740px) {
  .hero-copy { padding-top: 14px; }
  h1 { font-size: 31px; margin: 4px 0; }
  .search-entry { margin-top: 11px; }
}
@media (prefers-reduced-motion: no-preference) {
  .home-hero h1 svg path {
    transform-box: fill-box; transform-origin: center; animation: first-light .86s var(--desk-ease) both;
  }
  .home-hero h1 svg path:last-child { animation-delay: .16s; }
}
@keyframes first-light {
  from { transform: scale(.25) rotate(-40deg); opacity: 0; }
  46% { transform: scale(1.14) rotate(8deg); opacity: 1; }
}
@media (pointer: coarse) { kbd { display: none; } }
</style>
