<template>
  <dialog ref="room" class="screening" aria-label="月下收藏库动态展厅"
    @cancel.prevent="back" @keydown="onKey">
    <div class="projection" :class="{ comparing: anchor, immersive }"
      :style="{ '--tint': score.palette[0], '--secondary': score.palette[1] }">
      <MoonSky :scene="immersive ? score : null" />
      <div class="room-bar">
        <button ref="backButton" class="back" autofocus @click="back"><MoonGlyph name="prev"/> <span>{{ immersive ? '返回详情' : '收藏库' }}</span></button>
        <span class="room-index" aria-hidden="true">{{ String(number).padStart(3, '0') }} <i></i> {{ total }}</span>
        <nav aria-label="展厅工具">
          <MoonSound />
          <button v-if="!reducedMotion && !anchor && total > 1" :aria-pressed="running" :aria-label="running ? '停止放映' : '连续放映'" @click="toggleTour">
            <MoonGlyph :name="running ? 'pause' : 'play'" solid/> <span>{{ running ? '停止放映' : '连续放映' }}</span>
          </button>
          <button v-if="!immersive" aria-label="同牌对照" :aria-pressed="!!anchor" @click="compare"><MoonGlyph name="compare"/> <span>同牌对照</span></button>
          <button v-else :aria-pressed="saved.includes(card.id)" :aria-label="saved.includes(card.id) ? '移出选集' : '留在选集'" @click="emit('save',card)">
            <MoonGlyph name="save" :solid="saved.includes(card.id)"/><span>{{ saveTitle }}</span>
          </button>
          <button class="close" aria-label="关闭展厅" @click="emit('close')"><MoonGlyph name="exit"/></button>
        </nav>
      </div>
      <div v-if="running" class="timeline" :key="card.id"><i :style="{animationDuration: score.seconds + 's', animationPlayState: hidden ? 'paused' : 'running'}" @animationend="step(1,true)" /></div>
      <div class="projection-body">
        <button v-if="total > 1" class="moon-round previous" :aria-label="anchor ? '上个对照主题' : '上一款主题'"
          @pointerenter="anticipate(-1)" @focus="anticipate(-1)" @click="step(-1)"><MoonGlyph name="prev"/></button>
        <section class="views" aria-label="展出牌面" @pointerdown="startSwipe" @pointerup="endSwipe" @pointercancel="swipe = null">
          <MoonWheel />
          <figure v-if="passing" class="passing" :key="'exit-' + passing.id" aria-hidden="true" @animationend="passing = null">
            <span class="moon-cover"><img :src="passing.image" alt="" /></span>
          </figure>
          <figure v-if="anchor">
            <MoonlitCardArtwork :card="anchor" :frame-sizes="gallerySizes" />
            <figcaption>固定 · {{ shortTitle(anchor) }}</figcaption>
          </figure>
          <figure class="showing" :key="card.id">
            <MoonlitCardArtwork ref="art" :card="card" :depth="depthMode" :frame-sizes="gallerySizes" priority @image-load="displayed"
              @depth-ready="onDepth($event,'ready')" @depth-error="onDepth($event,'failed')" />
            <figcaption v-if="anchor">对照 · {{ shortTitle(card) }}</figcaption>
          </figure>
        </section>
        <button v-if="total > 1" class="moon-round following" :aria-label="anchor ? '下个对照主题' : '下一款主题'"
          @pointerenter="anticipate(1)" @focus="anticipate(1)" @click="step(1)"><MoonGlyph name="next"/></button>
        <section v-if="immersive" class="marquee" aria-live="polite" aria-atomic="true">
          <div :key="card.id">
            <p class="moon-eyebrow">{{ group.name }} · {{ score.label }}</p>
            <h2>{{ shortTitle(card) }}</h2>
            <p v-if="temporary" class="temporary">存储不可用，选集改动只在本页保留。</p>
          </div>
        </section>
        <section v-else class="commentary" aria-live="polite" aria-atomic="true">
          <div class="folio">
            <span>{{ group.number }} <b>/</b> {{ group.name }}</span>
            <span class="ownership" :class="{ held: !!counts[card.id] }">
              {{ synced ? (counts[card.id] ? '已收藏 ' + counts[card.id] + ' 张' : '未收藏 · 预览') : '公开预览' }}
            </span>
          </div>
          <h2>{{ shortTitle(card) }}</h2>
          <p class="meaning">{{ card.meaning }}</p>
          <div class="credits">
            <button :disabled="reducedMotion" :aria-label="reducedMotion ? '当前已关闭动效' : '重播动效 ' + score.label" @click="replay">
              <MoonGlyph name="star" solid /> {{ score.label }}
              <MoonGlyph v-if="!reducedMotion" name="replay" />
            </button>
            <button class="hires" v-if="!anchor" :aria-pressed="enhanced" @click="toggleDepth"
              :aria-label="depthTitle" aria-describedby="depth-action" :title="depthTitle + '约 ' + depthSize + '，切换牌面后恢复轻量预览'">
              <MoonGlyph name="planes" />
              <span v-if="depth === 'loading'">载入中 · 取消</span>
              <span v-else-if="depth === 'ready'">返回轻量版</span>
              <span v-else-if="depth === 'failed'">重试景深</span>
              <span v-else>{{ depthTitle }} <small>约 {{ depthSize }}</small></span>
            </button>
          </div>
          <span v-if="!anchor" class="moon-sr" id="depth-action">{{ depthAction }}</span>
          <span class="depth-note" role="status">
            <template v-if="depth === 'failed'">图层暂不可用，已保留轻量预览。</template>
            <template v-if="depth === 'ready'">{{ reducedMotion ? '图层已载入，当前已关闭动效。' : '图层已载入，轻触或移动指针感受景深。' }}</template>
          </span>
          <div ref="themes" class="theme-strip" role="group" aria-label="同一张牌的五款主题">
            <button v-for="t in group.themes" :key="t.id" :aria-pressed="card.id === t.id" :class="{ pinned: t.id === anchor?.id }"
              :aria-label="shortTitle(t) + (counts[t.id] ? '，已收藏 ' + counts[t.id] + ' 张' : '')"
              :disabled="anchor?.id === t.id" @pointerenter="anticipate(t)" @focus="anticipate(t)" @click="pick(t)">
              <span class="moon-cover"><img :srcset="coverCandidates(t)" sizes="76px" :src="t.image" alt="" decoding="async" /></span>
              <small v-if="saved.includes(t.id)" aria-hidden="true"><MoonGlyph name="save" solid /></small>
              <i v-if="counts[t.id]" />
            </button>
          </div>
          <div class="room-options">
            <button :aria-pressed="saved.includes(card.id)" :aria-label="saved.includes(card.id) ? '移出选集' : '留在选集'" @click="emit('save',card)">
              <MoonGlyph name="save" :solid="saved.includes(card.id)" />{{ saveTitle }}
            </button>
            <button v-if="!anchor" ref="expandButton" aria-label="沉浸观赏" aria-keyshortcuts="f" @click="expand">
              <MoonGlyph name="expand"/>沉浸观赏
            </button>
            <button @click="copyLink"><MoonGlyph name="link" />{{ copied ? '链接已复制' : '复制链接' }}</button>
          </div>
          <p v-if="temporary" class="temporary" role="status">存储不可用，选集改动只在本页保留。</p>
          <input v-if="manualCopy" ref="copyInput" readonly aria-label="请手动复制牌面链接" :value="manualCopy" @focus="$event.target.select()"/>
        </section>
      </div>
      <div v-if="!immersive" class="keyboard-hints">
        <span v-if="anchor">选择缩略图切换右侧主题</span>
        <span v-else>← → 切换主题　 ·　 ↑ ↓ 切换主牌　 ·　 F 沉浸观赏　 ·　 Esc 返回</span>
      </div>
    </div>
  </dialog>
