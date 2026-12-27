<template>
  <section class="instant-reading" aria-labelledby="instant-reading-title">
    <header class="reading-header">
      <div>
        <p class="tarot-eyebrow">{{ reading.spread.name }} · {{ reading.topic.label }} · 即时牌义</p>
        <h3 id="instant-reading-title">{{ reading.question }}</h3>
      </div>
      <div class="reading-tools">
        <button class="tarot-text-button" type="button" :aria-expanded="showBoard" @click="$emit('toggle-board')">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 3h6v10H2zM16 3h6v10h-6zM9 11h6v10H9z"/></svg>
          {{ showBoard ? "收起牌阵" : "查看牌阵" }}
        </button>
        <button class="tarot-text-button" type="button" :disabled="busy || unconfirmed" @click="$emit('restart')">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 12a8 8 0 1 1-2-5M18 2v6h-6"/></svg>
          重新提问
        </button>
      </div>
    </header>

    <div v-if="multiple" class="reading-tabs" role="tablist" aria-label="按牌位阅读"
      :style="{ '--count': reading.cards.length }">
      <button v-for="(item,i) in reading.cards" :key="item.position.id" type="button" role="tab"
        :ref="el => (tabs[i] = el)" :id="`read-tab-${item.position.id}`" aria-controls="reading-panel"
        :aria-selected="active === i" :tabindex="active === i ? 0 : -1"
        :aria-label="`${item.position.label}，${item.card.name}，${item.orientationLabel}`"
        @keydown="navigate" @click="active = i">
        <small>{{ item.position.label }}</small>
        <small class="narrow-label">{{ item.position.label.replace("选择", "").replace(" · ", "·") }}</small>
        <span>{{ item.card.name }} <i :class="item.orientation">{{ item.orientationLabel }}</i></span>
      </button>
    </div>

    <article id="reading-panel" :role="multiple ? 'tabpanel' : undefined" :tabindex="multiple ? 0 : undefined"
      :aria-labelledby="multiple ? `read-tab-${current.position.id}` : 'card-name'"
      :style="{ '--aura': current.theme?.aura || '#e0be78' }">
      <figure class="reading-art">
        <AstrolabeSigil class="art-halo" />
        <div class="face" :key="current.position.id">
          <ThemedCardFace ref="art" :theme="current.theme" :fallback-src="current.image"
            :reversed="current.orientation === 'reversed'" :alt="`${current.card.name} · ${current.theme?.themeName || ''}${current.orientationLabel}牌面`" />
        </div>
        <figcaption v-if="current.theme">
          {{ current.theme.family.label }} · {{ current.theme.themeName }}
          <button v-if="!reducedMotion" class="tarot-text-button" type="button" @click="art?.replay()"
            aria-label="重播牌面特效" title="重播牌面特效">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21 12a9 9 0 1 1-2-6M19 1v6h-6M10 8l6 4-6 4z"/></svg>
          </button>
        </figcaption>
      </figure>
      <div class="reading-copy" :key="current.position.id">
        <p class="position"><b>{{ current.position.label }}</b>{{ current.position.meaning }}</p>
        <h4 id="card-name">{{ current.card.name }} <span :class="current.orientation">{{ current.orientationLabel }}</span></h4>
        <p class="correspondence">{{ current.card.numeral }} · {{ current.card.nameEn }} · {{ current.card.correspondence }}</p>
        <ul class="keywords" aria-label="关键词"><li v-for="word in current.keywords" :key="word">{{ word }}</li></ul>
        <p>{{ current.meaning }}</p>
        <p class="advice"><b>建议</b>{{ current.advice }}</p>
        <p class="theme-meaning" v-if="current.theme?.meaning"><b>主题寓意</b>{{ current.theme.meaning }}</p>
        <div class="position-nav" v-if="multiple">
          <button type="button" class="tarot-text-button" :disabled="active === 0" @click="select(active - 1)">← 上一张</button>
          <span aria-live="polite">第 {{ active + 1 }} 张 / 共 {{ reading.cards.length }} 张</span>
          <button type="button" class="tarot-text-button" :disabled="active + 1 === reading.cards.length" @click="select(active + 1)">下一张 →</button>
        </div>
      </div>
    </article>

    <div class="reading-summary">
      <p class="tone" :class="reading.tone.key"><b>{{ reading.tone.label }}</b>{{ reading.summary }}</p>
      <p v-if="reading.resonance" class="resonance" :style="{ '--aura': reading.resonance.family.aura }">
        <b>系列共鸣</b>{{ reading.resonance.text }}
      </p>
      <div v-if="reading.comparison" class="comparison">
        <article v-for="(side,index) in [reading.comparison.optionA, reading.comparison.optionB]" :key="index">
          <h4><span>选择{{ index === 0 ? '一' : '二' }}</span>{{ side.label }}</h4>
          <button v-for="(item,i) in [side.now,side.future]" :key="item.position.id" type="button" @click="select(item.order)">
            <b>{{ i === 0 ? '现状' : '发展' }}</b>
            <span>{{ item.card.name }} · {{ item.orientationLabel }} · {{ item.keywords.slice(0,2).join('、') }}</span>
            <span aria-hidden="true">↗</span>
          </button>
        </article>
      </div>
    </div>

    <section class="ai-cta" aria-labelledby="deep-reading-title">
      <div>
        <h4 id="deep-reading-title">AI 深度解读</h4>
        <p v-if="unconfirmed">请先核对上次提交结果，避免重复提交。</p>
        <p v-else-if="unavailable">暂时无法核对解读服务状态。即时牌义仍可阅读。</p>
        <p v-else-if="status.tarotAiEnabled">结合你的问题、牌位与正逆位生成完整报告，在占卜记录里保留 {{ status.retentionDays || 30 }} 天。</p>
        <p v-else>暂未开放。你仍可以查看所有即时牌义。</p>
      </div>
      <button type="button" class="tarot-button primary" :disabled="!status.tarotAiEnabled || busy || locked || unavailable || unconfirmed" @click="$emit('request-ai')">
        {{ unconfirmed ? "提交待确认" : locked ? "解读已提交" : unavailable ? "暂不可用" : busy ? "正在提交…" : !status.tarotAiEnabled ? '暂未开放' : trial ? "生成解读 · 内测免费" : `生成解读 · ${status.creditCost} 积分` }}
      </button>
    </section>
    <p class="tarot-disclaimer">{{ disclaimer }}</p>
  </section>
