<template>
  <form class="spread-picker" @submit.prevent="$emit('next')">
    <blockquote>{{ question }}</blockquote>
    <fieldset>
      <legend class="sr-only">选择牌阵</legend>
      <div class="spread-options">
        <label v-for="(spread,index) in catalogue.spreads" :key="spread.id"
          class="spread-option" :class="[{ selected: spreadId === spread.id }, spread.id]"
          :style="{ '--slot': index }">
          <input type="radio" name="tarot-spread" :value="spread.id" :checked="spreadId === spread.id" @change="$emit('update:spreadId', spread.id)" />
          <span class="spread-diagram" aria-hidden="true">
            <svg viewBox="0 0 220 166" fill="none" stroke="currentColor" stroke-width=".7">
              <circle cx="110" cy="83" r="77" stroke-dasharray="1 4"/>
              <circle cx="110" cy="83" r="66"/>
              <ellipse cx="110" cy="83" rx="106" ry="41" transform="rotate(-23 110 83)"/>
              <path d="M18 101Q110 -48 202 101 M18 65Q110 214 202 65" opacity=".5"/>
              <path d="M13 80h194" stroke-dasharray="1 6"/>
              <path d="M37 112l2-6 2 6 5 2-5 2-2 6-2-6-5-2Z M181 49l2-7 2 7 6 2-6 2-2 7-2-7-6-2Z" fill="currentColor"/>
            </svg>
            <span v-for="(position, i) in spread.positions" :key="position.id" class="mini-card"
              :style="{ '--x': position.x + '%', '--y': position.y + '%', '--i': i, backgroundImage: CARD_BACK_URL }"></span>
          </span>
          <span class="spread-name">{{ spread.name }}<small>{{ spread.cardCount }} 张</small></span>
          <span class="spread-description">{{ captions[spread.id] }}</span>
          <span class="spread-positions">{{ sequences[spread.id] }}</span>
          <span class="selection-mark" aria-hidden="true"><svg viewBox="0 0 20 20"><path d="m4 10 4 4 8-8"/></svg></span>
        </label>
      </div>
    </fieldset>
    <div v-if="selected?.requiresOptions" class="option-fields">
      <label>选择一<input :value="optionA" :maxlength="catalogue.limits.optionMax" placeholder="留在现在的城市" @input="$emit('update:optionA', $event.target.value)" /></label>
      <label>选择二<input :value="optionB" :maxlength="catalogue.limits.optionMax" placeholder="去新的城市发展" @input="$emit('update:optionB', $event.target.value)" /></label>
    </div>
    <p v-if="problem" class="field-problem" role="alert">{{ problem }}</p>
    <div class="stage-actions centered">
      <button class="tarot-button quiet" type="button" @click="$emit('back')">修改问题</button>
      <button class="tarot-button primary" type="submit" :disabled="busy">
        {{ busy ? "正在准备牌…" : "开始洗牌" }}
        <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.4"><path d="M2 12h19m-7-7 7 7-7 7"/></svg>
      </button>
    </div>
  </form>
</template>

<script setup>
import { computed } from "vue";
import { CARD_BACK_URL } from "./cardBack";

const props = defineProps({
  catalogue: { type: Object, required: true },
  question: { type: String, default: "" },
  spreadId: { type: String, default: "" },
  optionA: { type: String, default: "" },
  optionB: { type: String, default: "" },
  problem: { type: String, default: "" },
  busy: { type: Boolean, default: false },
});
defineEmits(["update:spreadId", "update:optionA", "update:optionB", "next", "back"]);
const selected = computed(() => props.catalogue.spreads.find(spread => spread.id === props.spreadId));
const captions = {
  single: "聚焦眼前的一件事",
  triangle: "梳理一件事的来龙去脉",
  choice: "比较两个选择的不同走向",
};
const sequences = {
  single: "此刻的指引",
  triangle: "过去 · 现在 · 未来",
  choice: "自身状态 · 两条路径的现状与发展",
};
</script>

