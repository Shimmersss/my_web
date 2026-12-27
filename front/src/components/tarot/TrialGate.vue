<template>
  <section class="trial-gate" aria-labelledby="gate-title">
    <header class="gate-title">
      <p class="tarot-eyebrow"><span></span> MOONLIT DIVINATION</p>
      <h1 id="gate-title">月下占卜</h1>
      <p class="gate-copy">想好一个问题，选一副牌阵。<br>从二十二张大阿卡纳中，亲手翻开你的牌。</p>
    </header>
    <div class="gate-actions">
      <div class="gate-buttons">
        <button class="tarot-button primary" type="button" :disabled="redeeming" @click="$emit('login')">
          登录后开始占卜
          <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.4"><path d="M2 12h19m-7-7 7 7-7 7"/></svg>
        </button>
        <button class="tarot-button quiet" type="button" @click="$emit('gallery')">浏览牌义</button>
      </div>
      <p class="gate-price">即时牌义免费，AI 深度解读可选，按次扣积分。</p>
      <details class="trial-code">
        <summary>我有内测邀请码</summary>
        <form @submit.prevent="$emit('redeem', code)">
          <label class="sr-only" for="tarot-trial-code">内测邀请码</label>
          <input id="tarot-trial-code" :disabled="redeeming" v-model.trim="code" autocomplete="off" spellcheck="false" placeholder="MM-…" />
          <button class="tarot-button quiet" :disabled="redeeming || !code">{{ redeeming ? "正在验证…" : "使用邀请码" }}</button>
        </form>
        <small>已停止发放新码，有效期内的旧码仍可兑换一次免费 AI 深度解读。</small>
        <p v-if="error" class="gate-error" role="alert">{{ error }}</p>
      </details>
    </div>
    <div class="gate-feature" aria-label="牌义预览">
      <div class="gate-dial">
        <AstrolabeSigil />
        <div class="gate-fan">
          <button v-for="{card, side} in cards" :key="card.variantId" class="gate-card" :class="'card-' + side" type="button"
            :aria-label="side ? '预览' + card.name : '查看' + card.name + '的牌义'"
            @click="side ? turn(side) : $emit('inspect', card)">
            <ThemedCardFace :compact="side !== 0" :theme="card" :alt="card.name + ' · ' + card.themeName" />
          </button>
        </div>
      </div>
      <div class="preview-caption">
        <button type="button" aria-label="预览上一张牌" @click="turn(-1)">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21 12H4m7-7-7 7 7 7"/></svg>
        </button>
        <button type="button" class="caption-text" aria-live="polite" @click="$emit('inspect', cards[1].card)">
          <b>{{ cards[1].card.name }}</b> · {{ cards[1].card.themeName }}
        </button>
        <button type="button" aria-label="预览下一张牌" @click="turn(1)">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 12h17m-7-7 7 7-7 7"/></svg>
        </button>
      </div>
    </div>
  </section>
</template>

<script setup>
import { computed, ref } from "vue";
import { moonlitVariantList, resolveTheme } from "@/data/tarotThemeLibrary";
import AstrolabeSigil from "./AstrolabeSigil.vue";
import ThemedCardFace from "./ThemedCardFace.vue";

defineProps({ redeeming: { type: Boolean, default: false }, error: { type: String, default: "" } });
defineEmits(["login", "redeem", "inspect", "gallery"]);
const code = ref("");
const featured = [[17,3], [18,5], [10,2], [2,5], [13,4], [9,3], [0,2], [21,5], [14,2]].map(([source,slot]) => {
  const picture = moonlitVariantList.find(c => Number(c.sourceId) === source && c.themeId === 'theme-0' + slot);
  return { ...resolveTheme(picture), name: picture.name, cardId: picture.cardId };
});
const index = ref(1);
function wrap(n) { return (n + featured.length) % featured.length; }
function turn(step) { index.value = wrap(index.value + step); }
const cards = computed(() => [-1,0,1].map(side => ({ side, card: featured[wrap(index.value + side)] })));
</script>

