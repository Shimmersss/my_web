<template>
  <NModal :show="show" :mask-closable="false" :auto-focus="false" :appear="true"
    @after-enter="focusContinue"
    @update:show="value => !value && $emit('cancel')" @after-leave="$emit('after-leave')">
    <div class="card-closeup" role="dialog" aria-modal="true" :aria-labelledby="`closeup-title-${order}`"
      :style="{ '--aura': card.theme?.aura || '#dfc588' }">
      <button class="closeup-exit" type="button" @click="$emit('cancel')" :aria-label="hasNext ? '停止逐张翻牌' : '关闭特写'">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg>
      </button>
      <p class="closeup-position"><span>0{{ order + 1 }}</span> {{ positionLabel }}</p>
      <div class="closeup-stage">
        <MagicCircle :flare="!labelsReady" />
        <div ref="art" class="closeup-art">
          <TarotFlipCard :card="card" :position-label="positionLabel" :order="order"
            :revealed="turned" :instant="instant" focused @manifested="labelsReady = true" />
        </div>
      </div>
      <div class="closeup-caption" :class="{ ready: labelsReady }">
        <h2 :id="`closeup-title-${order}`" aria-live="polite">
          <template v-if="labelsReady">{{ card.name }} <small :class="card.orientation">{{ orientationLabel(card.orientation) }}</small></template>
          <template v-else>正在翻牌…</template>
        </h2>
        <p v-if="labelsReady && card.theme">{{ card.theme.family?.label }} · {{ card.theme.themeName }}</p>
      </div>
      <button ref="continueButton" type="button" class="closeup-continue" @click="advance">
        {{ !labelsReady ? '跳过动画' : hasNext ? '查看下一张' : last ? '阅读牌义' : '回到牌阵' }}
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 12h18m-7-7 7 7-7 7"/></svg>
      </button>
    </div>
  </NModal>
</template>

<script setup>
import { onBeforeUnmount, onMounted, ref, watch } from "vue";
import { NModal } from "naive-ui";
import { useMoonMotion } from "@/composables/useMoonMotion";
import { orientationLabel } from "@/utils/tarotReading";
import MagicCircle from "./MagicCircle.vue";
import TarotFlipCard from "./TarotFlipCard.vue";

const props = defineProps({
  show: Boolean, card: { type: Object, required: true },
  positionLabel: { type: String, required: true }, order: Number,
  origin: Object, hasNext: Boolean, known: Boolean, last: Boolean,
});
const emit = defineEmits(["close", "cancel", "after-leave"]);
const { reducedMotion } = useMoonMotion();
const instant = ref(props.known || reducedMotion.value);
const turned = ref(instant.value), labelsReady = ref(instant.value);
const continueButton = ref(null), art = ref(null);
let timer, flight;

function focusContinue() { continueButton.value?.focus({ preventScroll: true }); }
function cancelIntro() {
  window.clearTimeout(timer);
  flight?.cancel();
}
function skipIntro() {
  cancelIntro();
  instant.value = turned.value = labelsReady.value = true;
}
function advance() {
  if (labelsReady.value) emit("close");
  else skipIntro();
}

watch(reducedMotion, still => { if (still) skipIntro(); });
onMounted(() => {
  focusContinue();
  if (!instant.value) timer = window.setTimeout(() => { turned.value = true; }, 270);
  const from = props.origin;
  if (reducedMotion.value || !from || !art.value?.animate) return;
  const to = art.value.getBoundingClientRect();
  const dx = from.left + from.width / 2 - (to.left + to.width / 2);
  const dy = from.top + from.height / 2 - (to.top + to.height / 2);
  const scale = Math.min(1, from.width / Math.max(1, to.width));
  flight = art.value.animate([
    { transform: `translate(${dx}px, ${dy}px) scale(${scale})`, opacity: .4 },
    { transform: "none", opacity: 1 },
  ], { duration: 550, easing: "cubic-bezier(.2,.78,.2,1)" });
});
onBeforeUnmount(cancelIntro);
</script>

