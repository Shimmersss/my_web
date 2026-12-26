<template>
  <button class="scroll-to-top" :class="{ active: showButton }" type="button" aria-label="返回页面顶部" @click="go">
    <n-icon size="19"><ChevronUpOutline /></n-icon><span>回到顶部</span>
  </button>
</template>

<script setup>
import { useScrollToTop } from '@/composables/useScroll'
import { NIcon } from 'naive-ui'
import { ChevronUpOutline } from '@vicons/ionicons5'

const { showButton, scrollToTop } = useScrollToTop({ threshold: 300 })

function go() {
  document.querySelector('#main-content')?.focus({ preventScroll: true })
  scrollToTop()
}
</script>

<style scoped>
.scroll-to-top {
  cursor: pointer; display: inline-flex; align-items: center; justify-content: center; gap: 4px;
  min-height: 40px; border: 0; color: inherit; background: transparent; font: inherit;
}
.scroll-to-top:hover { color: var(--desk-accent); }
/* Float only when there is room in the margin outside the workbench. */
@media (min-width: 1420px) {
  .scroll-to-top {
    position: fixed; bottom: max(18px, env(safe-area-inset-bottom)); right: 14px;
    color: var(--desk-text); background: var(--desk-glass); width: 42px; height: 42px;
    border: 1px solid var(--desk-border); border-radius: 50%; z-index: 30; box-shadow: var(--desk-shadow-raised);
    opacity: 0; visibility: hidden;
  }
  .scroll-to-top.active { visibility: visible; opacity: 1; }
  .scroll-to-top span { display: none; }
}
@media (prefers-reduced-motion: no-preference) and (min-width: 1420px) {
  .scroll-to-top { transform: translateY(8px); transition: transform .24s var(--desk-ease), opacity .24s, visibility .24s; }
  .scroll-to-top.active { transform: none; }
}
</style>
