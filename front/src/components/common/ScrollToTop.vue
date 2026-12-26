<template>
  <transition name="fade">
    <button v-if="show" class="scroll-to-top" type="button" aria-label="返回页面顶部" @click="handleClick">
      <n-icon size="20">
        <ChevronUpOutline />
      </n-icon>
    </button>
  </transition>
</template>

<script setup>
import { useScrollToTop } from '@/composables/useScroll'
import { NIcon } from 'naive-ui'
import { ChevronUpOutline } from '@vicons/ionicons5'

const { showButton, scrollToTop } = useScrollToTop({ threshold: 300 })

const show = showButton
const handleClick = scrollToTop
</script>

<style scoped lang="scss">
@use '@/assets/styles/variables' as *;

.scroll-to-top {
  cursor: pointer; display: grid; place-items: center; border: 1px solid var(--desk-border);
  position: fixed; bottom: max(18px, env(safe-area-inset-bottom)); right: 14px;
  color: var(--desk-text); background: var(--desk-glass); width: 42px; height: 42px;
  border-radius: 50%; z-index: 30; box-shadow: var(--desk-shadow-raised);
  &:hover { color: var(--desk-accent); }
}

.fade-enter-active,
.fade-leave-active {
  transition: all $transition-base;
}

.fade-enter-from,
.fade-leave-to {
  opacity: 0;
  transform: translateY(20px);
}
</style>
