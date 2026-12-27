<template>
  <svg class="art" viewBox="0 0 80 76" aria-hidden="true" fill="none" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">
    <ellipse cx="40" cy="66" rx="29" ry="4" fill="#815427" opacity=".1"/>
    <g v-if="name === 'Translate'" stroke="#285567">
      <g transform="rotate(-9 30 35)">
        <g class="page">
          <rect x="10" y="12" width="37" height="44" rx="5" fill="#89bac9"/>
          <rect x="10" y="9" width="37" height="43" rx="5" fill="#ebf7f9"/>
          <path d="M20 34 27 17l7 17M22.5 28h9" stroke-width="3"/>
          <path d="M18 40h15m-15 5h9" opacity=".5"/>
        </g>
      </g>
      <g transform="rotate(7 53 46)">
        <g class="slide">
          <rect x="33" y="26" width="36" height="38" rx="6" fill="#216c8b"/>
          <rect x="33" y="23" width="36" height="38" rx="6" fill="#468ca7"/>
          <path d="M39 36h24M50 30l2 5m6 2q-3 12-17 16m4-14q5 11 16 14" stroke="#fff9e8" stroke-width="2.6"/>
        </g>
      </g>
      <path d="M54 12h12m-4-4 4 4-4 4M25 63H13l4-4m-4 4 4 4"/>
    </g>
    <g v-else-if="name === 'Publications'" stroke="#365449">
      <path d="m12 48 36-8 19 10-1 9-38 9-16-10q-5-5 0-10Z" fill="#599884"/>
      <path d="m28 58 38-8-1 6-37 9Z" fill="#fff8da"/>
      <path d="m13 42 1-8 38-8 18 10q4 5-1 10L30 55 14 45Z" fill="#dd9a56"/>
      <path d="m14 36 16 9v7l-16-9Z" fill="#ffefc8"/>
      <g class="book">
        <path d="m11 24 37-13 18 10v10L28 43 10 33q-4-6 1-9Z" fill="#76b4a1"/>
        <path d="m11 24 18 9 37-12-17-10Z" fill="#a3d0bd"/>
        <path d="m29 33 36-11q-3 3 0 7L29 40Z" fill="#fff7d7"/>
        <path d="m43 32 7-2v13l-3-2-4 4Z" fill="#d96a47"/>
        <path d="m21 23 25-9m-9 10 12-4"/>
      </g>
    </g>
    <g v-else-if="name === 'Contact'" stroke="#783d2d">
      <path d="M40 47 21 67m19-20 19 20M40 48v16" stroke-width="4"/>
      <rect x="10" y="14" width="60" height="38" rx="3" fill="#fff2ce"/>
      <rect x="7" y="10" width="66" height="7" rx="3" fill="#e7794c"/>
      <circle cx="27" cy="34" r="11" fill="#ec8761"/>
      <path d="M27 23v11h11q0-10-11-11Z" fill="#ffcf76"/>
      <path class="plot" pathLength="1" d="m43 41 7-8 6 3 8-11m-7 1 7-1 1 6" stroke="#c9583f" stroke-width="2.9"/>
      <path d="M44 45h20" opacity=".5"/>
      <rect x="8" y="50" width="64" height="5" rx="2" fill="#e8794a"/>
    </g>
    <g v-else-if="name === 'ImageGenerate'" stroke="#4b435b">
      <g transform="rotate(-9 35 38)">
        <rect x="9" y="12" width="49" height="48" rx="5" fill="#b29acb"/>
        <path d="M15 21h38v29H15Z" fill="#ffe7b5"/>
      </g>
      <g transform="rotate(6 45 45)">
        <rect x="19" y="23" width="50" height="40" rx="4" fill="#fff2d3"/>
        <rect x="24" y="28" width="40" height="29" rx="2" fill="#b8d9eb"/>
        <circle cx="53" cy="36" r="4.5" fill="#ffb653" stroke="none"/>
        <path d="m24 49 12-12 20 20H24Z" fill="#739a92"/>
        <path d="m39 57 18-14 7 6v8Z" fill="#48766d"/>
      </g>
      <path class="flare" d="M58 2q2 11 11 12-9 2-11 13-1-11-11-13 10-1 11-12Z" fill="#ffd26f"/>
      <path d="M72 18v9m-4-5h8"/>
    </g>
    <g v-else-if="name === 'Excerpt'" stroke="#7e5a29">
      <g transform="rotate(-6 35 35)">
        <rect x="11" y="15" width="43" height="50" rx="4" fill="#dca94d"/>
        <rect x="11" y="11" width="43" height="50" rx="4" fill="#fff3cf"/>
        <path d="M21 7v10m10-10v10M41 7v10" stroke-width="3"/>
        <path d="M19 27h24m-24 8h18m-18 8h24m-24 8h14"/>
      </g>
      <g transform="rotate(39 55 38)">
        <g class="pencil">
          <path d="M49 12h12v42l-6 12-6-12Z" fill="#ffc05d"/>
          <path d="m49 54 6 12 6-12Z" fill="#ffedce"/>
          <path d="M49 20h12v-7q0-4-4-4h-4q-4 0-4 4Z" fill="#ee927c"/>
          <path d="M49 23h12M56 25v26M54 62l1 3 2-3"/>
        </g>
      </g>
    </g>
    <g v-else-if="name === 'Focus'" stroke="#543d35">
      <path d="m12 65 14-13h20l17 13m-48-4h42m-34-5h27" stroke-width="3"/>
      <g class="car">
        <path d="M33 13 24 7h25l-8 6" fill="#aa8474"/>
        <path d="M43 16 62 20q5 2 5 9v21l-21 7Z" fill="#b44931"/>
        <path d="M45 22 67 26v14l-21 2Z" fill="#ffe4af"/>
        <path d="M52 27h4v10h-4zm8 1h4v9h-4z" fill="#78a6ad" stroke-width="1"/>
        <rect x="12" y="14" width="37" height="44" rx="9" fill="#db5531"/>
        <path d="M12 22h37v19H12Z" fill="#ffebc9"/>
        <path d="M16 25h12v12H16zm16 0h13v12H32Z" fill="#78a6ad"/>
        <circle cx="20" cy="48" r="3" fill="#ffda79"/><circle cx="41" cy="48" r="3" fill="#ffda79"/>
        <path d="M26 19h8" stroke="#fff3df"/>
        <rect x="24" y="54" width="13" height="6" rx="2" fill="#645b56"/>
      </g>
    </g>
    <g v-else-if="name === 'Media'" stroke="#423641">
      <path d="M31 49 22 66m21-17 10 17M37 51v13" stroke-width="3.6" />
      <rect x="12" y="27" width="46" height="29" rx="6" fill="#724f69"/>
      <rect x="12" y="25" width="46" height="27" rx="6" fill="#c97961"/>
      <rect x="54" y="33" width="8" height="11" rx="2" fill="#ffdc9e"/>
      <path d="m61 33 10-5v21l-10-5z" fill="#5c7983"/>
      <path d="M19 41h18m-18 5h12" />
      <circle cx="48" cy="43" r="3" fill="#ffdf99"/>
      <g v-for="cx in [23,47]" :key="cx">
        <circle :cx="cx" cy="20" r="12" fill="#eeb984"/>
        <g class="reel">
          <circle v-for="n in 4" :key="n" :cx="cx" cy="14" r="2.55" fill="#6c5251" stroke="none" :transform="'rotate(' + (n*90) + ' ' + cx + ' 20)'"/>
          <circle :cx="cx" cy="20" r="1.5" fill="#fce8b5"/>
        </g>
      </g>
      <path d="M71 38h6m-3-8 3-2m-3 18 3 2" stroke="#e6ac5c"/>
    </g>
    <g v-else-if="name === 'MoonlitDraw'" stroke="#683d31">
      <path d="M9 45 29 34l40 9v10L49 66 9 57Z" fill="#cc7c53"/>
      <path d="M9 45 29 34l40 9-20 13Z" fill="#ffdaa0"/>
      <path d="M9 49 49 59l20-13m-60 7 40 10 20-13" stroke="#fff1c7" stroke-width="1.4"/>
      <path d="M49 56v10"/>
      <g transform="rotate(-13 38 29)">
        <g class="book">
          <rect x="22" y="10" width="32" height="43" rx="4" fill="#efab57"/>
          <rect x="22" y="7" width="32" height="43" rx="4" fill="#ffc777"/>
          <rect x="25.5" y="10.5" width="25" height="36" rx="2.5" fill="#b65942" stroke="#fff2c2" stroke-width="1.4"/>
          <circle cx="38" cy="28.5" r="9" stroke="#ffe1a0" stroke-width="1.1"/>
          <path d="M38 13Q40 26 49 28.5Q40 31 38 44Q36 31 27 28.5Q36 26 38 13Z" fill="#ffe3a5" stroke="none"/>
          <circle cx="38" cy="28.5" r="2.1" fill="#dc7651" stroke="none"/>
        </g>
      </g>
      <path class="flare" d="M62 5Q63 13 71 15Q63 17 62 25Q61 17 53 15Q61 13 62 5Z" fill="#ffe08c"/>
      <path d="M70 25v7m-3-3.5h6M12 20v9m-4-4.5h8"/>
    </g>
    <g v-else-if="name === 'Matchmaking'" stroke="#453e60">
      <g transform="rotate(12 40 38)">
        <rect x="20" y="9" width="40" height="56" rx="5" fill="#ac91be"/>
        <rect x="22" y="6" width="40" height="56" rx="5" fill="#534a7e"/>
        <rect x="26" y="10" width="32" height="48" rx="3" stroke="#e9b982" stroke-width="1.4"/>
        <path d="M42 21a12 12 0 1 0 12 17A14 14 0 0 1 42 21Z" fill="#ffd490" stroke="none"/>
        <path d="m50 20 1 4 4 2-4 1-1 4-2-4-3-1 3-2Z" fill="#fff2ca" stroke="none"/>
        <path d="M33 16h2m13 36h3" stroke="#f8d895"/>
      </g>
      <path class="flare" d="M12 5Q13 14 20 15Q13 16 12 25Q11 16 4 15Q11 13 12 5ZM67 45Q68 52 74 53Q68 54 67 61Q66 54 60 53Q66 52 67 45Z" fill="#f8be70"/>
    </g>
    <g v-else stroke="#33405e">
      <rect x="9" y="19" width="32" height="45" rx="4" transform="rotate(-19 25 42)" fill="#d99a6f"/>
      <rect x="23" y="10" width="33" height="52" rx="4" fill="#b8d4d4"/>
      <path d="M28 16h22v38H28Z" stroke="#44777b"/>
      <g transform="rotate(16 53 42)">
        <g class="fan">
          <rect x="34" y="14" width="35" height="51" rx="4" fill="#355f81"/>
          <rect x="38" y="18" width="27" height="43" rx="2" stroke="#ffe0a5" stroke-width="1.3"/>
          <path d="m52 24 3 10 6-2-3 7 5 5-8 1-3 9-3-9-8-1 6-6-4-6 6 2Z" fill="#efbf76" stroke="none"/>
          <circle cx="52" cy="39" r="3.3" fill="#fff3cb"/>
        </g>
      </g>
    </g>
  </svg>
