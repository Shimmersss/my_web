<template>
  <button ref="tile" class="library-tile" type="button" :aria-label="label" @focus="reveal" @click="$emit('select', card)">
    <span class="moon-cover">
      <img v-if="nearby" :key="card.id" loading="lazy" sizes="auto, (max-width:535px) 44vw, 188px"
        :srcset="failed === card.id ? undefined : coverCandidates(card)" :src="card.image" alt=""
        decoding="async" fetchpriority="low" @error="failed = card.id" />
      <span v-if="marked" class="bookmark"><MoonGlyph name="save" solid /></span>
      <span v-if="copies" class="number">{{ copies }} 张</span>
    </span>
    <span class="tile-name"><small>{{ group.number }}</small>{{ group.name }}</span>
    <span v-if="subheading" class="tile-caption">{{ shortTitle(card) }}</span>
    <span v-else-if="mine" class="tile-caption">
      <span class="five-themes"><i v-for="theme in group.themes" :key="theme.id" :class="{ acquired: counts[theme.id] }"/></span>
      {{ collected }} / 5
    </span>
  </button>
</template>
<script setup>
import { computed, ref } from 'vue'
import { coverCandidates, shortTitle } from '@/data/moonlitDeck'
import { useNearby } from '@/composables/useNearby'
import MoonGlyph from '@/components/moon/MoonGlyph.vue'

const props = defineProps({
  group: { type: Object, required: true },
  card: { type: Object, required: true },
  counts: { type: Object, required: true },
  mine: Boolean, subheading: Boolean, marked: Boolean
})
defineEmits(['select'])
const tile = ref(null)
const failed = ref('')
const { nearby, reveal } = useNearby(tile)
const collected = computed(() => props.group.themes.filter(t => props.counts[t.id]).length)
const copies = computed(() => props.group.themes.reduce((amount, t) => amount + (props.counts[t.id] || 0), 0))
const label = computed(() => props.group.name + ' · ' + shortTitle(props.card) +
  (props.mine ? '，已收藏 ' + collected.value + ' 个主题，共 ' + copies.value + ' 张' : '，查看五个主题'))
</script>
<style scoped>
.library-tile { position:relative; display:flex; flex-direction:column; align-items:stretch; width:100%; min-width:0; gap:6px; }
.moon-cover { width:100%; border-color:#e1be806b; border-radius:9px; background:radial-gradient(ellipse at 50% 36%,#1d394a,#0b1f30); box-shadow:0 10px 22px #0005; transition:transform .42s var(--ease), box-shadow .4s; }
.moon-cover::after { content:''; position:absolute; inset:-30%; pointer-events:none; background:linear-gradient(110deg,transparent 40%,#fff4cd52,transparent 60%); transform:translateX(-100%); transition:transform .73s ease; }
.library-tile:is(:hover,:focus-visible) .moon-cover::after { transform:translateX(100%); }
.library-tile:is(:hover,:focus-visible) .moon-cover { transform:translateY(-6px); box-shadow:0 14px 35px #0008, 0 0 25px #d7b67722; border-color:var(--honey) }
.tile-name, .tile-caption, .five-themes { display:flex; align-items:center; justify-content:center; }
.tile-name { margin-top:8px; gap:7px; color:var(--ivory); font:500 clamp(17px,1.42vw,22px)/1.3 var(--type); letter-spacing:.05em; }
.tile-name small { color:var(--honey); font:12px/1 Georgia, serif; letter-spacing:.04em; }
.tile-caption { color:var(--cool); line-height:1.45; font-size:12px; gap:11px; }
.five-themes { gap:5px; }
.five-themes i { width:5px; height:5px; background:#ffffff35; transform:rotate(45deg); }
.five-themes .acquired { background:#ffe0a1; box-shadow:0 0 6px #ffcd835c; }
.bookmark, .number { position:absolute; background:#051320db; padding:3px 8px; font-size:12px; color:var(--ivory); }
.bookmark { top:-1px; right:8px; padding:5px 3px 3px; line-height:1; color:var(--honey); border-radius:0 0 3px 3px; }
.bookmark svg { width:15px; }
.number { bottom:6px; right:6px; border-radius:7px; }
@media(max-width:380px){ .tile-name { font-size:16px } }
</style>
