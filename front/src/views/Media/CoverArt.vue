<template>
  <div class="sleeve">
    <StockArt v-if="!ready" :seed="series.id" :title="plain ? '' : series.title"
      :caption="plain ? '' : kindTitle(series.kind) + '  /  ' + pad(series.episodes.length)" />
    <img v-if="url && !failed" :key="url" :src="url" alt="" loading="lazy" decoding="async"
      :class="{ ready }" @error="failed = true" @load="ready = true" />
  </div>
</template>

<script setup>
import { computed, ref, watch } from 'vue'
import { localResource, kindTitle, pad } from './catalogue'
import StockArt from './StockArt.vue'

const props = defineProps({ plain: Boolean, series: { type: Object, required: true } })
const failed = ref(false)
const ready = ref(false)
const url = computed(() => localResource(props.series.coverUrl))
watch(url, () => { failed.value = false; ready.value = false })
</script>

<style scoped>
.sleeve, img { width: 100%; height: 100%; overflow: hidden; }
.sleeve { display: grid; grid-template: "art" 100% / 100%; }
.sleeve > * { grid-area: art; }
img { object-fit: cover; opacity: 0; }
img.ready { opacity: 1; }
</style>