</template>

<script setup>
import { computed, nextTick, ref, watch } from "vue";
import { useMoonMotion } from "@/composables/useMoonMotion";
import ThemedCardFace from "./ThemedCardFace.vue";
import AstrolabeSigil from "./AstrolabeSigil.vue";

const props = defineProps({
  reading: { type: Object, required: true },
  status: { type: Object, required: true },
  disclaimer: { type: String, default: "" },
  trial: Boolean, busy: Boolean, locked: Boolean, showBoard: Boolean,
  unconfirmed: Boolean, unavailable: Boolean,
});
defineEmits(["request-ai", "restart", "toggle-board"]);

const active = ref(0), art = ref(null), tabs = [];
const { reducedMotion } = useMoonMotion();
const multiple = computed(() => props.reading.cards.length > 1);
const current = computed(() => props.reading.cards[active.value] || props.reading.cards[0]);
watch(() => props.reading, () => { active.value = 0; });

async function select(order) {
  if (order < 0 || order >= props.reading.cards.length) return;
  active.value = order;
  await nextTick();
  tabs[order]?.focus({ preventScroll: true });
  tabs[order]?.scrollIntoView({ block: "nearest", behavior: "instant" });
}

function navigate(event) {
  const count = props.reading.cards.length;
  const targets = {
    ArrowLeft: (active.value + count - 1) % count,
    ArrowRight: (active.value + 1) % count,
    Home: 0, End: count - 1,
  };
  if (!Object.hasOwn(targets, event.key)) return;
  event.preventDefault();
  select(targets[event.key]);
}
</script>