<style scoped>
.card-closeup {
  position: relative;
  display: grid;
  grid-template-columns: minmax(0,1fr);
  justify-items: center;
  align-content: center;
  min-height: 100dvh;
  width: 100%;
  max-width: 100%;
  overflow: clip;
  box-sizing: border-box;
  padding: max(24px,env(safe-area-inset-top)) 14px max(20px,env(safe-area-inset-bottom));
  text-align: center;
  color: #fff1d5;
  background: radial-gradient(ellipse at 50% 42%, color-mix(in srgb,var(--aura) 13%, #0a173bc9), #040c1df5 76%);
  backdrop-filter: blur(14px);
  isolation: isolate;
}
.card-closeup::before {
  content: ""; position: absolute; z-index: -1; inset: 0; pointer-events: none;
  background: linear-gradient(180deg, #06112488, transparent 50%, #041024b0), url("/tarot/cinema/shore.webp") center / cover;
  opacity: .44;
}
.card-closeup button { color: #f9dfaa; cursor: pointer; padding: 0; min-height: 44px; background: transparent; border: none; }
.card-closeup button:focus-visible { outline: 2px solid #fff1cc; outline-offset: 4px; }
.card-closeup svg:not(.magic-circle) { width: 23px; height: 23px; fill: none; stroke: currentColor; stroke-width: 1.4; }
.closeup-exit { z-index: 1; display: grid; place-items: center; position: absolute; top: max(12px,env(safe-area-inset-top)); right: clamp(12px,3vw,48px); width: 44px; }
.closeup-position { position: relative; z-index: 1; margin: 0 0 clamp(18px,3vh,34px); display: flex; gap: 14px; align-items: center; color: #e8d9b9; font: 500 16px/1.4 "Moonlit Serif",serif; letter-spacing: .08em; }
.closeup-position::before, .closeup-position::after { content: ""; width: clamp(18px,5vw,96px); height: 1px; background: linear-gradient(90deg, transparent, #d5b574); }
.closeup-position::after { transform: rotate(180deg); }
.closeup-position span { font: 18px Georgia,serif; color: #d5b574; }
.closeup-stage { display: grid; place-items: center; position: relative; }
.closeup-stage .magic-circle { position: absolute; width: min(130vw, 200%); max-width: none; opacity: .62; transform: scaleY(.8); color: var(--aura); pointer-events: none; }
.closeup-art { position: relative; width: min(69vw, 368px, max(160px, calc((100dvh - 266px) * 2 / 3))); aspect-ratio: 2 / 3; }
.closeup-caption { min-height: 80px; margin: clamp(14px,3vh,32px) 0 14px; display: grid; align-content: center; }
.closeup-caption.ready { animation: illuminate .65s ease-out both; }
@keyframes illuminate { from { transform: translateY(12px); opacity: 0; } }
h2 { display: flex; align-items: center; justify-content: center; gap: 16px; margin: 0; font: 500 clamp(24px,4vw,36px)/1.4 "Moonlit Serif",serif; letter-spacing: .05em; }
h2 small { border: 1px solid #efd59e66; padding: 3px 8px; border-radius: 4px; font: 13px/1.3 system-ui,sans-serif; color: #edcf95; }
h2 .reversed { color: #cfc5ff; border-color: #cfc5ff66; }
.closeup-caption p { margin: 7px 0 0; color: color-mix(in srgb, var(--aura), white 44%); font-size: 14px; letter-spacing: .08em; }
.card-closeup .closeup-continue { display: inline-flex; justify-content: center; align-items: center; gap: 14px; padding: 10px 28px; border: 1px solid #f0d49990; border-radius: 8px; font: 500 16px/1.4 "Moonlit Serif",serif; }
.card-closeup .closeup-continue:hover { background: #e3c19417; }
@media (max-width: 480px) {
  .closeup-position { font-size: 14px; gap: 8px; }
  .closeup-caption { min-height: 68px; margin-bottom: 8px; }
}
</style>
