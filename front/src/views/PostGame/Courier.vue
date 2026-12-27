<template>
  <!-- The station cat, drawn in the same 1000-unit space as the letter. -->
  <g transform="translate(4 267)" stroke-linejoin="round" stroke-linecap="round" stroke="#633e31" stroke-width="3.2">
    <defs>
      <linearGradient id="courier-fur" x2=".45" y2="1">
        <stop stop-color="#ffce76"/><stop offset=".72" stop-color="#ed923c"/><stop offset="1" stop-color="#d2712b"/>
      </linearGradient>
      <linearGradient id="courier-cream" x2=".3" y2="1">
        <stop stop-color="#fffef0"/><stop offset="1" stop-color="#ffeacc"/>
      </linearGradient>
    </defs>
    <ellipse cx="89" cy="184" rx="75" ry="7" fill="#563327" stroke="none" opacity=".32"/>
    <g class="tail">
      <path d="M65 174Q15 189 15 151Q14 132 31 135Q41 138 36 151Q32 162 63 154Z" fill="url(#courier-fur)"/>
      <path d="M17 148Q20 132 31 137Q39 141 33 152L23 150Z" fill="#fff3da" stroke="none"/>
      <path d="m21 166 13-6m-1 16 8-10" stroke="#b45c27" stroke-width="5"/>
    </g>
    <path d="M71 101Q34 127 47 170Q51 185 94 181L119 177Q115 147 112 103Z" fill="url(#courier-fur)"/>
    <path d="M98 103Q83 127 90 167L90 177Q92 187 110 182L124 179L120 142Q118 120 105 109" fill="url(#courier-cream)"/>
    <path d="M111 160V176Q108 186 124 183H134Q139 169 125 169L121 140" fill="url(#courier-cream)"/>
    <path d="M131 181L130 176M123 182L122 177" stroke-width="2"/>
    <path d="M58 148Q46 157 55 169T88 179Q95 169 83 168" fill="#ea9446"/>
    <path d="M69 182Q67 169 79 167Q98 164 101 176Q104 187 85 184Z" fill="#fff7e6"/>
    <path d="M95 182L94 177M85 183L84 179" stroke-width="2"/>
    <path d="m76 114 25 55" stroke="#374b56" stroke-width="8"/>
    <path d="M108 116Q117 121 125 139Q139 136 143 147Q148 158 129 162Q115 164 110 155L102 141" fill="url(#courier-cream)"/>
    <path d="M52 103Q30 98 8 109L21 117 11 129Q30 128 55 113" fill="#e35838"/>
    <path d="M57 109Q44 131 22 138L39 141 39 150Q55 135 62 115" fill="#bf442e"/>
    <path d="M55 97Q78 116 117 98L116 117Q84 132 54 112Z" fill="#ee603b"/>
    <circle cx="101" cy="121" r="8" fill="#ffc449"/>
    <path d="M97 122h8m-4 4v2" stroke-width="2.5"/>
    <g class="head">
      <path d="M47 58Q38 13 49 18Q61 20 76 38L103 37Q124 14 130 18Q135 24 130 58Q151 91 123 105Q96 119 64 106Q33 96 45 68Z" fill="url(#courier-fur)"/>
      <path d="M49 28L66 44 51 53ZM124 28L112 44 127 52Z" fill="#e48a70" stroke="#a95832" stroke-width="2"/>
      <path d="M47 85Q64 79 80 82Q92 80 100 59Q106 51 109 62Q111 81 133 83Q132 105 99 108Q58 108 47 85Z" fill="url(#courier-cream)" stroke="none"/>
      <path d="M47 68L61 69M46 77L55 76M129 66L132 64M81 53L85 63M94 54L97 60" stroke="#ba5b28" stroke-width="4"/>
      <ellipse cx="72" cy="88" rx="9" ry="4" fill="#f5a18a" stroke="none"/>
      <ellipse cx="128" cy="88" rx="6" ry="4" fill="#f5a18a" stroke="none"/>
      <g v-if="!happy" class="eyes" fill="#352827" stroke="none">
        <ellipse cx="82" cy="76" rx="6.5" ry="8"/><ellipse cx="121" cy="74" rx="6" ry="7.5"/>
        <circle cx="84" cy="73" r="2" fill="white"/><circle cx="123" cy="71" r="2" fill="white"/>
      </g>
      <path v-else d="M73 78Q82 64 90 78M115 76Q121 65 128 76" fill="none" stroke-width="4.5"/>
      <path d="M100 83Q104 80 109 83L105 87Z" fill="#d67256" stroke-width="2.1"/>
      <path d="M95 90Q99 97 105 88Q112 96 116 89" fill="none" stroke-width="2.4"/>
      <path d="m64 84-26-3m25 10-28 6m92-14 19-4m-18 11 21 3" stroke-width="2"/>
      <g transform="rotate(-10 80 30)">
        <path d="M56 39Q33 20 52 11Q89-5 116 13Q132 21 111 40Z" stroke="#263d4b" fill="#32637a"/>
        <path d="M56 32H115L117 43L56 47Z" stroke="#273948" fill="#233e55"/>
        <path d="m60 39 53-2" stroke="#f8be5d" stroke-width="3"/>
        <path d="M59 46Q106 36 139 47Q128 60 85 54Z" stroke="#263d4b" fill="#36566c"/>
        <rect x="80" y="14" width="26" height="17" rx="3" stroke="#ffce70" stroke-width="1.5" fill="#ffe4a0"/>
        <path d="m82 16 11 8 11-8" stroke="#956039" stroke-width="2.2" fill="none"/>
      </g>
    </g>
  </g>
</template>
<script setup>
defineProps({ happy: Boolean })
</script>
<style scoped>
@media (prefers-reduced-motion: no-preference) {
  .head, .tail, .eyes { transform-box: fill-box; transform-origin: 60% 100%; }
  .tail { transform-origin: right center; animation: swish 1.4s ease-in-out 3; }
  .head { animation: nod .7s ease-in-out; }
  .eyes { transform-origin: center; animation: blink 2s 2; }
}
@keyframes swish { 50% { transform: rotate(12deg); } }
@keyframes nod { 40% { transform: rotate(-6deg); } }
@keyframes blink { 49%, 56% { transform: scaleY(1); } 52% { transform: scaleY(.08); } }
</style>
