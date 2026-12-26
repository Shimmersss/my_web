<template>
  <div class="daily-tarot-content">
    <MoonlitCardArtwork v-if="variant" :card="variant" />
    <div>
      <p class="daily-tarot-kicker">{{ card.date }} · 今日牌</p>
      <h3>{{ card.name }}<template v-if="variant?.themeName"> · {{ variant.themeName }}</template></h3>
      <p>{{ card.dailyGuidanceZh }}</p>
      <small>牌面仅供自我观察，不作预测或确定性结论。</small>
    </div>
  </div>
</template>
<script setup>
import { computed } from 'vue'
import MoonlitCardArtwork from '@/components/matchmaking/MoonlitCardArtwork.vue'
import { cardForResult } from '@/data/moonlitCollectionDemo'

const props = defineProps({ card: { type: Object, required: true } })
const variant = computed(() => cardForResult(props.card))
</script>
<style scoped>
.daily-tarot-content { display: grid; grid-template-columns: minmax(150px, .95fr) 1fr; gap: 28px; align-items: center; }
.daily-tarot-kicker { margin-bottom: 10px; color: var(--desk-accent); font-size: 13px; font-weight: 600; letter-spacing: .06em; }
h3 { margin-bottom: 12px; color: var(--desk-text); font: 500 26px/1.4 var(--station-serif); }
p:not(.daily-tarot-kicker), small { color: var(--desk-muted); line-height: 1.85; }
small { display: block; margin-top: 12px; }
@media (max-width: 560px) {
  .daily-tarot-content { grid-template-columns: 1fr; gap: 16px; }
  .moonlit-card-artwork { max-width: min(210px, 58vw); margin: 0 auto; }
  h3 { font-size: 22px; }
}
</style>
