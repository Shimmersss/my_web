<template>
  <details v-if="index.groups.length" class="season-summary">
    <summary>
      <span>{{ index.groups.length }} 季 · 已识别 {{ index.marks.size }} 集</span>
      <span v-if="index.missing" class="flag">缺号 {{ index.missing }}</span>
      <span v-if="index.repeated" class="flag">重号 {{ index.repeated }}</span>
      <span v-if="index.unknown.length">未识别 {{ index.unknown.length }}</span>
      <CineIcon name="more" :size="15" />
    </summary>
    <div class="details">
      <p class="cine-caption">{{ importing ? '本批和已入库的分集一起核对。' : '只按分集标题识别，不改变播放顺序。' }}缺号只统计每季第 1 集到已识别的最大集号。
        <template v-if="index.implicit">EP01、第一话等未标季号的分集按第 1 季计算。</template>
      </p>
      <ul>
        <li v-for="group in index.groups" :key="group.value">
          <strong>{{ group.label }} · {{ group.items.length }} 集</strong>
          <span v-if="group.gaps.length">缺号 {{ group.gaps.join('、') }}</span>
          <span v-if="group.duplicates.length">重号 {{ group.duplicates.join('、') }}</span>
          <span v-if="!group.gaps.length && !group.duplicates.length">编号连续</span>
        </li>
      </ul>
    </div>
  </details>
</template>

<script setup>
import CineIcon from './CineIcon.vue'
defineProps({ index: { type: Object, required: true }, importing: Boolean })
</script>

<style scoped>
.season-summary { border-radius: 12px; background: var(--desk-soft); margin-block: 8px 14px; }
summary, li { display: flex; flex-wrap: wrap; align-items: center; gap: 5px 12px; font-size: 13px; }
summary { padding: 10px 13px; min-height: 44px; cursor: pointer; list-style: none; color: var(--desk-muted); }
summary::-webkit-details-marker { display: none; }
summary:focus-visible { outline: 2px solid var(--desk-accent); outline-offset: 3px; border-radius: inherit; }
summary > :first-child { color: var(--desk-text); font-size: 14px; font-weight: 550; }
summary > :last-child { margin-left: auto; }
details[open] summary > :last-child { transform: rotate(180deg); }
.flag { color: var(--desk-accent); font-weight: 550; }
.details { padding: 0 13px 6px; }
li { padding-block: 8px; border-top: 1px solid var(--desk-border); margin-top: 6px; }
li span { overflow-wrap: anywhere; min-width: 0; color: var(--desk-muted); }
</style>
