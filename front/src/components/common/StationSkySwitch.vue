<template>
  <div class="sky-dial" :class="{ night, still, fallback }">
    <button type="button" :aria-label="night ? '点月亮，切换到白天' : '点太阳，切换到夜晚'"
      @click="theme.toggleTheme($event)">
      <svg class="orbit" aria-hidden="true" viewBox="0 0 100 100">
        <g fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round">
          <circle cx="50" cy="50" r="39" stroke-dasharray="1 6 48 67.52" transform="rotate(14 50 50)" />
          <circle cx="50" cy="50" r="36" stroke-dasharray="2 6 27 78.1" transform="rotate(-42 50 50)" />
        </g>
        <g fill="currentColor">
          <path d="M78 12Q79 21 86 22Q79 23 78 32Q77 23 70 22Q77 21 78 12Z"/>
          <circle cx="21.6" cy="76.7" r="3.1"/>
        </g>
      </svg>
      <span aria-hidden="true">{{ night ? '切到白天' : '切到夜晚' }}</span>
    </button>
  </div>
</template>

<script setup>
import { useThemeStore } from '@/stores/theme'
defineProps({ night: Boolean, still: Boolean, fallback: Boolean })
const theme = useThemeStore()
</script>

<style scoped>
.sky-dial {
  position: absolute; inset: 0; pointer-events: none; container-type: size;
  color: #ac4b17; --halo: #ffdf68;
}
.night { color: #fff2ba; --halo: #ffefbb; }
button {
  /* Both skies put the light at (1275,139) on the 2172 by 724 master. */
  --height: max(33.3333cqw, 100cqh);
  --orbit: calc(var(--height) * .19);
  position: absolute; pointer-events: auto; display: grid; place-items: center;
  top: calc(52% - var(--height) * .328); right: calc(var(--height) * 1.239);
  transform: translate(50%, -50%); width: max(44px, var(--orbit)); aspect-ratio: 1;
  background: none; color: inherit; cursor: pointer; border-radius: 50%; border: 0; padding: 0;
  -webkit-tap-highlight-color: transparent;
}
button::before {
  content: ''; position: absolute; border-radius: 50%; width: calc(var(--orbit) * .65);
  aspect-ratio: 1; box-shadow: 0 0 23px var(--halo); opacity: 0;
}
.fallback button::before { background: var(--halo); opacity: 1; }
.orbit { position: absolute; width: var(--orbit); height: var(--orbit); opacity: .6; }
span {
  pointer-events: none; position: absolute; top: 100%; white-space: nowrap; opacity: 0; border-radius: 20px;
  padding: 5px 12px; background: #132535e8; color: white; font-size: 13px; letter-spacing: .04em;
}
button:focus-visible { outline: 2px solid currentColor; outline-offset: -1px; }
button:focus-visible :is(span, .orbit), button:focus-visible::before { opacity: 1; }
@media (hover: hover) and (pointer: fine) {
  button:hover :is(span, .orbit), button:hover::before { opacity: 1; }
}
@media (max-width: 710px) {
  button { top: calc(50% - var(--height) * .308); }
}
@media (prefers-reduced-motion: no-preference) {
  .sky-dial:not(.still) .orbit { animation: revolve 38s linear infinite; }
  .orbit, button::before, span { transition: opacity .32s; }
}
@keyframes revolve { to { transform: rotate(1turn); } }
</style>
