<template>
  <NModal v-model:show="visible" @after-leave="$emit('close')" @after-enter="focusClose">
    <section class="tarot-deck-modal" role="dialog" aria-modal="true" aria-labelledby="deck-reader-title"
      :style="{ '--aura': theme.aura }">
      <header class="reader-tools">
        <div class="pager" v-if="total > 1">
          <button type="button" aria-label="上一张牌" @click="$emit('move',-1)">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 12H4m7-7-7 7 7 7"/></svg>
          </button>
          <span>{{ position + 1 }} / {{ total }}</span>
          <button type="button" aria-label="下一张牌" @click="$emit('move',1)">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12h16m-7-7 7 7-7 7"/></svg>
          </button>
        </div>
        <button v-if="!reducedMotion" type="button" class="replay" @click="art?.replay()"
          aria-label="重播牌面特效" title="重播牌面特效">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21 12a9 9 0 1 1-2-6M19 1v6h-6M10 8l6 4-6 4z"/></svg>
        </button>
        <button ref="close" class="reader-close" type="button" aria-label="关闭牌义" @click="visible = false">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg>
        </button>
      </header>
      <div class="reader-body">
        <div class="art-stage">
          <AstrolabeSigil />
          <div class="art" :key="theme.variantId">
            <ThemedCardFace ref="art" :theme="theme" :fallback-src="cardImage(card.cardId)"
              :alt="`${card.name} · ${theme.themeName} · ${orientationLabel(orientation)}`"
              :reversed="orientation === 'reversed'" />
          </div>
        </div>
        <div class="reader-info">
          <header aria-live="polite" aria-atomic="true">
            <p class="meta">{{ card.numeral }} · {{ card.nameEn }} · {{ card.correspondence }}</p>
            <h2 id="deck-reader-title">{{ card.name }}</h2>
          </header>
          <fieldset class="orientations">
            <legend>查看牌义方向</legend>
            <label v-for="side in ['upright','reversed']" :key="side" :class="side">
              <input type="radio" name="preview-orientation" :value="side" v-model="orientation" />
              {{ orientationLabel(side) }}
            </label>
          </fieldset>
          <div class="reader-meaning">
            <h3>{{ face.keywords.join(' · ') }}</h3>
            <p>{{ face.meaning }}</p>
            <p><strong>建议</strong>{{ face.advice }}</p>
          </div>
          <fieldset class="reader-themes">
            <legend>预览五种主题</legend>
            <label v-for="item in entry.themes" :key="item.variantId"
              :class="{ selected: item.themeId === themeId }" :style="{ '--color': item.aura }">
              <input type="radio" name="preview-theme" :value="item.themeId" v-model="themeId"
                :aria-label="item.family.label + ' · ' + item.themeName" />
              <img :src="item.cover" alt="" decoding="async" />
              <span>{{ item.family.label }}</span>
            </label>
          </fieldset>
          <div class="theme-meaning" aria-live="polite">
            <h3>{{ theme.themeName }}</h3>
            <p>{{ theme.meaning }}</p>
          </div>
        </div>
      </div>
    </section>
  </NModal>
</template>

<script setup>
import { computed, ref, watch } from "vue";
import { NModal } from "naive-ui";
import { useMoonMotion } from "@/composables/useMoonMotion";
import AstrolabeSigil from "@/components/tarot/AstrolabeSigil.vue";
import ThemedCardFace from "@/components/tarot/ThemedCardFace.vue";
import { cardImage, orientationLabel } from "@/utils/tarotReading";

const props = defineProps({
  entry: { type: Object, required: true },
  initialThemeId: { type: String, required: true },
  position: Number, total: Number,
});
defineEmits(["move", "close"]);

const { reducedMotion } = useMoonMotion();
const visible = ref(true), close = ref(null), art = ref(null);
const orientation = ref("upright"), themeId = ref(props.initialThemeId);
const card = computed(() => props.entry.card);
const face = computed(() => card.value[orientation.value]);
const theme = computed(() => props.entry.themes.find(item => item.themeId === themeId.value) || props.entry.themes[0]);
watch(() => props.entry, () => { themeId.value = props.initialThemeId; });
function focusClose() { close.value?.focus({ preventScroll: true }); }
</script>