<style scoped>
.spread-picker { width: min(1020px,100%); margin: 0 auto; }
blockquote { margin: -6px auto 24px; width: min(690px,100%); color: #d9e4f4; font: 500 clamp(14px,1.25vw,18px)/1.7 var(--tarot-type); text-align: center; }
fieldset { margin: 0; padding: 0; border: 0; min-width: 0; }
.spread-options { display: grid; grid-template-columns: repeat(3, minmax(0,1fr)); gap: 18px; }
.spread-option {
  position: relative; cursor: pointer;
  display: grid; justify-items: center; align-content: start; gap: 9px;
  min-width: 0; padding: 28px 14px;
  border: 1px solid #d6e4fc33; border-radius: 14px;
  background: linear-gradient(155deg, #16294280, #09132bb8);
  animation: show-choice .65s var(--tarot-ease) calc(80ms * var(--slot)) backwards;
  transition: transform .35s var(--tarot-ease), border-color .35s, box-shadow .35s;
}
@keyframes show-choice { from { opacity: .15; transform: translateY(20px); } }
.spread-option:hover { border-color: #ffda8d88; transform: translateY(-3px); }
.spread-option.selected {
  border-color: #f1d397;
  background: radial-gradient(ellipse at 50% 28%, #b78c4b36, transparent 62%), linear-gradient(170deg, #19304bd9, #0f1832df);
  box-shadow: inset 0 0 38px #e9c3801a, 0 10px 28px #01091f55;
}
.selection-mark { position: absolute; top: 17px; right: 17px; width: 18px; height: 18px; border-radius: 50%; border: 1px solid #c9daec6b; }
.selection-mark svg { display: block; width: 100%; fill: none; stroke: transparent; stroke-width: 2; stroke-linejoin: round; stroke-linecap: round; }
.selected .selection-mark { border-color: #f5d08e; background: #f5d08e; }
.selected .selection-mark svg { stroke: #192742; }
.spread-option:has(:focus-visible) { outline: 2px solid #fff1cf; outline-offset: 4px; }
.spread-option input { position: absolute; z-index: 1; opacity: 0; margin: 0; width: 100%; height: 100%; inset: 0; cursor: pointer; }
.spread-diagram { position: relative; width: min(86%,232px, 29svh); aspect-ratio: 220/166; margin: 0 auto 16px; color: #9fb3cf8c; pointer-events: none; }
.spread-diagram svg { position: absolute; inset: 0; display: block; width: 100%; }
.selected .spread-diagram { color: #efd290bd; }
.mini-card {
  position: absolute; left: var(--x); top: var(--y); border-radius: 7%; transition: transform .45s var(--tarot-ease), box-shadow .4s;
  width: 27%; aspect-ratio: 2/3; background-color: #0c1329; background-size: cover; box-shadow: 0 8px 18px #050714c9;
  transform: translate(-50%,-50%) rotateY(-14deg) rotate(-5deg);
}
.mini-card:nth-child(odd) { transform: translate(-50%,-50%) rotateY(14deg) rotate(5deg); }
.single .mini-card { width: 34%; }
.triangle .mini-card { width: 24%; }
.choice .mini-card { width: 16%; }
.selected .mini-card {
  box-shadow: 0 0 0 1px #e8ca93a1, 0 0 22px #eaac484d, 0 5px 14px #050714dc;
  transform: translate(-50%,-50%);
  animation: orbit-lift 4.8s ease-in-out infinite calc(var(--i) * -1.2s);
}
@keyframes orbit-lift { 50% { translate: 0 -4px; } }
.spread-name { display: flex; align-items: baseline; gap: 10px; color: #fff1cc; font: 500 25px/1.5 var(--tarot-type); letter-spacing: .06em; }
.spread-name small { color: var(--tarot-gold); font: 500 12px system-ui, sans-serif; }
.spread-description { color: #d4ddeb; font-size: 14px; }
.spread-positions { color: #e5c996; text-align: center; font-size: 12px; }
.option-fields { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 16px; margin: 22px auto 0; max-width: 760px; }
.option-fields label { display: grid; grid-template-columns: auto minmax(0, 1fr); align-items: center; gap: 12px; color: #f8e0ae; font-size: 14px; }
.option-fields input { min-width: 0; padding: 12px 13px; border: 1px solid #dfbf836e; border-radius: 8px; background: #09152ccc; font: inherit; color: #fff3d8; font-size: 16px; }
.option-fields input::placeholder { color: #b4c0d2; }
.field-problem { margin: 14px 0 0; color: #ffbfaf; font-size: 14px; text-align: center; }
.stage-actions { margin-top: 30px; }
.stage-actions .primary { min-width: 180px; }
@media (max-width: 760px) {
  blockquote { margin-bottom: 18px; }
  .spread-options { grid-template-columns: minmax(0,1fr); gap: 10px; }
  .spread-option {
    grid-template-columns: minmax(82px,28%) minmax(0,1fr);
    grid-template-rows: auto auto auto;
    gap: 4px 16px; text-align: left; justify-items: start; align-content: center;
    padding: 16px;
  }
  .spread-diagram { grid-row: 1/4; width: 100%; max-width: 130px; margin: auto; }
  .selection-mark { top: 12px; right: 12px; width: 16px; height: 16px; }
  .spread-name { font-size: 19px; }
  .spread-description { font-size: 13px; }
  .spread-positions { text-align: left; }
  .option-fields { grid-template-columns: minmax(0,1fr); margin-top: 18px; gap: 10px; }
  .stage-actions { margin-top: 20px; }
  .stage-actions .primary { min-width: 0; flex: 1 1 120px; }
}
@media (max-width: 360px) {
  .spread-option { padding: 12px 10px; column-gap: 10px; }
  .spread-name { font-size: 17px; }
  .spread-positions { font-size: 11px; }
}
</style>
