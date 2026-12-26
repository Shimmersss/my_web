<template>
  <footer class="app-footer station-width">
    <router-link class="station-home" to="/"><StationMark />闪闪小站</router-link>
    <nav aria-label="页脚导航">
      <router-link v-for="item in footerTools" :key="item.key" :to="item.path">{{ item.title }}</router-link>
      <CustomerService />
      <ScrollToTop v-if="route.name !== 'Admin'" />
    </nav>
    <small>© {{ year }} Shimmer Desk</small>
  </footer>
</template>

<script setup>
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import ScrollToTop from './ScrollToTop.vue'
import { useWorkbench } from '@/stores/workbench'
import StationMark from './StationMark.vue'
import CustomerService from '../business/CustomerService.vue'

const route = useRoute()
const desk = useWorkbench()
const year = new Date().getFullYear()
const footerTools = computed(() => ['Tasks', 'News', 'Guestbook', 'DownloadApp']
  .map(key => desk.byKey.get(key)).filter(Boolean))
</script>

<style scoped>
.app-footer, .station-home, nav { display: flex; align-items: center; flex-wrap: wrap; gap: 24px; }
.app-footer { border-top: 1px solid var(--desk-border); padding: 26px 0 34px; color: var(--desk-muted); font-size: 14px; }
.app-footer a { text-decoration: none; color: inherit; }
.app-footer a:hover { color: var(--desk-accent); }
.app-footer .station-home { gap: 6px; font-weight: 600; font-size: 17px; color: var(--desk-text); }
.station-mark { width: 25px; height: 25px; }
small { margin-left: auto; letter-spacing: .02em; }
@media (max-width: 800px) {
  .app-footer { gap: 12px; }
  nav { order: 3; flex-basis: 100%; gap: 4px 20px; }
  nav a { padding-block: 9px; }
}
</style>
