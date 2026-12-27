<template>
  <section aria-label="章节与循环" class="chapters">
    <div class="toolbar">
      <strong>{{ chapters.length ? chapters.length + ' 个章节' : '片段循环' }}</strong>
      <button class="mark" :disabled="disabled" @click="$emit('mark')">{{ until != null ? '取消循环' : from == null ? '设为起点 A' : '设为终点 B' }}</button>
      <button v-if="from != null && until == null" @click="$emit('clear')">清除起点</button>
      <button class="close" aria-label="收起章节与循环" @click="$emit('close')"><CineIcon name="close"/></button>
    </div>
    <p role="status">
      <template v-if="until != null">循环中 · {{ elapsed(from) }} – {{ elapsed(until) }}。拖到区间外可退出。</template>
      <template v-else-if="from != null">起点 {{ elapsed(from) }} · 进度条拖到一秒后，或播放到想结束的位置，再设终点。</template>
      <template v-else>在当前画面标记起点和终点，反复播放这一段。也可按 R 依次标记、取消。</template>
    </p>
    <ol v-if="chapters.length">
      <li v-for="part of chapters" :key="part.start" :class="{ current: part === current }">
        <button class="jump" :disabled="disabled" :aria-current="part === current ? 'time' : undefined" @click="$emit('select',part.start)">
          <time>{{ elapsed(part.start) }}</time><span>{{ part.title }}</span>
        </button>
        <button :disabled="disabled || !validLoop(part.start, part.end, length)" class="loop"
          :aria-label="'循环章节' + part.title" :aria-pressed="part.start === from && part.end === until"
          @click="part.start === from && part.end === until ? $emit('clear') : $emit('repeat',part.start,part.end)">
          <CineIcon name="loop" :size="17"/><span>{{ part.start === from && part.end === until ? '停止' : '循环' }}</span>
        </button>
      </li>
    </ol>
  </section>
</template>

<script setup>
import CineIcon from './CineIcon.vue'
import { elapsed } from './catalogue'
import { validLoop } from './chapters'
defineProps({ chapters: Array, current: Object, length: Number, from: Number, until: Number, disabled: Boolean })
defineEmits(['mark','clear','select','repeat','close'])
</script>

<style scoped>
.chapters { background: #111e2e; color: #f7f2e7; padding: 14px 18px; max-height: min(34dvh, 300px); overflow: auto; }
.toolbar, li, button { display: flex; align-items: center; gap: 8px; }
.toolbar { flex-wrap: wrap; }
strong { font-size: 15px; font-weight: 550; margin-right: 10px; }
button { font-size: 13px; min-height: 36px; padding-inline: 10px; color: var(--light); border-radius: 9px; }
.mark { color: #14202d; background: #fde2b6; font-weight: 600; }
.close { margin-left: auto; color: white; }
button:disabled { opacity: .45; cursor: default; }
p { margin-top: 9px; font-size: 13px; color: var(--muted); line-height: 1.65; }
ol { margin-top: 12px; list-style: none; padding-left: 0; }
li { border-top: 1px solid #ffffff21; padding-block: 2px; }
.jump { flex: 1; text-align: left; min-width: 0; gap: 14px; color: #f6f7fa; }
.jump span { overflow-wrap: anywhere; }
time { color: var(--muted); font-size: 12px; font-variant-numeric: tabular-nums; }
.current :is(.jump, time) { color: var(--light); }
.loop { flex-shrink: 0; }
.loop[aria-pressed=true], .current { background: #ffffff0c; }
@media (hover:hover) {
  button:not(:disabled):not(.mark):hover { background: #ffffff16; }
  .mark:not(:disabled):hover { background: white; }
}
@media(max-width:620px) {
  .chapters { padding: 10px; max-height: 40dvh; }
  .toolbar { gap: 4px; }
  strong { font-size: 14px; margin-right: 4px; }
  button { padding-inline: 6px; gap: 4px; }
  .jump { gap: 9px; }
}
</style>
