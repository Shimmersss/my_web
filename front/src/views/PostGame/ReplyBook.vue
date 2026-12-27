<template>
  <dialog ref="book" aria-labelledby="book-title" @close="emit('close')">
    <header>
      <h2 id="book-title">海岸回信</h2>
      <span>已收到 {{ scores.filter(Boolean).length }} / {{ route.length }} 封</span>
      <button type="button" aria-label="关闭回信" autofocus @click="book.close()">
        <n-icon aria-hidden="true" size="23"><CloseOutline/></n-icon>
      </button>
    </header>
    <article class="postcard">
      <div class="view" :style="{ backgroundImage: 'url(' + image + ')' }">
        <span class="seal" v-if="score">已送达</span>
      </div>
      <div class="words">
        <h3>{{ level.name }}</h3>
        <p v-if="score">{{ level.letter }}</p>
        <p v-else>把信送到这里，就能读到当地的回信。</p>
        <div class="rating" role="img" v-if="score" :aria-label="score + ' 星'">
          <n-icon aria-hidden="true" v-for="i in 3" :key="i" size="19"><Star v-if="i <= score"/><StarOutline v-else/></n-icon>
        </div>
      </div>
    </article>
    <footer>
      <button type="button" aria-label="上一封回信" @click="turn(-1)"><n-icon aria-hidden="true" size="23"><ChevronBackOutline/></n-icon></button>
      <span aria-live="polite">第 {{ current + 1 }} 封</span>
      <button type="button" aria-label="下一封回信" @click="turn(1)"><n-icon aria-hidden="true" size="23"><ChevronForwardOutline/></n-icon></button>
      <button type="button" class="station-action primary" @click="deliver">{{ score ? '再投一次' : '去投递' }}</button>
    </footer>
  </dialog>
</template>
<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { NIcon } from 'naive-ui'
import { ChevronBackOutline, ChevronForwardOutline, CloseOutline, Star, StarOutline } from '@vicons/ionicons5'
import { route } from './route'
import day from '@/assets/images/post-game/day.webp'
import sunset from '@/assets/images/post-game/sunset.webp'
import night from '@/assets/images/post-game/night.webp'

const props = defineProps({ scores: Array, number: Number })
const emit = defineEmits(['close', 'choose'])
const book = ref(null)
const current = ref(props.scores[props.number] ? props.number : Math.max(0, props.scores.findIndex(Boolean)))
const level = computed(() => route[current.value])
const image = computed(() => [day, sunset, night][Math.floor(current.value / 4)])
const score = computed(() => props.scores[current.value])
function turn(delta) {
  current.value = (current.value + delta + route.length) % route.length
}
function deliver() {
  book.value.close()
  emit('choose', current.value)
}
onMounted(() => book.value.showModal())
onBeforeUnmount(() => book.value.close())
</script>
<style scoped>
dialog {
  width: min(465px, 94vw); border: 1px solid var(--desk-border); border-radius: 21px; margin: auto;
  padding: 18px; color: var(--desk-text); background: var(--desk-surface); overscroll-behavior: contain;
}
dialog::backdrop { background: #07182db3; backdrop-filter: blur(5px); }
header, footer, button, .rating { display: flex; align-items: center; }
header, footer { gap: 10px; }
h2 { font-size: 19px; }
header span, footer span { color: var(--desk-muted); font-size: 14px; }
button:not(.station-action) {
  background: var(--desk-soft); color: var(--desk-text); border: 0; border-radius: 50%;
  width: 42px; height: 42px; cursor: pointer; justify-content: center;
}
button:not(.station-action):hover { color: var(--desk-accent); }
header button, footer .station-action { margin-left: auto; }
.postcard {
  margin-block: 16px; background: #fff8e9; padding: 10px; border-radius: 9px;
  border: 1px solid #c4ac7c80; color: #4d3826;
}
.view { aspect-ratio: 2.2; background-position: center 75%; background-size: cover; position: relative; border-radius: 4px; }
.seal {
  display: grid; place-items: center; position: absolute; transform: rotate(14deg);
  bottom: -47px; right: 5px; width: 69px; height: 69px; border-radius: 50%; background: #fff8e9;
  border: 4px double; color: #ae3b29; font: 600 15px/1.2 var(--station-serif); letter-spacing: .05em;
}
.words { padding: 14px 7px 9px; }
h3 { font: 600 24px/1.5 var(--station-serif); }
p { margin: 12px 0 6px; font: 500 17px/1.9 var(--station-serif); min-height: 3.8em; }
.rating { justify-content: flex-end; color: #a2600c; gap: 4px; }
@media (max-width: 420px) {
  dialog { padding: 12px; }
  header, footer { gap: 7px; }
  footer .station-action { padding-inline: 10px; }
  footer span, header span { font-size: 13px; }
}
</style>
