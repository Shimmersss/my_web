<template>
  <g stroke-linecap="round" stroke-linejoin="round" stroke-width="3">
    <defs>
      <linearGradient id="post-wood" x2="0" y2="1">
        <stop stop-color="#bc7546"/><stop offset="1" stop-color="#91512c"/>
      </linearGradient>
      <linearGradient id="post-box" x2=".5" y2="1">
        <stop stop-color="#ff7243"/><stop offset="1" stop-color="#cf3929"/>
      </linearGradient>
      <pattern id="post-stone" patternUnits="userSpaceOnUse" width="98" height="67">
        <rect width="98" height="67" fill="#456171"/>
        <path d="M0 1h69l5 7-3 22H0M76 2h22v27H74M0 34h33l2 30H0M39 34h59v31H40" fill="#81909a"/>
        <path d="M3 6h55M43 39h46M12 39h14" stroke="#b4beba"/>
      </pattern>
      <pattern id="post-pad" width="44" height="28" patternUnits="userSpaceOnUse" patternTransform="rotate(26)">
        <rect width="44" height="28" fill="#fff3cd"/>
        <rect width="23" height="28" fill="#ee712c"/>
      </pattern>
      <g id="post-pier" stroke="#5c3c32">
        <path d="M18 12h20v280H18zM153 12h21v280H153z" fill="#754b38"/>
        <path d="M25 26L163 171M158 29L31 169" stroke-width="13"/>
        <path d="M25 26L163 171M158 29L31 169" stroke="#99623e" stroke-width="7"/>
        <rect x="-40" width="250" height="26" rx="5" fill="url(#post-wood)"/>
        <rect x="-40" y="-1" width="254" height="10" rx="5" fill="#e7a768"/>
        <path d="M16 15l19 1m56-1h29m37 2h19m-56 3h24" stroke-width="1.8"/>
        <path d="M12 5v-21q0-5 5-5h23q6 0 6 5v21ZM148 3v-20q0-5 5-5h21q6 0 6 5V3Z" fill="#ae714a"/>
        <path d="M16-15h26M152-15h24" stroke="#f4c98a"/>
        <path d="M145-7h38M145 0h38M9-6h40M9 1h40" stroke="#f8d292" stroke-width="5"/>
      </g>
      <radialGradient id="post-halo">
        <stop stop-color="#fff4bb"/><stop offset="1" stop-color="#fff2c7" stop-opacity="0"/>
      </radialGradient>
    </defs>
    <use href="#post-pier" transform="translate(0 455)"/>
    <use href="#post-pier" :transform="'translate(' + (level.box.x + 147) + ' ' + (level.box.y + 80) + ') scale(-1 1)'"/>
    <g v-for="wall in level.walls" :key="wall.x" stroke="#385462"
      :transform="'translate(' + (wall.x - wall.width / 2) + ' ' + wall.top + ')'">
      <rect y="6" :width="wall.width" height="480" rx="5" fill="url(#post-stone)"/>
      <rect x="-4" y="0" :width="wall.width + 8" height="19" rx="4" fill="#acc6c6"/>
      <path :d="'M0 6h' + wall.width" stroke="#f2e8cf"/>
      <path :d="'M' + (wall.width - 12) + ' 23v350'" stroke-width="15" opacity=".3"/>
    </g>
    <g v-for="(raft, i) in level.rafts" :key="raft.x" :transform="'translate(' + raft.x + ' ' + raft.y + ') rotate(' + raft.tilt + ')'">
      <rect :x="-raft.width / 2" y="-13" :width="raft.width" height="26" rx="13" stroke="#723e32" fill="url(#post-pad)"/>
      <path :d="'M' + (-raft.width / 2 + 10) + ' 8h' + (raft.width - 20)" stroke="#b7592c" opacity=".58"/>
      <path :d="'M' + (-raft.width / 2 + 10) + ' -7h' + (raft.width - 20)" stroke="#fff6e5" opacity=".8"/>
      <g stroke="#614c39" fill="#ffd361">
        <path d="M-42 13v8q0 10 10 10h64q10 0 10-10V13Z"/>
        <path d="M-11 22L0 17 11 22" fill="none"/>
      </g>
      <path v-if="litRafts.includes(i)" class="spring" d="M-23-28L0-40 23-28M-23-46L0-58 23-46"
        fill="none" stroke="#fffcdb" stroke-width="7"/>
    </g>
    <g v-if="level.balloon" stroke="#684445" :transform="'translate(' + level.balloon.x + ' ' + level.balloon.y + ')'">
      <path d="M-32 31L-12 74H12L32 31M-10 26L-5 77M10 26L5 77" stroke-width="2.5" fill="none"/>
      <path d="M-17 68H17L14 89H-14Z" fill="#bf8053"/><path d="M-15 72H15" stroke="#ffd793"/>
      <path d="M-12 54Q-51 27-51-5A51 48 0 0 1 51-5Q51 27 12 54Z" fill="#ef7359"/>
      <path d="M-10 52Q-31 24-31-8Q-30-51 0-52Q30-51 31-8Q31 24 10 52Z" fill="#fff1c9" stroke="none"/>
      <path d="M-4 52Q-15 14-12-15Q-10-52 0-52Q10-52 12-15Q15 14 4 52Z" fill="#df5b40" stroke="none"/>
      <path d="M-46-6q12 16 16 0q13 17 19 0q12 17 22 0q7 17 19 0q4 16 16 0" stroke="#8b433b" fill="none" stroke-width="2"/>
    </g>
    <g :transform="'translate(' + level.box.x + ' ' + level.box.y + ')'" stroke="#732d23">
      <circle cx="0" cy="-2" r="90" fill="url(#post-halo)" stroke="none"/>
      <path fill="#933928" d="M-12 28V78H13V28Z"/>
      <rect x="-27" y="70" width="54" height="10" rx="4" fill="#e66238"/>
      <rect x="-43" y="-37" width="86" height="76" rx="10" fill="url(#post-box)"/>
      <path d="M-48-30Q-45-52 0-52Q45-52 48-30Z" fill="#f7683e"/>
      <path d="M-37-38Q-18-50 9-46" fill="none" stroke="#ffbf81" stroke-width="4"/>
      <rect x="-31" y="-21" width="62" height="15" rx="4" stroke="#ffeab4" fill="#502626"/>
      <rect x="-15" y="4" width="30" height="19" rx="2" fill="#ffebbe" stroke="none"/>
      <path d="M-15 6 0 17 15 6" stroke="#ce442a" fill="none" stroke-width="2"/>
      <path d="M-40 32H40" stroke="#ffb777"/>
      <g class="beacon">
        <path d="M-12-89H12V-78H22L0-59-22-78H-12Z" fill="#fff7db" stroke-width="3"/>
      </g>
    </g>
    <g fill="none" stroke="#fffce7" opacity=".86">
      <path d="M5 517h43m-16 8h46m64-8h51m-64 7h31m659-6h44m-15 6h22m66-3h45m-10 8h28"/>
      <path v-for="wall in level.walls" :key="wall.x" :transform="'translate(' + wall.x + ' 520)'"
        :d="'M' + (-wall.width/2-12) + ' 0h' + (wall.width+24) + 'm-35 7h43m-95-13h24'"/>
    </g>
  </g>
</template>
<script setup>
defineProps({ level: { type: Object, required: true }, litRafts: { type: Array, required: true } })
</script>
<style scoped>
@media (prefers-reduced-motion: no-preference) {
  .beacon { animation: point 1.2s ease-in-out 3; }
  .spring { animation: bounce .28s ease-out both; }
}
@keyframes point { 50% { transform: translateY(-9px); } }
@keyframes bounce { to { transform: translateY(-29px); opacity: 0; } }
</style>
