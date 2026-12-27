<template>
  <form class="question-orb" @submit.prevent="submit">
    <fieldset class="topic-field" aria-describedby="topic-hint">
      <legend class="sr-only">想问哪个方向？</legend>
      <div class="topic-dial" :style="{ '--course': topicIndex * 60 + 'deg' }">
        <div class="instrument" aria-hidden="true">
          <AstrolabeSigil />
          <span class="compass"></span>
          <CrystalOrb :topic-id="topicId" :charge="charge" />
        </div>
        <label v-for="(topic,i) in catalogue.topics" :key="topic.id" class="dial-topic" :class="{ selected: topicId === topic.id }"
          :style="{ '--left': positions[i].left, '--top': positions[i].top }">
          <input type="radio" name="tarot-topic" :value="topic.id" :checked="topicId === topic.id" @change="$emit('update:topicId', topic.id)" />
          <span class="sign">
            <svg viewBox="0 0 32 32" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round">
              <path :d="signs[topic.id]" />
            </svg>
          </span>
          <span class="dial-label">{{ topic.label }}</span>
        </label>
      </div>
    </fieldset>
    <div class="question-fields">
      <header>
        <p class="tarot-eyebrow">{{ selectedTopic.label }}</p>
        <h2 id="question-title">想问月光什么？</h2>
        <p id="topic-hint" class="topic-hint">{{ selectedTopic.hint }}</p>
      </header>
      <div>
        <label class="question-field">
          <span class="sr-only">写下你的问题</span>
          <textarea ref="editor" :value="question" rows="3" :maxlength="catalogue.limits.questionMax"
            :placeholder="'例如，' + (examples[0] || '我该如何看待眼前的变化？')"
            aria-describedby="question-meta" :aria-invalid="Boolean(problem)"
            @input="edit($event.target.value)" @keydown.ctrl.enter.prevent="submit" @keydown.meta.enter.prevent="submit"></textarea>
          <span class="field-length">{{ length }} / {{ catalogue.limits.questionMax }}</span>
        </label>
        <div class="field-meta" id="question-meta">
          <span>请勿填写联系方式或证件号</span>
          <button type="button" class="tip-toggle" aria-controls="oracle-tips" :aria-expanded="tipsOpen" @click="tipsOpen = !tipsOpen">
            {{ tipsOpen ? '收起建议' : '如何提问' }}
          </button>
        </div>
        <ul v-if="tipsOpen" id="oracle-tips"><li v-for="tip in catalogue.questionTips" :key="tip">{{ tip }}</li></ul>
        <p v-if="problem" class="field-problem" role="alert">{{ problem }}</p>
      </div>
      <button class="tarot-button primary" type="submit">
        选择牌阵
        <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.4"><path d="M2 12h19m-7-7 7 7-7 7"/></svg>
      </button>
      <section class="question-examples" aria-labelledby="question-examples-title">
        <div class="examples-heading">
          <h3 id="question-examples-title">提问灵感</h3>
          <button class="refresh-examples" type="button" @click="refreshExamples">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M20 4v6h-6M4 20v-6h6M4.3 9a8 8 0 0 1 15.4 0M4.3 15a8 8 0 0 0 15.4 0"/>
            </svg>
            换一组
          </button>
        </div>
        <div class="example-list" aria-live="polite" aria-relevant="additions text">
          <button v-for="(example,i) in examples" :key="example" type="button" :style="{ '--order': i }" @click="adopt(example)">
            <span>{{ example }}</span><span aria-hidden="true">↗</span>
          </button>
        </div>
      </section>
    </div>
  </form>
</template>

<script setup>
import { computed, nextTick, ref, watch } from "vue";
import CrystalOrb from "./CrystalOrb.vue";
import AstrolabeSigil from "./AstrolabeSigil.vue";
import { findTopic, recommendedQuestions } from "@/utils/tarotReading";

