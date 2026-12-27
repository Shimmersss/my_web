<template>
  <div ref="board" class="spread-board" :class="[`spread-${spread.id}`, { complete, compact }]"
    :style="{ height: `${layout.height + (compact ? 0 : 38)}px` }">
    <svg v-if="!compact" class="constellation" :viewBox="`0 0 ${layout.width} ${layout.height}`" aria-hidden="true" focusable="false">
      <line
        v-for="link in links"
        :key="link.key"
        :x1="link.from.centerX" :y1="link.from.centerY" :x2="link.to.centerX" :y2="link.to.centerY"
        :class="{ lit: link.lit }"
      />
      <line
        v-for="link in complete ? links : []"
        :key="`surge-${link.key}`"
        class="surge"
        :x1="link.from.centerX" :y1="link.from.centerY" :x2="link.to.centerX" :y2="link.to.centerY"
      />
      <circle v-for="slot in layout.slots" :key="`star-${slot.id}`" :cx="slot.centerX" :cy="slot.centerY" r="2.4" :class="{ lit: slot.order < filled }" />
    </svg>
    <div
      v-for="slot in layout.slots"
      :key="slot.id"
      class="slot"
      :class="{ waiting: slot.order >= filled, current: slot.order === filled, shown: revealed[slot.order] && cards[slot.order] }"
      :style="{ left: `${slot.left}px`, top: `${slot.top}px`, width: `${layout.cardWidth}px`, height: `${layout.cardHeight}px`, '--aura': (revealed[slot.order] && cards[slot.order]?.theme?.aura) || '#e0be78' }"
    >
      <span v-if="slot.order >= filled" class="slot-outline"><b>{{ slot.order + 1 }}</b></span>
      <div v-else :ref="element => (slotCards[slot.order] = element)" class="slot-card">
        <TarotFlipCard
          :card="cards[slot.order] || null"
          :position-label="slot.label"
          :order="slot.order"
          :revealed="Boolean(revealed[slot.order])"
          :disabled="!interactive"
          @reveal="openCloseup(slot.order)"
        />
      </div>
      <span v-if="!compact" class="slot-label">
        {{ slot.label }}<template v-if="revealed[slot.order] && cards[slot.order]"><em :class="cards[slot.order].orientation">{{ orientationLabel(cards[slot.order].orientation) }}</em></template>
      </span>
    </div>
  </div>
  <CardRevealCloseup v-if="activeOrder !== null" :key="activeOrder" :show="closeupOpen" :card="cards[activeOrder]"
    :position-label="spread.positions[activeOrder].label" :order="activeOrder" :origin="closeupOrigin"
    :has-next="revealQueue.length > 0" :known="revealed[activeOrder]"
    :last="!revealed[activeOrder] && revealed.filter(v => !v).length === 1" @close="closeupOpen = false" @cancel="revealQueue = []; closeupOpen = false" @after-leave="finishCloseup" />
</template>

<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { useMoonMotion } from "@/composables/useMoonMotion";
import CardRevealCloseup from "./CardRevealCloseup.vue";
import TarotFlipCard from "./TarotFlipCard.vue";
import { spreadSlotLayout } from "@/utils/tarotLayout";
import { orientationLabel } from "@/utils/tarotReading";

const props = defineProps({
  spread: { type: Object, required: true },
  cards: { type: Array, default: () => [] },
  filled: { type: Number, default: 0 },
  revealed: { type: Array, default: () => [] },
  interactive: { type: Boolean, default: false },
  flyFrom: { type: Object, default: null },
  // Every card is face up: light starts travelling along the constellation.
  complete: { type: Boolean, default: false },
});
const emit = defineEmits(["reveal"]);
const { reducedMotion } = useMoonMotion();
const compact = computed(() => !props.complete && !props.interactive);
const activeOrder = ref(null), closeupOpen = ref(false), closeupOrigin = ref(null);
const revealQueue = ref([]);

function openCloseup(order) {
  if (!props.interactive || !props.cards[order] || activeOrder.value !== null) return;
  closeupOrigin.value = slotCards[order]?.getBoundingClientRect();
  stopFlights();
  activeOrder.value = order;
  closeupOpen.value = true;
}
function finishCloseup() {
  // The final reveal advances the page and unmounts this board. Allow the film to finish first.
  const order = activeOrder.value;
  if (order === null) return;
  activeOrder.value = null;
  if (!props.revealed[order]) emit("reveal", order);
  const next = revealQueue.value.shift();
  if (next !== undefined) nextTick(() => openCloseup(next));
}
function revealNext() {
  const next = props.revealed.findIndex(value => !value);
  if (next >= 0) openCloseup(next);
}
function revealAll() {
  if (activeOrder.value !== null) return;
  const orders = props.revealed.flatMap((value, index) => value ? [] : [index]);
  const first = orders.shift();
  revealQueue.value = orders;
  if (first !== undefined) openCloseup(first);
}
defineExpose({ revealNext, revealAll });

const board = ref(null);
const width = ref(0);
const slotCards = [];
let observer = null;

const layout = computed(() => spreadSlotLayout(props.spread, Math.max(200, width.value || 560), compact.value));
const links = computed(() => {
  const byId = Object.fromEntries(layout.value.slots.map(slot => [slot.id, slot]));
  return (props.spread.links || []).map(([from, to]) => ({
    key: `${from}-${to}`,
    from: byId[from],
    to: byId[to],
    lit: byId[from].order < props.filled && byId[to].order < props.filled,
  }));
});