<style scoped>
.instant-reading { display: grid; gap: clamp(16px,2vw,26px); width: min(100%,1050px); margin: 0 auto; grid-template-columns: minmax(0,1fr); }
.instant-reading :is(p,h3,h4,figure,ul) { margin: 0; }
.reading-header, .ai-cta { display: flex; align-items: center; justify-content: space-between; gap: 24px; }
.reading-header h3 { margin-top: 6px; font: 500 clamp(22px,2vw,30px)/1.5 var(--tarot-type); text-wrap: pretty; }
.reading-tools { display: flex; align-items: center; gap: 20px; flex: 0 0 auto; }
.reading-tools svg { width: 17px; height: 17px; fill: none; stroke: currentColor; stroke-width: 1.5; }

.reading-tabs { display: grid; grid-template-columns: repeat(var(--count),minmax(0,1fr)); }
.reading-tabs button {
  position: relative; display: grid; justify-items: center; align-content: end; gap: 2px;
  padding: 12px 4px; background: transparent; border: none; border-bottom: 1px solid var(--tarot-line); color: #bdcce4;
  transition: background-color .23s, color .23s;
}
.reading-tabs button:hover { background: #bed9f50a; }
.reading-tabs button[aria-selected=true] {
  background: linear-gradient(0deg, #f6d2831c, transparent);
  color: #ffe5b6; border-color: #edcf95;
}
.reading-tabs button[aria-selected=true]::after {
  position: absolute; bottom: -4px; left: calc(50% - 3px); width: 7px; height: 7px; content: "";
  transform: rotate(45deg); background: #ffe0a4; box-shadow: 0 0 8px #f8d887;
}
.reading-tabs span { font: 500 17px/1.4 var(--tarot-type); }
.reading-tabs small, .reading-tabs i { font: 12px/1.45 system-ui,sans-serif; }
.reading-tabs .narrow-label { display: none; }
.reading-tabs i { opacity: .9; margin-left: 4px; }
.reading-tabs .reversed { color: #d4bcff; }
#reading-panel {
  display: grid; grid-template-columns: minmax(0,.88fr) minmax(0,1.25fr); gap: 5%;
  padding-block: 8px; align-items: center; scroll-margin-top: 14px;
}
#reading-panel:focus-visible { outline: 1px solid var(--aura); outline-offset: 4px; border-radius: 12px; }
.reading-art { position: relative; display: grid; justify-items: center; align-items: center; gap: 22px; }
.reading-art::before { position: absolute; content: ""; inset: 0; background: radial-gradient(ellipse, var(--aura), transparent 70%); opacity: .3; }
.reading-art .art-halo { position: absolute; width: 100%; color: var(--aura); opacity: .66; transform: translateY(-5%); }
.face { position: relative; width: min(72%,264px); aspect-ratio: 2/3; animation: slide-card .64s var(--tarot-ease) backwards; }
.reading-art figcaption { display: flex; align-items: center; color: color-mix(in srgb,var(--aura),white 42%); letter-spacing: .14em; font: 500 16px/1.55 var(--tarot-type); }
.reading-art figcaption button { width: 38px; height: 38px; margin-block: -7px; color: inherit; }
.reading-art figcaption svg { width: 17px; height: 17px; fill: none; stroke: currentColor; stroke-width: 1.5; }
@keyframes slide-card { from { transform: translateY(9px) rotate(-5deg); opacity: 0; } }
.reading-copy { display: grid; gap: 12px; color: #e1e7ed; font-size: 15px; line-height: 1.95; text-shadow: 0 1px 4px #041327; animation: reading-rise .55s var(--tarot-ease) backwards; }
@keyframes reading-rise { from { transform: translateY(12px); opacity: 0; } }
.reading-copy h4 { display: flex; align-items: center; gap: 20px; color: var(--tarot-ink); font: 500 clamp(30px,3vw,42px)/1.25 var(--tarot-type); letter-spacing: .08em; }
.reading-copy h4 span { padding: 3px 8px; border: 1px solid #eac88388; color: var(--tarot-gold); font: 13px/1.5 system-ui,sans-serif; border-radius: 4px; }
.reading-copy h4 .reversed { border-color: #c4b9fe77; color: #d1c6ff; }
.position, .correspondence, .position-nav { color: #c4d0e0; font-size: 13px; }
.position b, .reading-summary b, .advice b, .theme-meaning b { margin-right: 12px; color: var(--tarot-gold); font: 500 16px/1.5 var(--tarot-type); }
.correspondence { margin-top: -8px !important; letter-spacing: .05em; }
.keywords { display: flex; align-items: center; flex-wrap: wrap; gap: 7px; padding: 0; list-style: none; }
.keywords li { padding: 2px 10px; border: 1px solid #cfe6fa36; border-radius: 5px; background: #d9eaff0a; color: #e8dfce; font-size: 13px; }
.advice, .theme-meaning { color: #f5e4bf; }
.theme-meaning { color: #d6e2f8; font-size: 14px; }
.theme-meaning b, .resonance b { color: color-mix(in srgb,var(--aura),white 35%); }
.position-nav { display: flex; gap: 10px; align-items: center; justify-content: space-between; }
.position-nav button:disabled { opacity: .4; }
.reading-summary { display: grid; gap: 12px; padding-block: 18px; border-block: 1px solid #c9dbfa42; color: #d6dfeb; font-size: 14px; line-height: 1.85; }
.reading-summary .tone.inward b, .reading-summary .tone.tangled b { color: #d8c7ff; }
.comparison { display: grid; gap: 16px; grid-template-columns: repeat(2,minmax(0,1fr)); }
.comparison article { border-radius: 12px; padding: 14px 18px; background: #182d47b0; }
.comparison h4 { font: 500 18px/1.5 var(--tarot-type); margin-bottom: 6px; }
.comparison h4 span { margin-right: 10px; color: var(--tarot-gold); font: 13px/1.4 system-ui,sans-serif; }
.comparison button { display: flex; align-items: baseline; width: 100%; text-align: left; padding: 7px 0; border: none; background: none; }
.comparison button:hover { color: #fff5d4; }
.comparison button b { flex-shrink: 0; font-size: 14px; }
.comparison button span:last-child { margin-left: auto; color: var(--tarot-gold); }
.ai-cta h4 { font: 500 20px/1.5 var(--tarot-type); margin-bottom: 6px; }
.ai-cta p { color: #d3deee; font-size: 14px; }
.ai-cta button { flex: 0 0 auto; }
@media(max-width: 760px) {
  .reading-header, .ai-cta { flex-direction: column; align-items: stretch; gap: 8px; }
  .reading-header h3 { font-size: 20px; }
  .reading-tools { justify-content: space-between; }
  .reading-tabs button { padding: 8px 1px; }
  .reading-tabs span { font-size: 14px; }
  .reading-tabs small { display: none; }
  .reading-tabs .narrow-label { display: inline; font-size: 11px; }
  .reading-tabs i { display: block; margin: 3px 0 0; font-size: 11px; }
  #reading-panel { grid-template-columns: minmax(0,1fr); gap: 16px; padding-block: 4px; }
  .reading-art { gap: 10px; }
  .face { width: min(50vw,214px); }
  .reading-art .art-halo { width: min(80vw,342px); }
  .reading-art figcaption { font-size: 14px; }
  .reading-copy { font-size: 14px; gap: 10px; }
  .reading-copy h4 { font-size: 30px; }
  .position { font-size: 12px; }
  .comparison { grid-template-columns: 1fr; gap: 10px; }
  .comparison article { padding: 12px; }
  .ai-cta button { margin-top: 8px; }
}
@media(max-width: 370px) {
  .reading-tabs span { font-size: 13px; }
  .position-nav { font-size: 12px; }
}
</style>