const props = defineProps({
  catalogue: { type: Object, required: true },
  question: { type: String, default: "" },
  topicId: { type: String, default: "" },
  problem: { type: String, default: "" },
});
const emit = defineEmits(["update:question", "update:topicId", "next"]);
const examples = ref([]), tipsOpen = ref(false), editor = ref(null);
const selectedTopic = computed(() => findTopic(props.catalogue, props.topicId));
const topicIndex = computed(() => props.catalogue.topics.indexOf(selectedTopic.value));
const positions = props.catalogue.topics.map((_,i) => ({
  left: 50 + 42 * Math.sin(i * Math.PI / 3) + '%',
  top: 50 - 42 * Math.cos(i * Math.PI / 3) + '%',
}));
const signs = {
  general: 'M16 2C17 12 20 15 30 16C20 17 17 20 16 30C15 20 12 17 2 16C12 15 15 12 16 2Z M16 11a5 5 0 1 1-.01 0M6 6l3 3m14 14 3 3M26 6l-3 3M9 23l-3 3',
  career: 'M6 25L24 7M14 7h10v10M5 13 15 3m4 24 8-8M6 18v7h7M16 17v6h-6',
  wealth: 'M3 12 10 5h12l7 7-13 16L3 12h26M16 28l-6-16 6-7 6 7-6 16',
  relations: 'M8 15a6 6 0 1 0 12 0a6 6 0 0 0-12 0M13 22a6 6 0 1 0 12 0a6 6 0 0 0-12 0M6 6l8 3m12-4-7 6M5 25l5-6M5 4a2 2 0 1 1-.01 0M27 2a2 2 0 1 1-.01 0M4 24a2 2 0 1 1-.01 0',
  romance: 'M16 27C9 22 3 17 3 11a7 7 0 0 1 13-3 7 7 0 0 1 13 3c0 6-6 11-13 16ZM16 10c1 4 2 5 6 6-4 1-5 2-6 6-1-4-2-5-6-6 4-1 5-2 6-6Z',
  growth: 'M16 29V15C15 8 10 5 4 5c0 7 4 11 12 11Zm0-5c0-8 4-13 12-14 0 7-4 12-12 14Zm0 6C12 20 8 19 4 19c1 5 5 8 12 8',
};
const length = computed(() => [...props.question.trim()].length);
const charge = computed(() => Math.min(1, length.value / 36));

function refreshExamples() { examples.value = recommendedQuestions(props.catalogue, props.topicId, examples.value); }
watch(() => props.topicId, () => { examples.value = recommendedQuestions(props.catalogue, props.topicId); }, { immediate: true });

function edit(value) { emit("update:question", value); }
async function adopt(value) {
  edit(value);
  await nextTick();
  editor.value?.focus();
  editor.value?.setSelectionRange(value.length, value.length);
}
async function submit(event) {
  if (event?.isComposing) return;
  emit("next");
  await nextTick();
  if (props.problem) editor.value?.focus();
}
</script>

