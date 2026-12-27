<template>
  <div class="moonlit-card-artwork">
    <TarotHoloCard ref="art" :variant-id="card.variantId" :key="card.variantId" :src="card.image" :depth="depth"
      :priority="priority" :frame-sizes="frameSizes" @image-load="$emit('image-load', $event)"
      :alt="moonlitCardGroups[card.sourceId].name + ' · ' + shortTitle(card)"
      @depth-ready="$emit('depth-ready', $event)" @depth-error="$emit('depth-error', $event)" />
  </div>
</template>
<script setup>
import { ref } from 'vue'
import { moonlitCardGroups, shortTitle } from '@/data/moonlitDeck'
import TarotHoloCard from './TarotHoloCard.vue'
const art = ref(null)
defineExpose({ replay: () => art.value?.replay() })
defineProps({ card: { type: Object, required: true }, depth: String, priority:Boolean, frameSizes:String })
defineEmits(['depth-ready', 'depth-error', 'image-load'])
</script>
<style scoped>
.moonlit-card-artwork{width:100%;max-width:350px;aspect-ratio:2/3;margin:0 auto}
/* The cover includes the screenshot stage; fill the original card frame with only its artwork. */
.moonlit-card-artwork :deep(.tarot-art:not(.plate)){transform:translate3d(var(--art-offset-x),var(--art-offset-y),2px) scale(1.08)}
@media(prefers-reduced-motion:reduce){.moonlit-card-artwork :deep(.tarot-art:not(.plate)){transform:scale(1.08)}}
</style>