</template>
<script setup>
defineProps({ name: String })
</script>
<style lang="scss" scoped>
.art { display: block; width: 64px; }
@media (prefers-reduced-motion: no-preference) {
  .art :is(.page, .slide, .book, .plot, .flare, .pencil, .car, .fan, .reel) {
    transform-box: fill-box; transform-origin: center; animation-duration: .65s;
    animation-timing-function: var(--desk-ease);
  }
  .tool-link:is(:hover, :focus-visible, :active) {
    .page { animation-name: leaf; }
    .slide { animation-name: slide; }
    .book { animation-name: lift; }
    .plot { animation-name: plot; stroke-dasharray: 1; }
    .flare { animation-name: flare; }
    .pencil { animation-name: write; }
    .car { animation-name: roll; }
    .reel { animation-name: spin-reel; }
    .fan { animation-name: fan; transform-origin: bottom; }
  }
}
@keyframes spin-reel { to { transform: rotate(180deg); } }
@keyframes leaf { 40% { transform: translate(-4px, -4px) rotate(-8deg); } }
@keyframes slide { 40% { transform: translate(5px, -1px) rotate(6deg); } }
@keyframes lift { 40% { transform: translateY(-7px) rotate(4deg); } }
@keyframes plot { from { stroke-dashoffset: 1; } to { stroke-dashoffset: 0; } }
@keyframes flare { 50% { transform: scale(1.25) rotate(90deg); } to { transform: rotate(180deg); } }
@keyframes write { 25%, 70% { transform: translate(-5px, -4px); } 50% { transform: translate(2px, 1px); } }
@keyframes roll { 30%, 75% { transform: translateY(-3px) rotate(2deg); } 55% { transform: rotate(-2deg); } }
@keyframes fan { 40% { transform: rotate(12deg); } }
</style>