<style scoped>
.question-orb {
  display: grid;
  grid-template-columns: minmax(0,1fr) minmax(360px, .95fr);
  align-items: center;
  margin: auto;
  width: min(100%,1110px);
  gap: clamp(28px, 6vw, 96px);
}
.topic-field { position: relative; min-width: 0; margin: 0; padding: 0; border: 0; }
.topic-dial { position: relative; width: min(100%, 556px, 66svh); min-width: min(100%, 380px); aspect-ratio: 1; margin: auto; }
.instrument { position: absolute; inset: 5%; pointer-events: none; }
.instrument .astrolabe { position: absolute; inset: 0; opacity: .87; }
.instrument .crystal-orb { position: absolute; inset: 15%; width: 70%; }
.compass { position: absolute; inset: 1%; transform: rotate(var(--course)); transition: transform 1s var(--tarot-ease); }
.compass::before { content: ""; position: absolute; inset: 0; border-radius: 50%; background: conic-gradient(transparent 335deg, #ffc76e30 355deg, #ffeeb5bb 360deg, transparent 360deg); mask-image: radial-gradient(circle, transparent 33%, #000 64%, transparent 67%); }
.compass::after { content: ""; position: absolute; inset: 13% 49.8% 74%; background: linear-gradient(transparent, #ffe7ba, transparent); box-shadow: 0 0 14px #e7b56c88; }
.dial-topic { position: absolute; left: var(--left); top: var(--top); transform: translate(-50%, -50%); min-width: 74px; display: grid; justify-items: center; cursor: pointer; }
.dial-topic input { position: absolute; z-index: 1; inset: 0; width: 100%; height: 100%; opacity: 0; margin: 0; cursor: pointer; }
.sign {
  width: clamp(40px, 4vw, 56px); aspect-ratio: 1;
  display: grid; place-items: center;
  color: #f1d8a3;
  border-radius: 50%; border: 1px solid #e6c68d9c;
  background: radial-gradient(circle at 50% 0%, #283951, #0d1932 80%);
  box-shadow: 0 0 0 4px #132139eb, 0 0 0 5px #e3c9914d, 0 2px 14px #010716ae;
  transition: .4s var(--tarot-ease);
  transition-property: color, box-shadow, transform;
}
.sign svg { width: 56%; }
.dial-topic:hover .sign { transform: translateY(-2px); color: #fff5d4; }
.dial-topic.selected .sign { color: #342317; background: radial-gradient(circle at 50% 12%, #ffefc8, #e6b675 95%); box-shadow: 0 0 0 4px #14203c, 0 0 0 5px #f4e2b4, 0 0 26px #ffce7e8f; }
.dial-topic input:focus-visible + .sign { outline: 2px solid #fff4c7; outline-offset: 8px; }
.dial-label { margin-top: 9px; min-width: 4em; text-align: center; white-space: nowrap; font: 500 clamp(13px,1.1vw,16px)/1.5 var(--tarot-type); text-shadow: 0 1px 5px #06142b, 0 1px 2px #06142b,0 0 12px #06142b; }
.selected .dial-label { color: #ffdc96; }

.question-fields { display: grid; gap: clamp(14px, 2.1svh, 24px); min-width: 0; text-shadow: 0 2px 5px #07122f; }
.tarot-eyebrow { color: #f8d79c; font-size: 13px; letter-spacing: .3em; }
h2 { margin: 0; color: var(--tarot-ink); font: 500 clamp(26px, 2.8vw, 40px)/1.4 var(--tarot-type); letter-spacing: .08em; }
.topic-hint { margin: 8px 0 0; color: var(--tarot-muted); font-size: 14px; }
.question-field { position: relative; display: grid; min-width: 0; }
textarea {
  display: block; width: 100%; box-sizing: border-box; min-height: 98px;
  padding: 14px 17px 30px; border: 1px solid #f4d99d70; border-radius: 10px; resize: vertical;
  background: linear-gradient(140deg, #0a192fcd, #091325bc);
  box-shadow: 0 10px 32px #03081b1a; color: #fff4d5;
  font-size: 16px; font-weight: 400; line-height: 1.65;
}
textarea::placeholder { color: #afbdd1; }
textarea:focus-visible { outline: 0; border-color: #efcd92; box-shadow: 0 0 12px #efce9122; }
.field-length { position: absolute; bottom: 9px; right: 18px; color: #b5c4d5; font: 12px/1 system-ui; font-variant-numeric: tabular-nums; pointer-events: none; }
.field-meta, .examples-heading { display: flex; justify-content: space-between; align-items: center; gap: 12px; }
.field-meta { font-size: 12px; color: var(--tarot-muted); margin-top: 6px; }
.tip-toggle, .refresh-examples { align-items: center; gap: 6px; border: 0; display: inline-flex; background: transparent; color: var(--tarot-gold); padding: 3px 0; font: inherit; font-size: 13px; }
.refresh-examples svg { width: 16px; }
.tip-toggle:hover, .refresh-examples:hover { color: #fff4d5; }
#oracle-tips { margin: 8px 0 0; padding: 12px 22px 12px 30px; background: #0c1837bd; line-height: 1.9; border-radius: 8px; color: #d5deee; font-size: 13px; }
.field-problem { margin: 8px 0 0; color: #ffc4af; font-size: 14px; }
.example-list { display: grid; }
.examples-heading { margin: 4px 0; }
h3 { color: #f8e8c8; margin: 0; font-size: 14px; font-weight: 500; }
.example-list button {
  display: flex; justify-content: space-between; align-items: center; gap: 12px;
  min-height: 40px; text-align: left; padding: 9px 0; color: #d3ddeb;
  border: 0; border-bottom: 1px solid #becde82b; background: none;
  font: inherit; font-size: 13px; line-height: 1.55; text-shadow: inherit;
  animation: example-in .38s var(--tarot-ease) calc(var(--order) * 45ms) backwards;
}
.example-list button span:last-child { flex-shrink: 0; color: #edcf95; }
.example-list button:hover { color: #ffebbf; }
@keyframes example-in { from { opacity: .15; transform: translateY(4px); } }
@media (max-width: 820px) {
  .question-orb { grid-template-columns: minmax(0,1fr); gap: 16px; max-width: 540px; }
  .topic-dial { width: min(100%, 334px, 37svh); min-width: min(100%,258px); }
  .sign { width: 34px; }
  .dial-label { margin-top: 7px; font-size: 12px; }
  .dial-topic { min-width: 58px; }
  .question-fields { gap: 12px; }
  header { display: flex; flex-wrap: wrap; gap: 6px 12px; align-items: baseline; }
  .tarot-eyebrow { font-size: 12px; margin-bottom: 0; order: 1; }
  h2 { font-size: 23px; }
  .topic-hint { width: 100%; font-size: 13px; margin: 0; order: 2; }
  textarea { height: 98px; padding: 11px 14px 25px; }
  .field-meta { gap: 6px; margin-top: 3px; }
  .tip-toggle, .refresh-examples { min-height: 33px; }
  .example-list button { min-height: 44px; }
}
@media (max-width: 360px) {
  h2 { font-size: 21px; }
  .question-orb { gap: 12px; }
}
</style>
