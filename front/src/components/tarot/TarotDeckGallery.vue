<template>
  <section class="deck-gallery" aria-labelledby="tarot-deck-title">
    <header class="deck-gallery-heading">
      <div>
        <p class="tarot-eyebrow">MAJOR ARCANA · 22</p>
        <h2 id="tarot-deck-title">牌义图鉴</h2>
        <p>二十二张大阿卡纳，五组主题。点开一张牌，读它的正位与逆位。</p>
      </div>
      <label class="search">
        <span class="sr-only">按牌名、主题名或关键词搜索</span>
        <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/></svg>
        <input type="search" v-model="query" placeholder="牌名、主题名或关键词" maxlength="64" />
      </label>
    </header>

    <div class="deck-toolbar">
      <fieldset class="deck-groups">
        <legend class="sr-only">图鉴封面系列</legend>
        <label v-for="family in THEME_FAMILIES" :key="family.themeId" :class="{ chosen: series === family.themeId }"
          :style="{ '--aura': family.aura }">
          <input type="radio" name="deck-group" class="sr-only" v-model="series" :value="family.themeId" />
          {{ family.label }}
        </label>
      </fieldset>
      <p role="status">{{ search ? `找到 ${results.length} 张牌` : "共 110 款主题" }}</p>
    </div>

    <div v-if="results.length" class="deck-grid">
      <button v-for="{ card, theme } in results" :key="card.cardId"
        type="button" class="deck-card" :aria-label="`查看${card.name} · ${theme.themeName}的正逆位牌义`"
        @click="inspect(card, theme)">
        <span class="deck-card-art">
          <ThemedCardFace compact :theme="theme" :fallback-src="cardImage(card.cardId)" :alt="card.name + ' · ' + theme.themeName" />
        </span>
        <strong><i>{{ card.numeral }}</i>{{ card.name }}</strong>
        <small>{{ theme.family.label }} · {{ theme.themeName }}</small>
      </button>
    </div>
    <div v-else class="no-results">
      <p>没有找到相关牌义。</p>
      <button type="button" class="tarot-button quiet" @click="query = ''">查看全部</button>
    </div>
    <DeckCardReader v-if="selected" :entry="selected" :initial-theme-id="initialThemeId"
      :position="position" :total="results.length" @move="step" @close="selected = null" />
  </section>
</template>

<script setup>
import { computed, ref } from "vue";
import DeckCardReader from "@/components/divination/DeckCardReader.vue";
import ThemedCardFace from "./ThemedCardFace.vue";
import { cardImage } from "@/utils/tarotReading";
import { resolveTheme } from "@/data/tarotThemeLibrary";
import { THEME_FAMILIES } from "@/utils/tarotThemes";

const props = defineProps({ catalogue: { type: Object, required: true }, initialCard: Object });
const query = ref(""), series = ref(props.initialCard?.themeId || THEME_FAMILIES[0].themeId);
const entries = props.catalogue.cards.map(card => ({
  card,
  themes: THEME_FAMILIES.map(family => resolveTheme({ cardId: card.cardId, themeId: family.themeId })),
  searchText: [
    card.numeral, card.name, card.nameEn, card.correspondence,
    ...card.upright.keywords, ...card.reversed.keywords,
  ].join(" ").toLowerCase(),
}));
const search = computed(() => query.value.trim().toLowerCase());
const results = computed(() => entries.flatMap(({ card, themes, searchText }) => {
  // Theme searches can land directly on an image in another series.
  const options = searchText.includes(search.value) ? themes
    : themes.filter(theme => (theme.themeName + theme.family.label).includes(search.value));
  const theme = options.find(option => option.themeId === series.value) || options[0];
  return theme ? [{ card, theme }] : [];
}));

const selected = ref(entries.find(entry => entry.card.cardId === props.initialCard?.cardId) || null);
const initialThemeId = ref(series.value);
const position = computed(() => results.value.findIndex(({ card }) => card.cardId === selected.value?.card.cardId));

function inspect(card, theme) {
  initialThemeId.value = theme.themeId;
  selected.value = entries.find(entry => entry.card === card);
}
function step(direction) {
  const list = results.value;
  const next = list[(position.value + direction + list.length) % list.length];
  if (next) inspect(next.card, next.theme);
}
</script>

