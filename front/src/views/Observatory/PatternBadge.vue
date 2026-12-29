<template>
  <svg viewBox="-1 -1 2 2" aria-hidden="true">
    <polyline v-for="(path, i) in tour.paths" :key="i" :points="line(path)" fill="none"
      stroke="currentColor" opacity=".66" stroke-width=".035" stroke-linecap="round" stroke-linejoin="round" />
    <g v-for="(p, i) in tour.targets" :key="p.id" :transform="'translate(' + p.x + ' ' + p.y + ')'">
      <circle v-if="i === count" r=".16" fill="none" stroke="#ffcf7e" stroke-width=".036" />
      <circle r=".065" :fill="i <= count ? '#ffcf7e' : 'currentColor'" />
    </g>
  </svg>
</template>
<script setup>
const props = defineProps({ tour: Object, count: { type: Number, default: -1 } })
function line(path) {
  return path.map(i => props.tour.targets[i].x + ',' + props.tour.targets[i].y).join(' ')
}
</script>
