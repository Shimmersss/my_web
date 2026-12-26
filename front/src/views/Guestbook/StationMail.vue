<template>
  <svg class="station-mail" aria-hidden="true" viewBox="0 0 390 167" fill="none" stroke-linecap="round" stroke-linejoin="round">
    <defs>
      <linearGradient id="post-sky" x2="0" y2="1">
        <stop stop-color="#9cd4cc"/><stop offset="1" stop-color="#ffebbb"/>
      </linearGradient>
      <clipPath id="post-window">
        <path d="M125 150a112 112 0 1 1 222 0Z"/>
      </clipPath>
    </defs>
    <g clip-path="url(#post-window)">
      <path d="M115 0h240v152H115Z" fill="url(#post-sky)"/>
      <circle cx="190" cy="69" r="21" fill="#ffb563"/>
      <path d="M105 71h64q4-12 18-9 8-16 28 0 12-5 14 9h15l2 5H105Z" fill="#fffbed"/>
      <path d="m118 96 43-13 41 13 58-23 55 24 39-19v47H112Z" fill="#75a89f"/>
      <path d="m116 91 37 4 39 9 61-9 14 4 42-14 53 15v20H111Z" fill="#50877f"/>
      <path d="M102 107h252v46H102Z" fill="#68a5ad"/>
      <path d="M126 112h21m8 9h30m151-8h-28m-112 0h22m-11 16h18m77-5h37m-172 12h40m-74-5h9" stroke="#fff6df" stroke-width="2"/>
      <path d="M197 116h-11l11-23zm3-12v12h6Z" fill="#fff4de"/>
      <path d="M182 119h26l-5 4h-16Z" fill="#933d26"/>
    </g>
    <g stroke="#354b48" stroke-width="2.7">
      <g class="terns">
        <path d="M219 41q4-2 9 2 1-4 7-4m-39-7q4-2 8 2 2-5 8-5"/>
      </g>
      <path d="M103 150q16-15 34-12 6-8 21-4 12-5 23 8 17-3 24 8" fill="#95ac73"/>
      <path d="M291 150q8-29 34-23 14-17 31-6 13 6 12 20l11 9" fill="#628f71"/>
      <path d="m243 150-2-48h24v48m-15-12v-12" fill="#c99560"/>
      <path d="M235 112v-6h39v8h-39Z" fill="#8b5f42"/>
      <path d="M247 39h47q34 0 34 32v36h-92V50Z" fill="#d56040"/>
      <path d="M217 107V70a31 31 0 0 1 62 0v37Z" fill="#ea8051"/>
      <path d="M222 100V71a26 26 0 1 1 52 0v29Z" fill="#ee9a62"/>
      <path d="M226 64h44v9h-44Z" fill="#203d3b"/>
      <path d="M238 83h20v10h-20Z" fill="#ffe4af"/>
      <path d="M288 98h28m-31-48h9" stroke="#a03e27"/>
      <g class="postal-flag" :key="'flag' + sent" :class="{ collected: sent }">
        <path d="M299 74V17h27v17h-21v40Z" fill="#efaf4f"/>
        <circle cx="302" cy="75" r="6.5" fill="#fbe6ad"/>
      </g>
      <path d="M147 150q-8-29-34-23m18 21q-5-15-27-12m37 10q9-25 28-24m132 27q2-22 20-29m-6 29q8-12 21-13m-45 11q-2-16-12-21" />
      <circle cx="116" cy="126" r="5" fill="#f8b64b"/>
      <circle cx="169" cy="122" r="4" fill="#f58e62"/>
      <circle cx="335" cy="136" r="5" fill="#f9c550"/>
      <path d="M95 150h289m-274 8h38m94 0h39m4 0h17" stroke="var(--station-teal)"/>
    </g>
    <path class="flight" d="M14 126C40 94 84 106 85 125c1 15-21 14-17-6s33-35 63-27" stroke="var(--station-teal)" stroke-dasharray="4 7" stroke-width="2"/>
    <g :key="'letter' + sent" :class="{ delivered: sent }">
      <g class="letter" stroke="#364845" stroke-width="2.5">
        <path d="M85 48h64v44H85Z" fill="#fff4d3"/>
        <path d="m86 91 29-25q2-2 6 0l27 25Z" fill="#ffe4ac"/>
        <path d="m85 49 30 24q2 2 5 0l29-24Z" fill="#fff9e7"/>
        <circle cx="117" cy="71" r="6.5" fill="#ca5938"/>
        <path d="M57 62h16m-8 10h9m-33 0h12m17 10h6" stroke="var(--station-teal)"/>
      </g>
    </g>
  </svg>
</template>

<script setup>
defineProps({ sent: { type: Number, default: 0 } })
</script>

<style scoped>
.station-mail { display: block; width: 100%; overflow: visible; }
.letter { transform-origin: 117px 70px; transform: rotate(-13deg); }
.postal-flag { transform-origin: 302px 75px; }
.delivered { transform-origin: 117px 70px; }
@media (prefers-reduced-motion: no-preference) {
  .flight { animation: stitch 3s linear infinite; }
  .letter { animation: drift 4s ease-in-out infinite; }
  .terns { animation: glide 6s ease-in-out infinite; }
  .delivered { animation: drop 1.5s both; }
  .collected { animation: flag .86s .55s ease-in-out both; }
  @keyframes stitch { to { stroke-dashoffset: -33; } }
  @keyframes drift { 50% { transform: translate(4px,-6px) rotate(-5deg); } }
  @keyframes glide { 50% { transform: translate(-16px,5px); } }
  @keyframes drop {
    0% { transform: none; }
    22% { transform: translate(54px,-32px) rotate(-10deg) scale(.84); }
    46% { opacity: 1; transform: translate(131px,-4px) rotate(12deg) scale(.58,.18); }
    52%, 65% { opacity: 0; transform: translate(131px,-1px) scale(.05); }
    66% { opacity: 0; transform: translate(-40px,15px) scale(.7); }
    100% { opacity: 1; transform: none; }
  }
  @keyframes flag { 45% { transform: rotate(52deg); } 80% { transform: rotate(-9deg); } }
}
</style>