<style scoped>
.trial-gate {
  display: grid; grid-template-columns: .86fr 1.14fr; grid-template-rows: 1fr 1fr;
  gap: 30px clamp(36px,6vw,110px); align-items: center;
  width: min(1120px,100%); min-height: calc(100svh - var(--nav-space));
  margin: auto; padding: 36px 0 38px;
}
.gate-title, .gate-actions { position: relative; z-index: 1; text-shadow: 0 3px 14px #010611; }
.gate-title { align-self: end; }
.gate-actions { align-self: start; }
.gate-feature { grid-area: 1 / 2 / 3 / 3; min-width: 0; }
.gate-dial { position: relative; width: min(100%,65svh); min-width: min(100%,340px); margin: auto; aspect-ratio: 1; }
.gate-dial .astrolabe { opacity: .88; }
.gate-fan { position: absolute; inset: 0; perspective: 1000px; }
.gate-card {
  --angle: 0deg; --x: 0%; --y: -2%; --z: 0px; --yaw: 0deg;
  position: absolute; left: 32%; top: 23%; width: 36%; aspect-ratio: 2/3;
  border: 0; padding: 0; border-radius: 5%;
  box-shadow: 0 50px 60px #01051694,0 0 44px #ffda9226;
  background: #101d35;
  transform: translate3d(var(--x),var(--y),var(--z)) rotateZ(var(--angle)) rotateY(var(--yaw));
  transition: transform .8s var(--tarot-ease), filter .6s;
  animation: enter-gate-card 1.1s var(--tarot-ease) backwards;
}
.card--1 { --x: -71%; --angle: -20deg; --yaw: 12deg; }
.card-1 { --x: 71%; --angle: 20deg; --yaw: -12deg; }
.gate-card:not(.card-0) { --y: 8%; --z: -90px; filter: brightness(.8) saturate(.85); }
.gate-card:not(.card-0):hover, .gate-card:not(.card-0):focus-visible { --y: 2%; filter: none; }
.gate-card.card-0 { z-index: 2; box-shadow: 0 20px 42px #010611b8,0 0 42px #ffd78955; }
.card-0 :deep(.themed-face) { animation: breathe 6s ease-in-out infinite; }
@keyframes enter-gate-card { from { opacity: .15; transform: translate3d(0,20px,-70px) rotateZ(0deg) rotateY(0deg); } }
@keyframes breathe { 50% { transform: translateY(-7px); } }
.tarot-eyebrow { display: flex; align-items: center; gap: 14px; margin-bottom: 22px; font-size: 12px; letter-spacing: .3em; }
.tarot-eyebrow span { width: 42px; height: 1px; background: linear-gradient(90deg,#deb677,#deb67733); }
h1 { margin: 0; font: 500 clamp(46px, 5.4vw,82px)/1.3 var(--tarot-type); color: #fff3d1; letter-spacing: .11em; text-shadow: 0 3px 24px #d7a34a47; }
.gate-copy { margin: 24px 0 0; color: #e4e6ec; font: 500 clamp(15px,1.35vw,19px)/2 var(--tarot-type); }
.gate-buttons { display: flex; flex-wrap: wrap; gap: 12px; }
.gate-price, .trial-code { margin: 16px 0 0; color: #d5deed; font-size: 13px; }
.trial-code { margin-top: 24px; }
.trial-code summary { width: fit-content; color: var(--tarot-gold); }
.trial-code form { display: flex; gap: 9px; margin: 12px 0 8px; }
.trial-code input { flex: 1; min-width: 0; padding: 10px 12px; border: 1px solid #b8975c88; border-radius: 9px; background: #0b1124cc; color: #fff8e8; font: inherit; font-size: 16px; }
.trial-code small { color: #d1d8e6; font-size: 12px; line-height: 1.6; }
.gate-error { margin: 14px 0 0; color: #f2b9a8; }
.preview-caption { display: flex; justify-content: center; align-items: center; margin: 4px auto 0; }
.preview-caption button { display: grid; place-items: center; width: 44px; height: 44px; border: 0; color: var(--tarot-gold); background: transparent; }
.preview-caption button:hover { color: #fff8df; }
.preview-caption .caption-text { display: block; min-width: 170px; font: 500 15px/1.5 var(--tarot-type); letter-spacing: .09em; color: #ddd9d8; }
.preview-caption b { font-weight: 500; color: #ffe5b4; }
.preview-caption svg { width: 20px; height: 20px; fill: none; stroke: currentColor; stroke-width: 1.3; }
@media (max-width: 850px) {
  .trial-gate { grid-template-columns: minmax(0,1fr); grid-template-rows: auto; align-content: center; text-align: center; gap: 16px; padding-block: 34px; }
  .gate-feature { grid-area: 2 / 1; }
  .tarot-eyebrow { justify-content: center; font-size: 10px; margin-bottom: 10px; }
  .tarot-eyebrow span { display: none; }
  .gate-dial { width: min(93%, 40svh, 400px); min-width: min(90%,240px); }
  .gate-copy { margin: 10px 0 0; font-size: 14px; line-height: 1.7; }
  .trial-code summary, .trial-code form { margin-inline: auto; }
  .trial-code { margin: 12px 0 0; }
  .gate-actions { max-width: 100%; margin: auto; }
  .gate-buttons { justify-content: center; }
  .gate-price { font-size: 12px; margin: 12px 0 0; }
}
@media (max-width: 360px) {
  .trial-gate { padding-block: 22px; gap: 12px; }
  h1 { font-size: 36px; }
  .gate-copy { font-size: 13px; }
}
</style>
