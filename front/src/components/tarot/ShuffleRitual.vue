<template>
  <div class="shuffle-ritual" :class="phase">
    <div class="shuffle-stage" :style="{ '--chosen': chosen }">
      <div class="plane" aria-hidden="true"><AstrolabeSigil active /></div>
      <div class="midline" aria-hidden="true"></div>
      <span v-for="(style,i) in parts" :key="i" class="shuffle-card" :style="style" aria-hidden="true">
        <TarotCardBack :sheen="false" />
      </span>
      <template v-if="phase === 'cut'">
        <button v-for="n in 3" :key="n" type="button" class="pile" :style="{ '--pile': n-2 }"
          :aria-label="'从第' + n + '叠开始合牌'" @focus="hold" @click="settle(n-2)">
          <span>{{ ['I','II','III'][n-1] }}</span>
        </button>
      </template>
    </div>
    <p class="shuffle-status" role="status" aria-live="polite">{{ statusText }}</p>
    <button v-if="!reducedMotion && phase !== 'wait'" class="tarot-button quiet skip" type="button" @click="skip">跳过动画</button>
  </div>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { useMoonMotion } from "@/composables/useMoonMotion";
import TarotCardBack from "./TarotCardBack.vue";
import AstrolabeSigil from "./AstrolabeSigil.vue";

const props = defineProps({ ready: Boolean });
const emit = defineEmits(["done"]);
const { reducedMotion } = useMoonMotion();
const phase = ref("vortex"), chosen = ref(0);
let timer = null;
const statusText = computed(() => {
  if (phase.value === "vortex") return "正在洗牌…";
  if (phase.value === "cut") return "轻点一叠，让三叠牌合拢";
  if (phase.value === "settle") return "牌叠正在合拢…";
  return "正在等待牌阵就绪…";
});

// The server already fixed the order. Choosing a pile changes only the choreography.
const parts = Array.from({ length: 22 }, (_,i) => {
  const angle = i * 2 * Math.PI / 22;
  return {
    "--i": i, "--rank": Math.floor(i / 3), "--pile": i % 3 - 1,
    "--angle": (i - 11) * 16.36 + "deg", "--x": Math.sin(angle).toFixed(3),
    "--y": Math.cos(angle).toFixed(3), "--next": Math.cos(angle - .8).toFixed(3),
  };
});
function hold() { clearTimeout(timer); }
function settle(place = 0) {
  if (phase.value !== "cut") return;
  hold();
  chosen.value = place;
  phase.value = "settle";
  timer = setTimeout(skip, 830);
}
function finish() {
  if (!props.ready || phase.value !== "wait") return;
  phase.value = "done";
  emit("done");
}
function skip() {
  hold();
  phase.value = "wait";
  finish();
}
onMounted(() => {
  if (reducedMotion.value) return skip();
  timer = setTimeout(() => {
    phase.value = "cut";
    timer = setTimeout(settle, 2350);
  }, 1880);
});
watch(() => props.ready, finish);
watch(reducedMotion, still => { if (still) skip(); });
onBeforeUnmount(hold);
</script>

<style scoped>
.shuffle-ritual { display: grid; justify-items: center; width: 100%; gap: 18px; }
.shuffle-stage {
  position: relative; width: min(740px, 100%, 97svh); aspect-ratio: 1.86; min-height: 228px;
  perspective: 1000px; transform-style: preserve-3d;
}
.plane {
  position: absolute; top: 50%; left: 50%; width: 83%;
  transform: translate(-50%,-50%) rotateX(60deg) translateZ(-100px);
  opacity: .72;
}
.midline { position: absolute; inset: 25% 0; background: radial-gradient(ellipse,#eeb86128,transparent 68%); }
.shuffle-card, .pile {
  --cut-x: calc(var(--pile) * 153%);
  --stack: calc((var(--rank) - 3) * -1.4px);
  --pile-tilt: calc(var(--pile) * 5deg);
  --settled: translate3d(0, var(--stack), calc(var(--rank) * 1px)) rotateX(8deg);
  --split: translate3d(var(--cut-x), calc(var(--stack) - 7%), calc(var(--rank) * 1.5px)) rotateX(10deg) rotateZ(var(--pile-tilt));
  position: absolute; left: 41%; top: 50%; margin-top: -13.5%;
  width: 18%; aspect-ratio: 2/3;
  transform: var(--settled);
}
.shuffle-card { filter: drop-shadow(0 1px 0 #edc883b0); pointer-events: none; }
.vortex .shuffle-card { animation: vortex 1.43s cubic-bezier(.32,.1,.24,1) calc(var(--i)*18ms) both; }
.cut .shuffle-card { animation: cut .72s var(--tarot-ease) calc(var(--rank)*22ms) both; }
.settle .shuffle-card {
  animation: settle .62s cubic-bezier(.42,0,.17,1) both;
  animation-delay: calc(abs(var(--chosen) - var(--pile))*76ms);
}
@keyframes vortex {
  0% { transform: var(--settled); }
  30% { transform: translate3d(calc(var(--x)*188%), calc(var(--y)*51%), calc(var(--y)*90px)) rotateX(28deg) rotateZ(calc(var(--angle)*-.24)); }
  66% { transform: translate3d(calc(var(--next)*202%), calc(var(--x)*55%), calc(var(--x)*95px)) rotateX(-16deg) rotateZ(calc(var(--angle)*.4)); }
  100% { transform: var(--settled); }
}
@keyframes cut {
  from { transform: var(--settled); }
  to { transform: var(--split); }
}
@keyframes settle {
  from { transform: var(--split); }
  52% { transform: translate3d(calc(var(--cut-x)*.54),-18%,86px) rotateX(15deg) rotateZ(var(--pile-tilt)); }
  to { transform: var(--settled); }
}
.pile {
  --rank: 8;
  display: grid; padding: 0; place-items: center; background: transparent;
  border: 1px solid transparent; border-radius: 6%; transform: var(--split);
  transition: box-shadow .25s, border-color .25s;
}
.pile:hover, .pile:focus-visible { border-color: #f7d38c; box-shadow: 0 0 24px #f7c37873; }
.pile span { position: absolute; top: calc(100% + 12px); font: 500 14px/1.3 Georgia,serif; letter-spacing: .14em; color: var(--tarot-gold); }
.shuffle-status { margin: 0; color: #ffebc5; font: 500 17px/1.6 var(--tarot-type); letter-spacing: .05em; text-align: center; }
@media (max-width: 600px) {
  .shuffle-stage { aspect-ratio: 1.22; }
  .plane { width: 95%; transform: translate(-50%, -50%) rotateX(52deg) translateZ(-60px); }
  .shuffle-card, .pile { --cut-x: calc(var(--pile) * 139%); left: 38%; width: 24%; margin-top: -18%; }
  .vortex .shuffle-card { animation-name: vortex-mobile; }
  .shuffle-card :deep(.tarot-card-back) { border-radius: 6%; }
  .shuffle-status { font-size: 15px; }
}
@keyframes vortex-mobile {
  0%,100% { transform: var(--settled); }
  30% { transform: translate3d(calc(var(--x)*125%), calc(var(--y)*50%), calc(var(--y)*48px)) rotateX(22deg) rotateZ(calc(var(--angle)*-.19)); }
  66% { transform: translate3d(calc(var(--next)*126%), calc(var(--x)*54%), calc(var(--x)*62px)) rotateX(-16deg) rotateZ(calc(var(--angle)*.28)); }
}
</style>
