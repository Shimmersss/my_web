<template>
  <svg viewBox="0 0 64 64" aria-hidden="true" focusable="false" class="figure" :class="color">
    <defs>
      <linearGradient :id="paint" x1="0" y1="0" x2="100%" y2="30%">
        <stop stop-color="var(--mid)" />
        <stop offset=".32" stop-color="var(--glaze)" />
        <stop offset=".68" stop-color="var(--mid)" />
        <stop offset="1" stop-color="var(--shade)" />
      </linearGradient>
    </defs>
    <ellipse cx="32" cy="57" :rx="type === 'p' ? 16 : 22" ry="3.8" fill="#0e2b3890" />
    <g :fill="'url(#' + paint + ')'" stroke="var(--outline)" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round">
      <template v-if="type === 'p'">
        <path d="M26 31Q28 41 18 50H46Q36 41 38 31Z" />
        <circle cx="32" cy="22" r="11.5" />
        <path d="M25 21Q25 17 30 15" class="shine" />
        <path d="M25 31H39A2.3 2.3 0 0 1 39 35.6H25A2.3 2.3 0 1 1 25 31Z" class="trim" />
      </template>
      <template v-else-if="type === 'r'">
        <path d="M20 23L17 47L14 50H50L47 47L44 23Z" />
        <path d="M13 10H21V17H27V10H37V17H43V10H51V21L44 27H20L13 21Z" />
        <path d="M20 24H44A2.5 2.5 0 1 1 44 29H20A2.5 2.5 0 1 1 20 24Z" class="trim" />
        <path d="M29 41V36A3 3 0 1 1 35 36V41Z" class="mark" />
        <path d="M23 33L22 42" class="shine" />
      </template>
      <template v-else-if="type === 'n'">
        <path d="M13 50Q14 41 25 35L28 28L22 30L17 35Q13 38 8 33L10 26L20 15L20 7L28 12L35 6L36 13Q51 21 49 40L52 50Z" />
        <path d="M35 13Q47 18 50 26L45 25Q52 32 51 39L46 37L50 47H38Q44 28 31 18Z" class="mane" />
        <path d="M28 28Q31 25 31 21M10 29L13 30M23 21L26 20" class="detail" />
        <path d="M23 42Q31 38 33 30" class="shine" />
        <path d="M13 46Q29 42 50 46L51 50H13Z" class="trim" />
      </template>
      <template v-else>
        <path d="M23 29C25 37 21 43 15 49H49C43 43 39 37 41 29Z" />
        <path d="M27 36L24 43" class="shine" />
        <template v-if="type === 'k'">
          <path d="M29 3H35V8H41V14H35V20H29V14H23V8H29Z" />
          <path d="M21 34C1 17 21 9 32 21C43 9 63 17 43 34Z" />
          <path d="M32 22V28M17 20Q20 18 24 21" class="detail" />
          <path d="M17 20Q20 18 24 21" class="shine" />
        </template>
        <template v-else-if="type === 'q'">
          <path d="M20 34L10 16L23 25L21 11L29 23L32 7L35 23L43 11L41 25L54 16L44 34Z" />
          <circle v-for="[x,y] of [[10,16],[21,10],[32,7],[43,10],[54,16]]" :key="x" :cx="x" :cy="y" r="3.3" class="trim" />
          <path d="M23 28Q32 25 41 28" class="detail" />
        </template>
        <template v-else>
          <circle cx="32" cy="8" r="4.1" class="trim" />
          <path d="M21 34C11 26 22 17 32 10L36 14L28 24L39 17C49 25 46 30 43 34Z" />
          <path d="M23 28Q23 25 25 23" class="shine" />
          <path d="M15 49Q24 43 32 46Q40 43 49 49Z" />
        </template>
        <path d="M21 31Q32 29 43 31Q47 33 43 36Q32 34 21 36Q17 33 21 31Z" class="trim" />
      </template>
      <g :transform="type === 'p' ? 'translate(6.4 0) scale(.8 1)' : null">
        <path d="M18 47H46Q51 47 51 51L54 55Q55 58 51 58H13Q9 58 10 55L13 51Q13 47 18 47Z" />
        <path d="M15 52H49" class="detail" />
        <path d="M19 50H29" class="shine" />
      </g>
    </g>
  </svg>
</template>

<script setup>
import { useId } from 'vue'
defineProps({ type: String, color: String })
const paint = 'porcelain-' + useId()
</script>

<style scoped>
.figure {
  display: block; width: 100%; height: auto; pointer-events: none;
  --outline: #243641; --glaze: #fffdf7; --mid: #fff1d3; --shade: #d5b78f; --gold: #f4bd59;
  --light: #fff; --line: #745638; --mane: #d49f69;
}
.figure.b {
  --outline: #0c1c2b; --glaze: #44596e; --mid: #253c51; --shade: #13273c; --gold: #dca84d;
  --light: #8ba8b9; --line: #99b2c1; --mane: #172639;
}
.shine, .detail { fill: none; stroke-width: 1.8; }
.shine { stroke: var(--light); }
.detail { stroke: var(--line); }
.trim { fill: var(--gold); stroke-width: 1.8; }
.mane { fill: var(--mane); }
.mark { fill: var(--line); stroke-width: 0; }
</style>