</template>
<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import MoonlitCardArtwork from '@/components/matchmaking/MoonlitCardArtwork.vue'
import MoonSound from '@/components/moon/MoonSound.vue'
import { moonCue } from '@/composables/useMoonSound'
import MoonGlyph from '@/components/moon/MoonGlyph.vue'
import MoonSky from '@/components/moon/MoonSky.vue'
import MoonWheel from '@/components/moon/MoonWheel.vue'
import { scores } from '@/components/moon/effects/scores'
import optics from '@/components/moon/depth/optics.json'
import { useMoonMotion } from '@/composables/useMoonMotion'
import { coverCandidates, moonlitCards, moonlitCardGroups, neighbors, plateUrl, shortTitle } from '@/data/moonlitDeck'
import { gallerySizes } from '@/data/moonlitPrint'

const props = defineProps({
  card: { type: Object, required: true },
  counts: { type: Object, required: true },
  saved: { type: Array, required: true },
  synced: Boolean, auto: Boolean, temporary: Boolean, reel: { type:Array, default:() => [] }
})
const emit = defineEmits(['show','close','save'])
const { reducedMotion } = useMoonMotion()
const room = ref(null)
const themes = ref(null)
const saveTitle = computed(() => !props.saved.includes(props.card.id) ? '留在选集' : props.temporary ? '本页已选' : '已存本机')
const expandButton = ref(null)
const backButton = ref(null)
const immersive = ref(!!props.reel.length || props.auto)
const passing = shallowRef(null)
const art = ref(null)
const copyInput = ref(null)
const copied = ref(false)
const manualCopy = ref('')
const depth = ref('idle')
const enhanced = computed(() => ['loading', 'ready'].includes(depth.value))
const originals = new Set(__MOON_ORIGINALS__)
const original = computed(() => originals.has(props.card.id))
const depthTitle = computed(() => original.value ? '原画景深' : '分层景深')
const depthSize = computed(() => {
  const layer = optics[props.card.id]
  const bytes = original.value ? layer.full : layer.light
  return bytes < 1000000 ? Math.ceil(bytes / 1000) + ' KB' : (bytes / 1000000).toFixed(1) + ' MB'
})
const depthAction = computed(() => {
  if (depth.value === 'loading') return '正在载入，按下可取消。'
  if (depth.value === 'ready') return '按下返回轻量预览。'
  if (depth.value === 'failed') return '按下重新载入景深图层。'
  return '载入约 ' + depthSize.value + ' 图层，切换牌面后恢复轻量预览。'
})
const depthMode = computed(() => enhanced.value ? (original.value ? 'original' : 'light') : immersive.value ? 'auto' : '')
function onDepth(id, status) {
  if (id === props.card.id && enhanced.value) depth.value = status
}
function toggleDepth() {
  running.value = false
  depth.value = enhanced.value ? 'idle' : 'loading'
}
function toggleTour() {
  depth.value = 'idle'
  running.value = !running.value
}
const running = ref(props.auto && !reducedMotion.value)
const hidden = ref(document.hidden)
const anchor = shallowRef(null)
const group = computed(() => moonlitCardGroups.find(g => g.id === props.card.cardId))
const position = computed(() => moonlitCards.findIndex(c => c.id === props.card.id))
const inReel = computed(() => immersive.value && props.reel.length > 0 && props.reel.some(c => c.id === props.card.id))
const number = computed(() => 1 + (inReel.value ? props.reel.findIndex(c => c.id === props.card.id) : position.value))
const total = computed(() => inReel.value ? props.reel.length : moonlitCards.length)
const score = computed(() => scores.get(props.card.id))
let swipe
let copyTimer
let copyAttempt = 0
async function expand() {
  if (anchor.value) return
  clearCopy()
  immersive.value = true
  await nextTick()
  backButton.value?.focus({ preventScroll:true })
  if (room.value) room.value.scrollTop = 0
}
async function back() {
  if (!immersive.value) return emit('close')
  running.value = false
  passing.value = null
  immersive.value = false
  await nextTick()
  expandButton.value?.focus({ preventScroll:true })
}
function compare() {
  depth.value = 'idle'
  running.value = false
  if (anchor.value) { anchor.value = null; return }
  anchor.value = props.card
  step(1)
}
function target(delta) {
  if (inReel.value) {
    if (total.value < 2 || Math.abs(delta) > 1) return
    return props.reel[(number.value - 1 + delta + total.value) % total.value]
  }
  if (!anchor.value) return neighbors(props.card, delta)
  const list = group.value.themes.filter(t => t.id !== anchor.value.id)
  const index = list.findIndex(t => t.id === props.card.id)
  if (index < 0) return group.value.themes[(position.value + 1) % 5]
  return list[(index + delta + list.length) % list.length]
}

