<template>
  <div v-if="audio.supported" role="group" aria-label="环境声" class="ambience" :class="{ floating }">
    <span class="caption">
      <n-icon size="19" aria-hidden="true"><VolumeHighOutline v-if="audio.playing && audio.volume" /><VolumeMuteOutline v-else /></n-icon>
      <span>环境声</span>
    </span>
    <button v-for="{ key, label } in sounds" :key="key" type="button" :disabled="audio.busy"
      :aria-pressed="audio.playing === key" :aria-label="(audio.playing === key ? '暂停' : '播放') + label + '声'"
      @click="audio.toggle(key)">
      <i v-if="audio.playing === key" class="level" aria-hidden="true"><b></b><b></b><b></b></i>
      <n-icon v-else size="12" aria-hidden="true"><Play /></n-icon>{{ label }}
    </button>
    <label>
      <span>音量</span>
      <input type="range" min="0" max="100" aria-label="环境声音量" :aria-valuetext="audio.volume + '%'"
        :value="audio.volume" @input="audio.adjust($event.target.value)" />
    </label>
    <span v-if="audio.error" role="alert">暂时无法播放，请重试。</span>
  </div>
</template>
<script setup>
import { NIcon } from 'naive-ui'
import { Play, VolumeHighOutline, VolumeMuteOutline } from '@vicons/ionicons5'
defineProps({ audio: { type: Object, required: true }, floating: Boolean })
const sounds = [
  { key: 'sea', label: '海浪' }, { key: 'rain', label: '细雨' }, { key: 'rail', label: '铁轨' }
]
</script>
<style scoped>
.ambience, button, .caption, label, .level { display: flex; align-items: center; gap: 7px; }
.ambience {
  font-size: 14px; flex-wrap: wrap; color: var(--desk-muted); pointer-events: auto;
  --lit: var(--station-teal); --lit-bg: var(--desk-soft);
}
.ambience:not(.floating) { margin-top: 20px; padding-top: 18px; border-top: 1px dashed var(--desk-border); }
.caption { margin-right: 12px; }
button {
  border: 1px solid transparent; background: transparent; color: inherit; border-radius: 24px; padding: 8px 12px;
  font: inherit; cursor: pointer; min-height: 40px; white-space: nowrap;
}
button:hover { border-color: currentColor; }
button[aria-pressed=true] { color: var(--lit); background: var(--lit-bg); font-weight: 600; }
label { margin-left: auto; }
input { width: 124px; accent-color: var(--station-teal); cursor: pointer; height: 36px; margin: 0; }
.level { width: 12px; height: 15px; gap: 2px; justify-content: center; }
.level b { width: 2px; height: 10px; border-radius: 4px; background: currentColor; }
.level b:nth-child(2) { height: 15px; animation-delay: -.26s; }
.level b:nth-child(3) { height: 7px; animation-delay: -.52s; }
@media (prefers-reduced-motion: no-preference) {
  .level b { animation: volume 1.1s ease-in-out infinite alternate; }
}
@keyframes volume { 0%, 100% { transform: scaleY(.44); } 33% { transform: scaleY(1); } 66% { transform: scaleY(.65); } }
.floating {
  position: absolute; bottom: max(24px, env(safe-area-inset-bottom)); color: #fffcf4;
  background: #0d2236a1; border: 1px solid #ffffff4d; padding: 3px 17px 3px 7px; max-width: calc(100% - 18px);
  border-radius: 28px; backdrop-filter: blur(18px); --lit: #102333; --lit-bg: #fffbf0; justify-content: center;
}
.floating .caption, .floating label span { display: none; }
.floating input { width: 86px; accent-color: #f4f6e6; }
.floating :focus-visible { outline-color: white; outline-offset: -2px; }
.floating [role=alert] { position: absolute; bottom: 54px; left: 50%; transform: translateX(-50%); white-space: nowrap; }
@media (max-width: 610px) {
  .caption { display: none; }
  .ambience { justify-content: center; gap: 4px; }
  .ambience:not(.floating) label { width: 100%; margin: 0; justify-content: center; }
  .floating { padding-inline: 4px 10px; }
  button { gap: 5px; padding-inline: 10px; }
  .floating button { padding-inline: 7px; font-size: 13px; }
  .floating input { width: clamp(64px, 20vw, 86px); }
}
@media (max-height: 480px) {
  .floating { bottom: 12px; }
}
</style>
