<template>
  <div class="moon-navigation">
    <nav aria-label="月下漫游">
      <span class="insignia" aria-hidden="true">
        <svg viewBox="0 0 40 40"><path d="M29 8a15 15 0 1 0 4 23A16 16 0 0 1 29 8Z"/><path d="m27 12 1.5 6 5.5 1.5-5.5 1.5-1.5 6-1.5-6-5.5-1.5 5.5-1.5Z"/></svg>
        月下
      </span>
      <span class="nav-scenes">
        <RouterLink v-for="item in visible" :key="item.key" :to="item.path">{{ item.title.slice(2) }}</RouterLink>
      </span>
      <span class="switches">
        <MoonSound />
        <button type="button" :aria-pressed="!reducedMotion" aria-label="月下动态效果" :title="label" :disabled="followsSystem" @click="toggleMotion">
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <circle cx="12" cy="12" r="9" />
            <path v-if="reducedMotion" d="m10 8 5 4-5 4Z" fill="currentColor"/><path v-else d="M10 9v6m4-6v6" stroke-width="2"/>
          </svg>
          <span>{{ label }}</span>
        </button>
      </span>
    </nav>
  </div>
</template>
<script setup>
import { computed } from 'vue'
import { useWorkbench } from '@/stores/workbench'
import { useMoonMotion } from '@/composables/useMoonMotion'
import MoonSound from './MoonSound.vue'
import { useMoonSound } from '@/composables/useMoonSound'
useMoonSound({ host:true })
const desk = useWorkbench()
const visible = computed(() => ['MoonlitDraw', 'MoonlitCollection', 'Matchmaking'].map(key => desk.byKey.get(key)).filter(Boolean))
const { reducedMotion, followsSystem, toggleMotion } = useMoonMotion()
const label = computed(() => followsSystem.value ? '系统已减弱动态' : reducedMotion.value ? '开启动效' : '暂停动效')
</script>
<style scoped>
.moon-navigation { position:relative; z-index:2; background:#071420; color:#cadae1; border-bottom:1px solid #b6cbe219; }
nav, .insignia, .nav-scenes, a, button { display:flex; align-items:center; }
nav { max-width:1300px; height:55px; margin:auto; padding-inline:clamp(16px,4vw,58px); justify-content:space-between; gap:10px }
.insignia { flex:1; gap:9px; color:#f7d89c; font:500 16px 'Songti SC','Noto Serif SC',serif; letter-spacing:.26em }
.insignia svg { width:30px; height:30px }
svg { fill:none; stroke:currentColor; stroke-width:1.3; stroke-linejoin:round; stroke-linecap:round }
.nav-scenes { height:100%; gap:clamp(18px,4vw,54px) }
a, button { font:inherit; font-size:14px; color:inherit; text-decoration:none; cursor:pointer }
a { align-self:stretch; position:relative; padding-inline:6px; letter-spacing:.12em }
a:hover, a.router-link-active, button:hover { color:#ffe1ac }
a.router-link-active::before { content:''; position:absolute; bottom:-1px; left:0; right:0; height:1px; background:linear-gradient(90deg, transparent,#ffd790,transparent) }
a.router-link-active::after { content:''; position:absolute; bottom:-3px; left:calc(50% - 3px); width:6px; height:6px; transform:rotate(45deg); background:#ffdfa6; box-shadow:0 0 12px #ffcd7f }
.switches { flex:1; display:flex; justify-content:flex-end; gap:18px }
button { justify-content:flex-end; padding:0; min-height:40px; gap:7px; border:0; font-size:12px; background:transparent; color:#b2c5ce; cursor:pointer }
button:disabled { cursor:default; color:#b2c5ce }
button svg { width:20px; height:20px }
a:focus-visible, button:focus-visible { outline:2px solid #f4d39a; outline-offset:-3px }
@media(max-width:795px) {
  .switches { gap:4px }
  button { min-width:40px; justify-content:center }
  button span, .switches :deep(.sound-toggle span) { display:none }
}
@media(max-width:640px) {
  nav { height:47px; padding-inline:12px }
  .insignia { display:none }
  .nav-scenes { gap:clamp(9px,4.5vw,26px) }
  a { padding-inline:3px; font-size:13px }
  button { flex:none; min-width:38px; justify-content:center }
  button span { display:none }
}
</style>