// Anticipate one print on focus, hover, a real step or a running screening.
// The current artwork has priority. Never queue the deck or depth layers.
let direction = 0
let print = ''
let ahead
let prepareTimer
function releasePrint() {
  clearTimeout(prepareTimer)
  ahead?.removeAttribute('src')
  ahead = undefined
}
function displayed(url) {
  print = url
  prepareNext()
}
function prepareNext() {
  releasePrint()
  const delta = running.value ? 1 : direction
  if (delta && total.value > 1) schedulePrint(target(delta), 90)
}
function anticipate(choice) {
  if (running.value) return
  const upcoming = typeof choice === 'number' ? target(choice) : choice
  if (upcoming && ahead?.src.endsWith(plateUrl(upcoming.id))) return
  schedulePrint(upcoming, 55)
}
function schedulePrint(upcoming, delay) {
  if (!upcoming || upcoming.id === props.card.id || hidden.value || enhanced.value ||
      !print.endsWith(plateUrl(props.card.id))) return
  const { connection, deviceMemory } = navigator
  if (connection?.saveData || ['slow-2g','2g','3g'].includes(connection?.effectiveType) ||
    (deviceMemory && deviceMemory < 4)) return
  releasePrint()
  prepareTimer = setTimeout(() => {
    if (document.hidden) return
    ahead = new Image()
    ahead.decoding = 'async'
    ahead.fetchPriority = 'low'
    ahead.src = plateUrl(upcoming.id)
    ahead.decode().catch(() => { /* The visible card handles missing plates. */ })
  }, delay)
}
watch([running, hidden, enhanced], prepareNext)
function step(delta, timed = false) {
  if (timed && !running.value) return
  if (!timed) running.value = false
  const next = target(delta)
  if (!next) return
  direction = Math.abs(delta) === 1 ? delta : 0
  emit('show',next)
}
function pick(card) {
  running.value = false
  direction = 0
  emit('show', card)
}
function onKey(event) {
  if (event.target.tagName === 'INPUT' || event.metaKey || event.ctrlKey || event.altKey) return
  const key = event.key
  if (key.toLowerCase() === 'f' && !event.repeat && !anchor.value) {
    event.preventDefault()
    return immersive.value ? back() : expand()
  }
  const delta = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -5, ArrowDown: 5 }[key]
  if (!delta || ((anchor.value || inReel.value) && Math.abs(delta) > 1)) return
  event.preventDefault()
  step(delta)
}
function startSwipe(e) {
  if (!e.isPrimary || e.pointerType === 'mouse') return
  swipe = { id:e.pointerId, x:e.clientX, y:e.clientY }
}
function endSwipe(e) {
  if (swipe?.id !== e.pointerId) return
  const dx = e.clientX - swipe.x
  const dy = e.clientY - swipe.y
  swipe = null
  if (Math.abs(dx) > 54 && Math.abs(dx) > Math.abs(dy) * 2) step(Math.sign(-dx))
}
function replay() {
  running.value = false
  moonCue('light')
  art.value?.replay()
}
async function copyLink() {
  running.value = false
  clearCopy()
  const attempt = copyAttempt
  const trigger = document.activeElement
  const id = props.card.id
  const current = () => room.value?.open && !immersive.value && attempt === copyAttempt && id === props.card.id
  const url = new URL('/moonlit-collection', location.origin)
  url.searchParams.set('card', id)
  try {
    await navigator.clipboard.writeText(url.href)
    if (!current()) return
    copied.value = true
    copyTimer = setTimeout(() => { copied.value = false }, 2200)
  } catch {
    if (!current()) return
    manualCopy.value = url.href
    await nextTick()
    if (current() && document.activeElement === trigger) copyInput.value?.focus()
  }
}
function clearCopy() {
  copyAttempt++
  clearTimeout(copyTimer)
  manualCopy.value = ''
  copied.value = false
}
watch(() => props.card, (next, old) => {
  const hadThemeFocus = themes.value?.contains(document.activeElement)
  if (immersive.value && !reducedMotion.value && print) passing.value = { id:old.id, image:print }
  print = ''
  clearTimeout(prepareTimer)
  if (ahead && !ahead.src.endsWith(plateUrl(next.id))) releasePrint()
  depth.value = 'idle'
  if (!running.value) moonCue('flip')
  if (anchor.value && anchor.value.cardId !== props.card.cardId) anchor.value = null
  clearCopy()
  // A different major replaces all five buttons. Follow the newly selected
  // thumbnail instead of leaving focus on the old choice or on the body.
  if (hadThemeFocus) nextTick(() => {
    themes.value?.querySelector('[aria-pressed="true"]')?.focus({ preventScroll:true })
  })
})
watch(reducedMotion, still => { if (still) running.value = false }, { flush:'sync' })
function onVisibility() { hidden.value = document.hidden }
onMounted(() => {
  room.value.showModal()
  document.addEventListener('visibilitychange',onVisibility)
})
onBeforeUnmount(() => {
  releasePrint()
  clearCopy()
  document.removeEventListener('visibilitychange',onVisibility)
  room.value?.close()
})
</script>
<style scoped>
.screening {
  width:100%; height:100dvh; max-width:none; max-height:none; border:none; border-radius:0; margin:0;
  background:#03111e;
}
.projection { position:relative; isolation:isolate; min-height:100%; display:flex; flex-direction:column; overflow:clip; }
.projection::before { content:''; position:absolute; z-index:-2; inset:0; background:linear-gradient(100deg,#030b1740 28%,#030c17c4 72%),linear-gradient(#040e1970, transparent 55%,#06101b77); }
.room-bar, .room-bar nav, .room-bar button, .room-index, .folio, .credits, .credits button, .theme-strip, .room-options, .room-options button { display:flex; align-items:center; }
.room-bar {
  position:relative; z-index:1; padding:calc(8px + env(safe-area-inset-top)) clamp(12px,3vw,60px) 8px; min-height:78px;
  justify-content:space-between; gap:12px; border-bottom:1px solid #cddfe51c; color:var(--cool);
}
.room-bar nav { gap:clamp(10px,2vw,30px); }
.room-bar button, .room-options button { gap:8px; min-height:42px; font-size:14px; }
.room-bar button { border-radius:24px; }
.room-bar .back { padding-inline:10px 14px; }
.room-bar .back:focus-visible { background:#ecce8a16; outline-offset:1px; }
.room-bar button:hover, .room-bar button[aria-pressed=true], .room-options button:hover, .room-options button[aria-pressed=true] { color:var(--honey); }
.room-bar .close { width:42px; justify-content:center; color:var(--ivory); border-radius:50%; background:#ffffff12; }
.room-index { position:absolute; left:50%; transform:translateX(-50%); gap:13px; font:15px Georgia,serif; color:var(--honey); letter-spacing:.13em; }
.room-index i { width:54px; height:1px; background:var(--gilt); }
.timeline { position:absolute; top:calc(77px + env(safe-area-inset-top)); left:0; right:0; height:1px; z-index:3; }
.timeline i { display:block; height:100%; transform-origin:left center; background:var(--honey); animation:project linear both; }
@keyframes project { from { transform:scaleX(0) } to { transform:scaleX(1) } }
.projection-body {
  width:min(94%,1540px); margin:auto; display:grid; align-items:center;
  grid-template-columns:54px 1fr minmax(340px,34%) 54px; gap:clamp(16px,4vw,92px); padding:48px 0;
}
.previous { grid-column:1; }
.following { grid-column:4; justify-self:end; }
.views {
  isolation:isolate; position:relative; display:flex; gap:min(2vw,26px); justify-content:center; align-items:center;
  grid-column:2; grid-row:1; touch-action:pan-y;
}
.views::before {
  position:absolute; content:''; width:165%; height:160%; z-index:-1; pointer-events:none; opacity:.38;
  background:radial-gradient(ellipse at 50% 47%,var(--secondary),transparent 68%); transition:background .6s;
}
.views :deep(.nocturnal-clock) { width:min(74vw, 99svh, 1024px); color:var(--tint); opacity:.75; mask-image:linear-gradient(90deg,#000 74%,transparent 93%); }
.views :deep(.moonlit-card-artwork) { max-width:none; }
.views figure { position:relative; margin:0; width:min(96%, 43svh, 510px); min-width:0; filter:drop-shadow(0 22px 35px #0009); }
.showing { animation:opening .65s var(--ease) both; }
@keyframes opening { from { opacity:0; transform:perspective(1070px) rotateY(22deg) translateX(-5%) scale(.96); } }
.comparing .views figure { width:min(46%,38svh); }
figcaption { margin:18px auto 0; color:var(--ivory); text-align:center; font-size:14px; }
.commentary { grid-column:3; grid-row:1; justify-self:start; width:100%; max-width:420px; }
.folio { justify-content:space-between; color:var(--honey); font:500 19px/1.6 var(--type); letter-spacing:.1em; }
.folio b { color:var(--gilt); font-weight:400; padding:0 4px; }
.ownership { color:var(--cool); font:13px/1.4 sans-serif; letter-spacing:.05em; }
.held { color:#a2e9dc; }
h2 { font-size:clamp(37px,4.1vw,58px); line-height:1.4; margin:15px 0 17px; letter-spacing:.12em; }
.meaning { min-height:3.9em; color:#f1f0e9; font-size:clamp(15px,1.22vw,18px); line-height:1.95; letter-spacing:.04em; text-wrap:pretty; }
.credits { margin:15px 0 25px; color:var(--honey); gap:8px; font-size:14px; }
.credits .hires { margin-left:auto; color:var(--cool); font-size:13px; }
.hires small { margin-left:3px; font-size:11px; }
.depth-note:not(:empty) { display:block; margin:-13px 0 15px; font-size:12px; color:#c7d8e6; }
.credits button { gap:7px; min-height:40px; }
.credits svg { width:16px; }
.credits .moon-icon + .moon-icon { margin-left:6px; }
.credits button:not(:disabled):hover { color:var(--ivory); }
.theme-strip { gap:clamp(9px,1.1vw,16px); border-top:1px solid #d0d9d93f; padding:27px 0 14px; }
.theme-strip button { position:relative; width:20%; min-width:0; max-width:72px; }
.theme-strip .moon-cover { opacity:.68; border-color:#fffff080; transition:opacity .2s; }
.theme-strip button:hover .moon-cover, .theme-strip button[aria-pressed=true] .moon-cover { opacity:1; }
.theme-strip button[aria-pressed=true] .moon-cover { outline:1px solid var(--honey); outline-offset:3px; }
.theme-strip button.pinned { opacity:1; }
.theme-strip button.pinned .moon-cover { outline:1px solid #81d1eb; outline-offset:3px; }
.theme-strip i { width:5px; height:5px; transform:rotate(45deg); position:absolute; bottom:-13px; left:calc(50% - 2px); background:var(--honey); }
.theme-strip small { position:absolute; right:0; top:0; padding:0 3px; background:#0c2334e0; border-radius:0 5px 0 3px; }
.theme-strip small svg { width:13px; color:var(--honey); }
.room-options { margin-top:17px; gap:28px; color:#d6e4ed; }
.room-options svg { width:18px; }
.temporary { margin:4px auto 0; font-size:12px; color:var(--honey); line-height:1.45; }
input { width:100%; background:#081424; color:var(--ivory); padding:10px; font-size:14px; border:1px solid var(--gilt); }
.keyboard-hints { text-align:center; letter-spacing:.05em; color:var(--cool); font-size:12px; padding:0 0 22px; }
@media(max-width:1090px) {
  .projection-body { grid-template-columns:42px 1fr minmax(310px,37%) 42px; gap:24px; }
  .room-index { left:36%; }
}
@media(max-width:870px){
  .projection-body { grid-template-columns:1fr minmax(293px,41%); padding:52px 0 85px; position:relative; gap:36px; width:90%; }
  .previous,.following { position:absolute; bottom:16px; z-index:1; }
  .previous { left:calc(50% - 56px); }
  .following { right:calc(50% - 56px); }
  .views { grid-column:1; }
  .commentary { grid-column:2; }
  .room-index { left:27%; }
  .room-index i { width:24px; }
}
@media(max-width:720px) {
  .room-bar { min-height:58px; padding-block:calc(4px + env(safe-area-inset-top)) 4px; }
  .room-bar nav { gap:5px; }
  .room-bar button { min-width:41px; justify-content:center; }
  .room-bar nav span { display:none; }
  .room-bar .back { padding-inline:6px 9px; font-size:13px; gap:4px; }
  .room-index { left:39%; font-size:13px; gap:8px; }
  .timeline { top:calc(57px + env(safe-area-inset-top)); }
  .projection-body { width:100%; grid-template-columns:50px minmax(0, 1fr) 50px; padding:30px 0 calc(12px + env(safe-area-inset-bottom)); gap:26px 0; }
  .previous,.following { position:relative; align-self:center; grid-row:1; bottom:auto; right:auto; left:auto; width:39px; height:39px; }
  .previous { grid-column:1; justify-self:end; }
  .following { grid-column:3; justify-self:start; }
  .views { grid-column:2; }
  .views figure { width:min(100%,29svh, 278px); min-width:min(100%,151px); }
  .views :deep(.nocturnal-clock) { width:min(119vw,67svh,630px); mask-image:linear-gradient(#000 64%,transparent 90%); }
  .comparing .views { grid-column:1/-1; gap:12px; }
  .comparing .views figure { width:min(42%,28svh); min-width:0; }
  .comparing .projection-body > button { display:none; }
  figcaption { font-size:12px; }
  .commentary { grid-column:1/-1; grid-row:2; margin:auto; width:min(86%,381px); }
  .folio { font-size:15px; }
  .ownership { font-size:12px; }
  h2 { font-size:clamp(25px,7vw,34px); margin:5px 0 8px; }
  .meaning { font-size:14px; line-height:1.75; min-height:3.5em; }
  .credits { margin:3px 0 7px; font-size:13px; }
  .depth-note:not(:empty) { margin:-4px 0 9px; }
  .credits .hires { font-size:12px; }
  .theme-strip { padding:13px 0; gap:12px; justify-content:space-between; }
  .theme-strip button { max-width:55px; }
  .room-options { justify-content:space-between; margin-top:5px; }
  .room-options button { font-size:13px; }
  .keyboard-hints { display:none; }
}
@media(max-width:410px) { .room-index { display:none; } .theme-strip { gap:8px; } }
@media(max-height:740px) and (max-width:720px) {
  .projection-body { padding-top:20px; gap:16px 0; }
  .views figure { width:24svh; }
  .theme-strip button { width:15%; }
}
@media(max-height:700px) and (max-width:720px) {
  .projection-body { padding-top:14px; gap:13px 0; }
  .theme-strip { padding:11px 0 9px; }
  .room-options { margin-top:3px; }
  .credits { margin:1px 0 5px; }
}
@media(max-width:370px) {
  .room-options { gap:8px; }
  .room-options button { font-size:12px; gap:4px; }
  .room-options button svg { width:16px; }
}
.immersive {
  --foot:clamp(78px,13svh,140px);
  --roof:clamp(68px,10svh,121px);
}
.immersive::before {
  background:radial-gradient(ellipse at 50% 50%,transparent 20%,#04111d24 63%,#00070f9e 100%);
}
.immersive .projection-body {
  width:100%; padding:calc(var(--roof) + env(safe-area-inset-top)) 0 calc(var(--foot) + env(safe-area-inset-bottom));
  grid-template-columns:minmax(48px,1fr) auto minmax(48px,1fr); gap:0;
}
.immersive .room-bar { position:absolute; inset:0 0 auto; border-bottom:none; }
.immersive .timeline { top:auto; bottom:0; height:2px; }
.immersive .previous,.immersive .following { position:relative; inset:auto; align-self:center; grid-row:1; margin:0 min(6vw,110px); }
.immersive .previous { grid-column:1; justify-self:start; }
.immersive .following { grid-column:3; justify-self:end; }
.immersive .views { grid-column:2; grid-row:1; }
.immersive .views::before { width:195%; opacity:.56; }
.immersive .views :deep(.nocturnal-clock) {
  width:min(146vw,120svh,1620px); opacity:.68; mask-image:radial-gradient(circle, #000 50%, transparent 72%);
}
.immersive .views figure {
  width:clamp(124px,min(calc(100vw - 98px),calc((100svh - var(--roof) - var(--foot) - 20px - env(safe-area-inset-top) - env(safe-area-inset-bottom)) / 1.5)),780px);
}
.immersive .showing { animation:illuminate .96s var(--ease) both; }
.immersive .views .passing { position:absolute; inset:0; pointer-events:none; animation:dissolve .7s ease-out both; }
.marquee {
  position:absolute; left:0; right:0; bottom:env(safe-area-inset-bottom); height:var(--foot);
  display:grid; place-items:center; text-align:center; background:linear-gradient(transparent,#03101de0); text-shadow:0 2px 7px #04111d;
}
.marquee div { animation:title-in .7s var(--ease) both; }
.marquee .moon-eyebrow { justify-content:center; color:var(--tint); font-size:clamp(12px,1.45svh,17px); }
.marquee h2 { margin:5px auto 0; font-size:clamp(21px,3.5svh,49px); line-height:1.35; letter-spacing:.28em; padding-left:.28em; }
@keyframes illuminate { from { opacity:0; transform:perspective(1300px) translateZ(-125px) rotateY(-17deg) } }
@keyframes dissolve { to { opacity:0; transform:perspective(1300px) translateZ(142px) rotateY(8deg) } }
@keyframes title-in { from { opacity:0; transform:translateY(9px) } }
@media(max-width:720px) {
  .immersive .previous, .immersive .following { margin:0 4px; }
  .immersive { --foot:clamp(86px,17svh,155px); }
  .immersive .marquee { bottom:max(env(safe-area-inset-bottom),calc(50% - 75vw - 48px)); background:none; }
}
@media(max-height:512px) and (min-aspect-ratio:3/2) {
  .immersive { --roof:15px; --foot:70px; }
  .immersive .room-index { display:none; }
  .immersive .room-bar nav { flex-direction:column-reverse; align-items:flex-end; gap:6px; }
  .immersive .room-bar { align-items:flex-start; }
  .immersive .room-bar nav button { width:42px; min-width:42px; justify-content:center; }
  .immersive .room-bar nav span, .immersive .room-bar nav :deep(.sound-toggle span) { display:none; }
  .immersive .previous, .immersive .following { margin:0 15vw; }
}
</style>
