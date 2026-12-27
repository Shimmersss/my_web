<template>
  <div class="nocturnal-clock" aria-hidden="true">
    <svg viewBox="-300 -300 600 600" fill="none" stroke="currentColor" stroke-width=".68">
      <g class="outer">
        <circle r="273" opacity=".35"/>
        <circle r="263" stroke-dasharray=".63 4.36" stroke-width="4" opacity=".68" />
        <circle r="254" opacity=".45"/>
        <g v-for="i in 24" :key="i" :transform="'rotate(' + i * 15 + ')'">
          <path d="M0 -258v-18 M-1 -270l1 -9 1 9" opacity=".8"/>
          <path v-if="i%3===1" d="M0 -290C1 -278 1 -274 12 -273C1 -272 1 -268 0 -256C-1 -268 -1 -272 -12 -273C-1 -274 -1 -278 0 -290Z" fill="currentColor" stroke="none"/>
        </g>
      </g>
      <g class="inner">
        <circle r="249" opacity=".8"/>
        <circle r="216" opacity=".6"/>
        <g v-for="i in 12" :key="i" :transform="'rotate(' + i * 30 + ')'">
          <circle cy="-233" r="11"/>
          <path :d="phase(i)" fill="currentColor" stroke="none"/>
          <path d="M-57 -221Q-42 -229 -20 -231 M20 -231Q42 -229 57 -221" />
          <path d="M0 -216Q0 -184 -32 -170Q-8 -188 0 -216Q8 -188 32 -170Q0 -184 0 -216Z" opacity=".52"/>
          <path transform="rotate(15)" d="M0 -241 4 -233 0 -225 -4 -233Z" fill="currentColor"/>
        </g>
        <circle r="173" opacity=".32"/>
        <circle r="189" stroke-dasharray="1 5" stroke-width="2" opacity=".75"/>
      </g>
      <circle r="169" opacity=".6"/>
      <path d="M-245 0C-120 -13 -16 -131 0 -245C15 -129 113 -16 245 0C123 12 19 119 0 245C-23 107 -126 10 -245 0Z" opacity=".4"/>
    </svg>
  </div>
</template>
<script setup>
function phase(i) {
  const r = Math.cos(i * Math.PI / 6)
  return 'M0 -242a9 9 0 0 ' + Number(i < 7) + ' 0 18A' +
    Math.abs(9 * r) + ' 9 0 0 ' + Number((r < 0) === (i < 7)) + ' 0 -242Z'
}
</script>
<style scoped>
.nocturnal-clock {
  position:absolute; left:50%; top:50%; width:var(--dial, 540px); aspect-ratio:1; transform:translate(-50%,-50%);
  z-index:-1; pointer-events:none; color:#ffc974;
  background:radial-gradient(circle, #ffb05c88, #ffbd5c22 37%, transparent 73%);
}
svg { display:block; width:100%; height:100%; opacity:.7; overflow:visible }
.outer, .inner { transform-box:fill-box; transform-origin:center; animation:turn 185s linear infinite }
.inner { animation-duration:256s; animation-direction:reverse }
@keyframes turn { to { transform:rotate(1turn) } }
</style>