<style scoped>
.tarot-deck-modal {
  --serif: "Moonlit Serif","Songti SC",serif;
  width: min(1000px,calc(100% - 40px)); margin: 20px auto; padding: 12px 24px 36px;
  min-width: 0; border: 1px solid #d6b47770; border-radius: 20px;
  color: #f3e7cf; background:
    radial-gradient(circle at 25% 48%,color-mix(in srgb,var(--aura) 12%,transparent),transparent 46%),
    linear-gradient(135deg, #0d1c35, #0c172a 70%);
  box-shadow: 0 20px 80px #020715cc;
}
.tarot-deck-modal, .tarot-deck-modal * { box-sizing: border-box; }
.tarot-deck-modal :is(p,h2,h3,fieldset) { margin: 0; }
.reader-tools, .pager { display: flex; align-items: center; }
.pager { gap: 8px; margin-left: 0; font: 15px/1 Georgia,serif; color: #ddc08b; }
.reader-tools button { display: grid; place-items: center; width: 44px; height: 44px; font-size: 18px; border: none; padding: 0; background: none; color: #eed199; cursor: pointer; }
.reader-tools button:hover { color: white; }
.reader-tools svg { width: 22px; height: 22px; stroke: currentColor; fill: none; stroke-width: 1.5; }
.replay, .reader-close { margin-left: auto; }
.replay + .reader-close { margin-left: 0; }
.reader-tools button:focus-visible, .reader-info label:has(:focus-visible) { outline: 2px solid #ffe5ae; outline-offset: 4px; }
.reader-body { display: grid; grid-template-columns: 1fr 1.25fr; align-items: center; gap: clamp(20px,4vw,56px); padding: 6px clamp(0px,2vw,20px) 0; }
.art-stage { position: relative; display: grid; place-items: center; }
.art-stage .astrolabe { position: absolute; opacity: .66; }
.art { width: min(78%,312px); aspect-ratio: 2/3; position: relative; animation: illuminate .45s cubic-bezier(.2,.65,.2,1) both; }
@keyframes illuminate { from { opacity: .4; transform: translateY(6px) rotate(-3deg); } }
.reader-info { display: grid; grid-template-columns: 1fr auto; align-items: center; gap: 16px; }
.reader-info h2 { margin-top: 4px; font: 500 36px/1.3 var(--serif); letter-spacing: .1em; }
.meta { color: #b5c3db; font-size: 13px; }
.reader-info fieldset { padding: 0; border: none; min-width: 0; display: flex; }
.reader-info input, .reader-info legend { position: absolute; width: 1px; height: 1px; clip-path: inset(50%); white-space: nowrap; overflow: hidden; }
.reader-info label { position: relative; cursor: pointer; color: #c9d0e4; }
.orientations label { display: grid; place-items: center; min-height: 40px; padding: 6px 15px; font-size: 14px; border: 1px solid #d3e6f933; }
.orientations label:first-of-type { border-radius: 7px 0 0 7px; }
.orientations label:last-of-type { border-radius: 0 7px 7px 0; }
.orientations label:has(:checked) { border-color: #e3c590; color: #ffd687; background: #fce2ad19; }
.orientations .reversed:has(:checked) { border-color: #c3b6ff; color: #d1c9ff; background: #c3b6ff19; }
.reader-meaning, .reader-themes, .theme-meaning { grid-column: 1/-1; }
.reader-info h3 { font: 500 17px/1.55 var(--serif); color: #efca85; }
.reader-meaning p, .theme-meaning p { margin-top: 7px; color: #d7dfec; font-size: 15px; line-height: 1.8; }
.reader-meaning strong { margin-right: 10px; font-weight: 500; color: #efca85; }
.reader-info .reader-themes { display: grid; grid-template-columns: repeat(5,minmax(0,1fr)); gap: 12px; padding-top: 17px; border-top: 1px solid #e7d5a94f; }
.reader-themes label { display: grid; gap: 6px; text-align: center; font-size: 13px; }
.reader-themes img { display: block; margin: auto; width: min(100%,68px); aspect-ratio: 2/3; border-radius: 5px; object-fit: cover; opacity: .7; transition: opacity .2s; }
.reader-themes label:is(:hover,.selected) img { opacity: 1; }
.reader-themes label.selected img { outline: 1px solid var(--color); outline-offset: 3px; }
.reader-themes label.selected { color: var(--color); }
.theme-meaning h3 { color: color-mix(in srgb,var(--aura),white 38%); }
.theme-meaning { min-height: 84px; }
@media(max-width: 790px) {
  .tarot-deck-modal { padding: 10px 18px 22px; width: min(calc(100% - 24px),540px); }
  .reader-body { grid-template-columns: minmax(0,1fr); gap: 22px; padding: 0; }
  .art-stage .astrolabe { max-width: 360px; }
  .art { width: min(50vw,240px); }
  .reader-info { gap: 12px 8px; }
  .reader-info h2 { font-size: 26px; }
  .reader-info h3 { font-size: 16px; }
  .reader-info .meta { font-size: 12px; }
  .reader-meaning p, .theme-meaning p { font-size: 14px; }
  .orientations label { padding: 4px 10px; }
  .reader-info .reader-themes { gap: 9px; }
}
@media(max-width: 370px) {
  .tarot-deck-modal { padding-inline: 12px; }
  .reader-info h2 { font-size: 23px; }
  .reader-info .meta { font-size: 11px; }
}
</style>
