<template>
  <svg class="astrolabe" :class="{ active }" viewBox="-256 -256 512 512" aria-hidden="true" focusable="false" fill="none">
    <defs>
      <linearGradient :id="uid + '-brass'" x1="0" y1="0" x2="1" y2="1">
        <stop stop-color="#d49e51" />
        <stop offset=".24" stop-color="#fff4c8" />
        <stop offset=".5" stop-color="#b68047" />
        <stop offset=".7" stop-color="#ffecb5" />
        <stop offset="1" stop-color="#cc975c" />
      </linearGradient>
      <radialGradient :id="uid + '-light'">
        <stop stop-color="#fffcea" />
        <stop offset=".08" stop-color="#ffe3a2" />
        <stop offset=".35" stop-color="#ffbe6a" stop-opacity=".35" />
        <stop offset="1" stop-color="#ffbe6a" stop-opacity="0" />
      </radialGradient>
      <path :id="uid + '-star'" d="M0-14 C1-4 2-2 9 0 C2 2 1 4 0 14 C-1 4-2 2-9 0 C-2-2-1-4 0-14" />
    </defs>
    <g :stroke="brass" stroke-width=".85" vector-effect="non-scaling-stroke">
      <circle r="238" opacity=".43" />
      <circle r="232" stroke-width="1.2" opacity=".75" />
      <circle r="207" opacity=".5" />
      <circle r="200" stroke-dasharray=".7 3" opacity=".88" />
      <circle r="160" stroke-opacity=".62" />
      <circle r="156" stroke-opacity=".35" />
      <g class="spin">
        <path :d="tickPath" opacity=".7" stroke-width="1" />
        <path d="M0 -207 179.3 103.5 -179.3 103.5 Z M0 207 179.3 -103.5 -179.3 -103.5 Z" stroke-opacity=".34" />
        <g v-for="n in 12" :key="n" :transform="'rotate(' + n * 30 + ')'">
          <path d="M-4 -232 L0 -239 4 -232 0 -225 Z" fill="#caa66c" stroke="none" />
          <circle cy="-200" r="1.6" fill="#fbdda4" stroke="none" />
        </g>
      </g>
      <g class="spin reverse">
        <ellipse v-for="n in 3" :key="n" :transform="'rotate(' + n*60 + ')'" rx="188" ry="116" stroke-opacity=".5" />
        <g v-for="n in 6" :key="n" :transform="'rotate(' + (n*60+30) + ')'">
          <path d="M-10-193Q0-198 10-193 M0-197V-158" stroke-opacity=".56" />
          <use :href="'#'+uid+'-star'" transform="translate(0 -177) scale(.62)" stroke="none" fill="#f8dda1" />
        </g>
      </g>
    </g>
    <g class="spin beacon">
      <g v-for="n in 3" :key="n" :transform="'rotate('+(n*120-44)+') translate(0 -232)'">
        <circle r="24" :fill="'url(#'+uid+'-light)'" />
        <use :href="'#'+uid+'-star'" fill="#ffefc9" />
      </g>
    </g>
    <g v-for="n in 4" :key="n" :transform="'rotate('+n*90+')'" stroke="#f2d599" stroke-width=".8">
      <path d="M-29-236Q-12-237 0-252Q12-237 29-236 M-8-238 L0-246 8-238 0-230Z" />
      <circle cy="-238" r="2.2" fill="#fff5d6" />
    </g>
  </svg>
</template>

<script setup>
import { useId } from "vue";

defineProps({ active: Boolean });
const uid = 'oracle-dial-' + useId();
const brass = 'url(#' + uid + '-brass)';
// One path for the 180 engraved graduations keeps the scene cheap to animate.
const tickPath = Array.from({ length: 180 }, (_, i) => {
  const a = i * Math.PI / 90;
  const point = r => (Math.sin(a) * r).toFixed(2) + ' ' + (Math.cos(a) * r).toFixed(2);
  return 'M' + point(228) + 'L' + point(i % 5 ? 223 : i % 15 ? 217 : 211);
}).join(' ');
</script>

<style scoped>
.astrolabe { display: block; width: 100%; height: auto; overflow: visible; pointer-events: none; }
.spin { transform-origin: 0 0; animation: orbit 160s linear infinite; }
.spin.reverse { animation-duration: 104s; animation-direction: reverse; }
.spin.beacon { animation-duration: 48s; }
.active .spin { animation-duration: 20s; }
.active .spin.reverse { animation-duration: 13s; }
.active .spin.beacon { animation-duration: 6s; }
@keyframes orbit { to { transform: rotate(360deg); } }
@media (prefers-reduced-motion: reduce) { .spin { animation: none; } }
</style>