const flights = new Set();
function stopFlights() {
  for (const flight of flights) flight.cancel();
  flights.clear();
}
watch(reducedMotion, still => { if (still) stopFlights(); });

function flyIntoSlot(element, from, delay = 0) {
  if (!element?.animate || !from?.width || reducedMotion.value) return;
  const target = element.getBoundingClientRect();
  const dx = from.left + from.width / 2 - (target.left + target.width / 2);
  const dy = from.top + from.height / 2 - (target.top + target.height / 2);
  const scale = from.width / Math.max(1, target.width);
  const tilt = Math.sign(dx) * 5;
  const flight = element.animate([
    { transform: `translate(${dx}px, ${dy}px) scale(${scale}) rotate(${tilt}deg)`, opacity: .86 },
    { transform: `translate(${dx * .35}px, ${dy * .35 - 22}px) scale(${(scale + 1) / 2}) rotate(${-tilt / 2}deg)`, opacity: 1, offset: .55 },
    { transform: "none", opacity: 1 },
  ], { duration: 620, delay, fill: "backwards", easing: "cubic-bezier(.2,.8,.2,1)" });
  flights.add(flight);
  flight.onfinish = () => flights.delete(flight);
}

watch(() => props.filled, async (now, before) => {
  if (now <= before || !props.flyFrom) return;
  await nextTick();
  if (compact.value) flyIntoSlot(slotCards[now - 1], props.flyFrom);
});

// Snapshot unfinished flights before expanding the hand. A fast response can arrive
// before the last card has landed, in which case its current position is the origin.
watch(compact, async inHand => {
  if (inHand || reducedMotion.value || !board.value) return;
  const starts = slotCards.map(element => element?.getBoundingClientRect());
  stopFlights();
  await nextTick();
  if (!board.value || activeOrder.value !== null) return;
  starts.forEach((from, i) => flyIntoSlot(slotCards[i], from, 55 * i));
});

onMounted(() => {
  width.value = board.value.clientWidth;
  observer = new ResizeObserver(([entry]) => { width.value = Math.round(entry.contentRect.width); });
  observer.observe(board.value);
});
onBeforeUnmount(() => { observer?.disconnect(); stopFlights(); });
</script>

<style scoped>
.spread-board {
  position: relative;
  width: min(100%, 736px);
  margin: 0 auto;
}
.spread-single { width: min(100%, 520px); }
.spread-choice { width: min(100%, 900px); }
.constellation { position: absolute; left: 0; top: 0; width: 100%; height: calc(100% - 38px); overflow: visible; }
.constellation line {
  stroke: #e0be78;
  stroke-width: 1;
  stroke-dasharray: 3 6;
  opacity: .22;
  transition: opacity .6s ease;
}
.constellation line.lit { opacity: .75; stroke-dasharray: none; animation: line-shimmer 3.2s ease-in-out infinite; }
.constellation circle { fill: #e0be78; opacity: .3; }
.constellation circle.lit { opacity: .9; }
@keyframes line-shimmer { 50% { opacity: .4; } }
.constellation line.surge {
  stroke: #fff3cf;
  stroke-width: 2;
  stroke-linecap: round;
  stroke-dasharray: 6 26;
  opacity: .9;
  animation: surge-flow 2.4s linear infinite;
}
@keyframes surge-flow { to { stroke-dashoffset: -64; } }

.slot { position: absolute; }
.slot.shown { box-shadow: 0 0 36px color-mix(in srgb, var(--aura) 22%, transparent); }
.slot.current .slot-outline {
  border: 1px solid #ecc780bd; color: #f6ddaa;
  background: radial-gradient(circle, #e0be7824, #213049a1);
  animation: next-position 2.4s ease-in-out infinite;
}
@keyframes next-position { 50% { box-shadow: 0 0 16px #e0be784f, inset 0 0 12px #e0be7840; } }
.slot-outline {
  position: relative;
  z-index: 1;
  display: grid;
  place-items: center;
  width: 100%;
  height: 100%;
  box-sizing: border-box;
  border: 1px dashed #e0be7888;
  border-radius: 9px;
  background: radial-gradient(circle, #e0be7814, transparent 70%);
  color: #e0be78aa;
  font: 500 18px/1 "Moonlit Serif", serif;
}
.slot-card { position: relative; z-index: 1; width: 100%; height: 100%; }
.slot-label {
  position: absolute;
  left: 50%;
  top: calc(100% + 6px);
  width: max-content;
  max-width: calc(100% + 12px);
  transform: translateX(-50%);
  color: #e9d6a8;
  font-size: 12px;
  line-height: 1.35;
  text-align: center;
}
.slot-label em { white-space: nowrap; font-style: normal; color: #f6dc9c; }
.slot-label em::before { content: " · "; }
.slot-label em.reversed { color: #c8bcff; }

@media (max-width: 510px) {
  .slot-label { font-size: 11px; }
  .spread-choice .slot-label em { display: block; }
  .spread-choice .slot-label em::before { content: none; }
  .slot-outline { border-radius: 6px; font-size: 15px; }
}
</style>
