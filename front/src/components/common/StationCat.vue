<template>
  <div class="cat-plane" :class="{ still }">
    <button type="button" aria-label="摸摸站长猫" @click="pet" @keydown.esc="note = ''">
      <svg v-if="note" :key="count" viewBox="0 0 64 56" aria-hidden="true">
        <path d="M36 24C18 15 27 4 36 11C45 3 55 14 36 24Z" fill="#ef6039" stroke="#fff1cc" stroke-width="1.6"/>
        <path d="M11 20Q12 29 19 30Q12 32 11 41Q9 32 3 30Q9 29 11 20ZM57 29L59 36L64 38L59 40L57 47L55 40L49 38L55 36Z" fill="#fff1b4"/>
      </svg>
      <span role="status" aria-live="polite"><span v-if="note" :key="count" class="note">{{ note }}</span></span>
    </button>
  </div>
</template>

<script setup>
import { ref, onBeforeUnmount, watch } from 'vue'

const props = defineProps({ night: Boolean, still: Boolean })
const dayNotes = ['给你留了靠窗的位置。', '伸个懒腰，再写下一行。', '点点太阳，就到晚上了。', '刚才有只海鸥学我叫。', '喵，陪我晒会儿太阳。']
const nightNotes = ['看，刚才那颗流星！', '晚班车也有靠窗的座位。', '摸摸月亮，天就亮了。', '我来值夜班，你早点睡。', '嘘，海浪在数星星。']
const note = ref('')
let count = 0
let timer
function pet() {
  const notes = props.night ? nightNotes : dayNotes
  note.value = notes[count++ % notes.length]
  clearTimeout(timer)
  timer = setTimeout(() => { note.value = '' }, 3700)
}
watch(() => props.night, () => { count = 0; note.value = '' })
onBeforeUnmount(() => clearTimeout(timer))
</script>

<style scoped>
.cat-plane {
  position: absolute; inset: 0; pointer-events: none; container-type: size;
}
/* Match the painting's right-aligned cover crop at all aspect ratios. */
button {
  --height: max(33.333cqw, 100cqh);
  position: absolute; pointer-events: auto; top: calc(52% + var(--height) * .236);
  right: calc(var(--height) * .405); transform: translate(50%, -50%);
  width: max(44px, var(--height) * .17); height: max(44px, var(--height) * .245);
  background: transparent; border: 0; border-radius: 40%; cursor: grab;
  -webkit-tap-highlight-color: transparent;
}
button:active { cursor: grabbing; }
button:focus-visible { outline: 2px dashed #fffce1; box-shadow: 0 0 0 3px #522920b0; }
svg, .note { position: absolute; pointer-events: none; }
svg { width: 54px; top: -25px; left: 52%; filter: drop-shadow(0 1px 3px #401c1040); }
.note {
  white-space: nowrap; border-radius: 16px 16px 2px 16px; bottom: 92%; right: 92%; padding: 9px 14px;
  background: #fff9ea; color: #432b21; box-shadow: 0 5px 17px #001b3138; font: 500 14px/1.45 system-ui, sans-serif;
  transform-origin: bottom right;
}
@media (max-width: 710px) {
  .note { font-size: 13px; bottom: 108%; right: 65%; padding: 7px 10px; }
  svg { left: 54%; width: 44px; }
}
@media (prefers-reduced-motion: no-preference) {
  .cat-plane:not(.still) .note { animation: say .32s cubic-bezier(.22,1.6,.42,1) both; }
  .cat-plane:not(.still) svg { animation: float-heart 1.8s ease-out both; }
}
@keyframes say { from { opacity: 0; transform: scale(.7) rotate(-4deg); } }
@keyframes float-heart {
  from { opacity: 0; transform: translate(-12px, 20px) scale(.6); }
  25%, 60% { opacity: 1; }
  to { transform: translate(4px, -42px) rotate(14deg); opacity: 0; }
}
</style>