<style scoped>
.deck-gallery { margin: 12px auto 64px; width: min(100%,1140px); }
.deck-gallery-heading, .deck-toolbar { display: flex; align-items: center; justify-content: space-between; gap: 16px; }
.deck-gallery-heading h2 { margin: 0; font: 500 clamp(29px,3vw,42px)/1.35 var(--tarot-type); letter-spacing: .1em; }
.deck-gallery-heading p:last-child { margin: 8px 0 0; font-size: 14px; color: #c9d8eb; }
.search { display: flex; flex: 0 0 min(34%,330px); align-items: center; gap: 10px; border-bottom: 1px solid #dcbf8799; padding: 10px 4px; }
.search:focus-within { border-bottom-color: #ffe1a7; }
.search svg { width: 20px; height: 20px; stroke: #ffe1a7; stroke-width: 1.6; fill: none; flex-shrink: 0; }
.search input { width: 100%; min-width: 0; border: none; background: transparent; color: #f2ead9; padding: 0; font-size: 16px; }
.search input::placeholder { color: #c1cce0; font-size: 14px; }
.deck-toolbar { margin-top: 16px; border-bottom: 1px solid var(--tarot-line); }
.deck-groups { display: flex; margin: 0; padding: 0; min-width: 0; border: none; }
.deck-groups label { position: relative; padding: 14px clamp(12px,2vw,32px); cursor: pointer; color: #c6d2e7; font: 500 16px/1.4 var(--tarot-type); }
.deck-groups label:has(:focus-visible) { outline: 2px solid #ffe1a7; outline-offset: 2px; }
.deck-groups label:is(.chosen,:hover) { color: var(--aura); }
.deck-groups label.chosen { background: linear-gradient(0deg,color-mix(in srgb,var(--aura) 13%,transparent),transparent); box-shadow: 0 1px 0 var(--aura); }
.deck-groups label.chosen::after {
  position: absolute; content: ""; width: 7px; height: 7px; transform: rotate(45deg); left: calc(50% - 3px); bottom: -4px;
  background-color: var(--aura); box-shadow: 0 0 12px var(--aura);
}
.deck-toolbar p { margin: 0; font-size: 13px; color: var(--tarot-muted); }
.deck-grid { display: grid; grid-template-columns: repeat(6,minmax(0,1fr)); gap: 32px 24px; margin-top: 28px; }
.deck-card { min-width: 0; border: none; background: transparent; padding: 0; color: #f5e8c8; }
.deck-card-art { position: relative; display: block; aspect-ratio: 2/3; transition: transform .35s var(--tarot-ease); pointer-events: none; }
@media(hover:hover) {
  .deck-card:hover .deck-card-art { transform: translateY(-6px) rotate(-2deg); }
  .deck-card:hover strong { color: #ffe49d; }
}
.deck-card > strong, .deck-card > small { display: block; text-align: center; text-shadow: 0 1px 4px #071323; }
.deck-card > strong { margin: 13px 0 3px; font: 500 18px/1.4 var(--tarot-type); }
.deck-card > strong i { margin-right: 8px; font: 14px Georgia,serif; color: var(--tarot-gold); }
.deck-card > small { font-size: 12px; color: #c4cde0; }
.no-results { text-align: center; margin: 72px auto; }
@media(max-width: 1024px) { .deck-grid { grid-template-columns: repeat(5,minmax(0,1fr)); } }
@media(max-width: 810px) {
  .deck-grid { grid-template-columns: repeat(4,minmax(0,1fr)); gap: 20px 16px; }
  .deck-gallery-heading { flex-direction: column; align-items: stretch; gap: 6px; }
  .search { flex-basis: auto; }
  .deck-gallery-heading p:last-child { font-size: 13px; }
}
@media(max-width: 620px) {
  .deck-grid { grid-template-columns: repeat(3,minmax(0,1fr)); gap: 22px 14px; margin-top: 20px; }
  .deck-toolbar { margin-top: 6px; }
  .deck-toolbar p { font-size: 11px; }
  .deck-groups label { font-size: 14px; padding: 12px 9px; }
  .deck-card > strong { font-size: 15px; margin-top: 8px; }
  .deck-card > strong i { font-size: 12px; margin-right: 4px; }
  .deck-card > small { font-size: 11px; }
}
@media(max-width: 370px) {
  .deck-groups label { padding-inline: 6px; }
  .deck-grid { gap: 18px 10px; }
}
</style>
