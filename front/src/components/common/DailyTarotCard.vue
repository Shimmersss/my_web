<template>
  <div class="daily-tarot-content">
    <MoonlitCardArtwork v-if="variant" :card="variant" />
    <div class="details">
      <p class="daily-tarot-kicker">{{ card.date }} · 今日牌</p>
      <h3>{{ card.name }}<template v-if="variant?.themeName"> · {{ variant.themeName }}</template></h3>
      <p>{{ card.dailyGuidanceZh }}</p>
      <small>牌面仅供自我观察，不作预测或确定性结论。</small>
    </div>
    <StationTicket v-if="card.date" :day="card.date" :card="card" save />
  </div>
</template>
<script setup>
import { computed } from 'vue'
import StationTicket from './StationTicket.vue'
import MoonlitCardArtwork from '@/components/matchmaking/MoonlitCardArtwork.vue'
import { cardForResult } from '@/data/moonlitCollectionDemo'

const props = defineProps({ card: { type: Object, required: true } })
const variant = computed(() => cardForResult(props.card))
</script>
<style scoped>
.daily-tarot-content {
  display: grid; grid-template-columns: minmax(150px, .78fr) minmax(0, 1fr);
  gap: 18px 26px; align-items: center;
}
.moonlit-card-artwork { grid-row: span 2; }
.details { align-self: end; }
.ticket { align-self: start; }
.daily-tarot-kicker { margin-bottom: 10px; color: var(--desk-accent); font-size: 13px; font-weight: 600; letter-spacing: .06em; }
h3 { margin-bottom: 12px; color: var(--desk-text); font: 500 26px/1.4 var(--station-serif); }
p:not(.daily-tarot-kicker), small { color: var(--desk-muted); line-height: 1.85; }
small { display: block; margin-top: 12px; }
@media (max-width: 560px) {
  .daily-tarot-content { grid-template-columns: 1fr; gap: 14px; }
  .moonlit-card-artwork { max-width: min(210px, 50vw, 23dvh); margin: 0 auto; grid-row: auto; }
  .daily-tarot-kicker { margin-bottom: 4px; }
  h3 { font-size: 21px; margin-bottom: 6px; }
  small { margin-top: 7px; }
  p:not(.daily-tarot-kicker), small { line-height: 1.6; }
}
@media (prefers-reduced-motion: no-preference) {
  .moonlit-card-artwork { animation: unfold .75s var(--desk-ease) both; }
  @keyframes unfold {
    from { transform: perspective(850px) translateY(13px) rotateY(-24deg) rotateZ(-3deg); opacity: .3; }
  }
}
@media (max-width: 560px) and (max-height: 660px) {
  .daily-tarot-content { gap: 9px; }
  .daily-tarot-kicker { font-size: 12px; }
  p:not(.daily-tarot-kicker) { font-size: 14px; }
}
@media (max-height: 545px) and (min-width: 561px) {
  .daily-tarot-content { grid-template-columns: clamp(118px, 65dvh - 63px, 226px) minmax(0, 1fr); gap: 8px 20px; }
  .daily-tarot-kicker { margin-bottom: 4px; }
  h3 { margin-bottom: 5px; font-size: 20px; }
  p:not(.daily-tarot-kicker), small { line-height: 1.55; }
  small { margin-top: 6px; }
  .ticket { display: flex; gap: 10px; align-items: center; }
  .ticket :deep(.stock) { flex: 1; max-width: 260px; }
  .ticket :deep(a) { margin-top: 0; font-size: 13px; }
}
</style>
