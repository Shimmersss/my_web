<template>
  <svg class="moon-icon" viewBox="0 0 24 24" aria-hidden="true">
    <path :d="paths[name]" :fill="solid ? 'currentColor' : 'none'" />
  </svg>
</template>
<script setup>
defineProps({ name: { type: String, required: true }, solid: Boolean })
const paths = {
  prev: 'M15.5 4.5 8 12l7.5 7.5',
  next: 'm8.5 4.5 7.5 7.5-7.5 7.5',
  exit: 'M5 5l14 14M5 19 19 5',
  arrow: 'M3 12h18m-7-7 7 7-7 7',
  play: 'M6 4 20 12 6 20Z',
  pause: 'M7.5 5h2v14h-2Zm7 0h2v14h-2Z',
  search: 'M17.5 10A7.5 7.5 0 1 1 2.5 10a7.5 7.5 0 0 1 15 0ZM15.4 15.4l6 6',
  replay: 'M3 10a9 9 0 1 1 1 7M3 4v6h6',
  history: 'M3 10a9 9 0 1 1 1 7M3 4v6h6m3-3v5l4 2',
  link: 'm9 15 6-6m-6 1 5-5a3.6 3.6 0 1 1 5 5l-4 4M9 10l-4 4a3.6 3.6 0 1 0 5 5l5-5',
  star: 'M12 1Q12.8 11 21 12Q12.8 13 12 23Q11.2 13 3 12Q11.2 11 12 1Z',
  save: 'M6 3h12v18l-6-5-6 5Z',
  coin: 'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0ZM12 5q.4 6.3 6 7-5.6.7-6 7-.4-6.3-6-7 5.6-.7 6-7Z',
  download: 'M12 3v13m-5-5 5 5 5-5M4 15v5h16v-5',
  compare: 'M3 5.5H9v13H3zm12 0h6v13h-6zM12 2v20',
  expand: 'M3 9V4h5M16 4h5v5m0 6v5h-5M8 20H3v-5M12 7q0 5 5 5-5 0-5 5 0-5-5-5 5 0 5-5Z',
  planes: 'M2 8 12 3l10 5-10 5Zm0 4 10 5 10-5M2 16l10 5 10-5'
}
</script>
