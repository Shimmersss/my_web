<template>
  <div class="invitation-fan" :class="{ gathering, settled:gathering && settled }">
    <MoonWheel />
    <div class="pool" aria-hidden="true"></div>
    <div ref="backs" class="backs" role="group" aria-label="选择起始牌背，不影响随机结果" @keydown="move">
      <button v-for="(pos,i) in positions" :key="pos" type="button" class="back"
        :class="{ chosen: pos === choice }" :tabindex="choice === pos ? 0 : -1"
        :disabled="gathering" :aria-pressed="choice === pos" :aria-label="'选择第 ' + (i + 1) + ' 张牌背'"
        :style="{ '--slot':pos, '--distance':Math.abs(pos), '--delay':Math.abs(pos-choice) }"
        @click="choose(pos)">
        <span class="enamel"><img src="/tarot/cinema/solstice.svg" decoding="async" alt=""></span>
      </button>
    </div>
  </div>
</template>
<script setup>
import { nextTick, onScopeDispose, ref } from 'vue'
import MoonWheel from '@/components/moon/MoonWheel.vue'
import { moonCue } from '@/composables/useMoonSound'
defineProps({ gathering:Boolean, settled:Boolean })
const narrow = matchMedia('(max-width:700px)')
const range = () => narrow.matches ? [-2,-1,0,1,2] : [-4,-3,-2,-1,0,1,2,3,4]
const positions = ref(range())
const choice = ref(0)
const backs = ref(null)
function resize() {
  const focused = backs.value?.contains(document.activeElement)
  positions.value = range()
  if (!positions.value.includes(choice.value)) {
    choice.value = 0
    if (focused) nextTick(() => backs.value?.querySelector('.chosen')?.focus({ preventScroll:true }))
  }
}
function choose(pos) {
  if (choice.value !== pos) moonCue('flip')
  choice.value = pos
}
function move(e) {
  if (e.altKey || e.metaKey || e.ctrlKey || !['ArrowLeft','ArrowRight','Home','End'].includes(e.key)) return
  const cards = positions.value
  const index = cards.indexOf(choice.value)
  const next = e.key === 'Home' ? 0 : e.key === 'End' ? cards.length - 1 :
    (index + (e.key === 'ArrowLeft' ? -1 : 1) + cards.length) % cards.length
  e.preventDefault()
  choose(cards[next])
  e.currentTarget.children[next].focus({preventScroll:true})
}
narrow.addEventListener('change',resize)
onScopeDispose(() => narrow.removeEventListener('change',resize))
</script>
<style scoped>
.invitation-fan {
  --w:min(17.2vw,22.4svh,239px);
  --angle:6.35deg;
  --pivot:321%;
  --dial:calc(var(--w)*3.38);
  position:relative; isolation:isolate; width:100%; height:calc(var(--w)*1.98); margin:auto;
  flex:none; perspective:1600px;
}
.invitation-fan :deep(.nocturnal-clock) {
  top:49%; mask-image:linear-gradient(transparent 13%,black 24%,black 67%,transparent 87%);
}
.backs { position:relative; width:100%; height:100%; transform-style:preserve-3d; }
.pool {
  position:absolute; pointer-events:none; left:50%; top:49%; width:calc(var(--w)*4.5); aspect-ratio:2.4;
  transform:translate(-50%, -50%); background:radial-gradient(ellipse, #b0f5fd99, #53dfff25 52%, transparent 71%);
  mix-blend-mode:screen; opacity:.67; animation:pool 7s ease-in-out infinite;
}
.back {
  --lift:0%;
  display:block; position:absolute; width:var(--w); aspect-ratio:2/3; top:calc(50% - var(--w)*.75);
  left:calc(50% - var(--w)*.5);
  z-index:calc(10 - var(--distance));
  transform-origin:50% var(--pivot);
  transform:rotate(calc(var(--slot)*var(--angle))) translateY(var(--lift));
  transition:transform .48s var(--ease), z-index .3s;
  animation:scatter .98s var(--ease) backwards; animation-delay:calc(var(--distance)*55ms);
  border-radius:6%; user-select:none;
}
.enamel {
  display:block; position:absolute; inset:0; border-radius:5.5% / 3.67%; overflow:hidden;
  border:1px solid #e4b26d; background:#0d2638;
  box-shadow:1px 2px 0 #594736, 2px 4px 0 #ae864e, 3px 6px 1px #483622,
    0 13px 23px #040914c4, -6px 5px 20px #030b14a1;
  transition:filter .4s ease, box-shadow .4s, inset .5s var(--ease);
  filter:brightness(calc(.95 - var(--distance)*.066));
}
.enamel img { width:100%; height:100%; display:block; pointer-events:none; }
.enamel::after {
  content:''; position:absolute; inset:-50% -90%; pointer-events:none;
  background:linear-gradient(115deg, transparent 38%, #93e9fa26 44%, #ffebc645 50%, #ffc9a018 56%, transparent 61%);
  mix-blend-mode:screen; animation:glint 8s cubic-bezier(.4,0,.2,1) infinite;
  animation-delay:calc(-3s + var(--slot)*.14s);
}
.back.chosen { --lift:-12%; z-index:15; }
.chosen .enamel {
  filter:brightness(1.24); inset:-3.5%; border-color:#ffe4a5;
  box-shadow:0 2px 0 #4d3b21, 0 4px 0 #d2a76c, 0 6px 1px #6e5732, 0 22px 35px #020818d9, 0 0 34px #fdc47066;
}
.back:focus-visible { outline-offset:12px; }
@media(hover:hover) {
  .back:not(:disabled):hover { --lift:-17%; z-index:16; }
  .back:not(:disabled):hover .enamel { filter:brightness(1.22); }
}
.gathering .back {
  animation:assemble 1.08s cubic-bezier(.3,.1,.1,1) forwards;
  animation-delay:calc(var(--delay)*25ms);
  opacity:1;
}
.gathering .back.chosen { animation:lead 1.25s cubic-bezier(.2,.55,.3,1) forwards; }
.gathering .chosen .enamel::after { animation:glint 1.2s ease-out infinite; }
.settled .back:not(.chosen), .settled .enamel::after { display:none; }
.settled .back.chosen { animation:none; transition:none; transform:scale(1.09); }
@keyframes scatter {
  from { transform:rotate(0) translateY(15%) scale(.95); opacity:0; }
  19% { opacity:1; }
}
@keyframes assemble {
  30% { transform:rotate(calc(var(--slot)*var(--angle)*1.12)) translateY(-4%); }
  73% { transform:rotate(0deg) scale(.97); opacity:1; }
  to { transform:rotate(0deg) scale(.8); opacity:0; }
}
@keyframes lead {
  44% { transform:rotate(0deg) translateY(-17%) rotateY(-32deg); }
  70% { transform:rotate(0deg) translateY(-6%) rotateY(0); }
  100% { transform:rotate(0deg) scale(1.09); }
}
@keyframes glint { 0%,24% { transform:translateX(-65%); } 64%,100% { transform:translateX(65%); } }
@keyframes pool { 50% { opacity:.98; } }
@media(max-width:700px) {
  .invitation-fan { --w:min(33.5vw,24svh,185px); --angle:8.9deg; --pivot:216%; --dial:calc(var(--w)*3.27); height:calc(var(--w)*2.18); }
  .back.chosen { --lift:-10%; }
}
</style>
