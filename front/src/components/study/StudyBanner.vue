<template>
  <header class="study-banner">
    <img :src="image" alt="" fetchpriority="high" />
    <div class="copy">
      <span class="privacy"><n-icon aria-hidden="true" :size="17"><ShieldCheckmarkOutline /></n-icon>{{ privacy }}</span>
      <h1 class="station-title">{{ title }}</h1>
      <p>{{ intro }}</p>
      <div class="actions"><slot /></div>
    </div>
  </header>
</template>
<script setup>
import { NIcon } from 'naive-ui'
import { ShieldCheckmarkOutline } from '@vicons/ionicons5'
defineProps({ image: String, privacy: String, title: String, intro: String })
</script>
<style scoped>
.study-banner {
  --paper: #fcf0d9;
  position: relative; isolation: isolate; background: var(--paper); border-radius: 26px;
  overflow: clip; margin-bottom: clamp(22px, 3vw, 36px);
}
html.dark .study-banner { --paper: #1a2a39; }
.study-banner img {
  z-index: -1; position: absolute; right: 0; top: 0; width: 75%; height: 100%;
  object-fit: cover; object-position: 64% 52%;
  mask-image: linear-gradient(to right, transparent, #0002 8%, #000 35%);
}
.copy { width: min(54%, 570px); padding: clamp(26px, 3.5vw, 52px) 0 clamp(26px, 3.5vw, 52px) clamp(28px, 4vw, 66px); }
.privacy, .actions { display: flex; align-items: center; gap: 7px; flex-wrap: wrap; }
.privacy { color: var(--station-teal); font-size: 14px; font-weight: 550; }
h1 { margin: 13px 0 8px; font-size: clamp(34px, 3.2vw, 50px); letter-spacing: .035em; }
p { font-size: clamp(15px, 1.1vw, 17px); max-width: 21em; line-height: 1.8; text-wrap: pretty; }
.actions { gap: 10px; margin-top: 22px; }
.actions :deep(.station-action:not(.primary)) { background: var(--desk-glass); }
.actions :deep(.station-action:not(.primary):hover) { color: var(--desk-accent); }
@media (max-width: 1060px) {
  .study-banner img { width: 66%; mask-image: linear-gradient(to right,transparent,#000 39%); }
  .copy { width: 49%; padding-left: 28px; }
  .actions :deep(.station-action) { font-size: 14px; padding-inline: 12px; }
}
@media (max-width: 740px) {
  .study-banner { border-radius: 20px; }
  .study-banner img {
    position: static; display: block; width: 100%; height: clamp(120px, 37vw, 238px);
    mask-image: linear-gradient(to bottom, #000 72%, transparent);
  }
  .copy { width: 100%; margin-top: -8px; padding: 0 18px 20px; }
  h1 { margin-top: 6px; font-size: 30px; }
  .privacy { font-size: 13px; }
  p { font-size: 14px; max-width: none; }
  .actions { margin-top: 15px; gap: 8px; }
}
@media (max-width: 370px) {
  .copy { padding-inline: 14px; }
  .actions :deep(.station-action) { padding-inline: 9px; gap: 5px; }
}
</style>
