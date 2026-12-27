<template>
  <section ref="stage" class="draw-results" :class="{ immediate: instant }" aria-label="本次抽取结果" tabindex="-1" @keydown="arrow">
    <template v-if="overview">
      <div class="batch-heading">
        <p class="moon-eyebrow">Your Arcana</p>
        <h2>这次遇见了 {{ items.length }} 张牌</h2>
        <p>新主题 {{ fresh }} 款 · 再次相遇 {{ items.length - fresh }} 张</p>
      </div>
      <div class="panorama" :class="{ ten:items.length === 10 }">
        <button v-for="(item,i) in items" :key="item.drawId" :style="{ '--seq':i }" @click="focusCard(i)">
          <span class="moon-cover">
            <img :src="item.card.image" alt="" />
            <em v-if="item.resultType === 'first'">初遇</em>
          </span>
          <b>{{ moonlitCardGroups[item.card.sourceId].name }}</b>
          <small>{{ shortTitle(item.card) }}</small>
        </button>
      </div>
      <button class="moon-action" @click="$emit('finish')">回到抽卡</button>
    </template>
    <template v-else>
      <div class="encounter">
        <div class="light-table" :style="{ '--radiance': score.palette[0] }">
          <MoonWheel />
          <div v-if="!instant && !reducedMotion" :key="index" class="flare" aria-hidden="true">
            <i v-for="n in 48" :key="n" :style="{ '--ray':n, '--length': .6 + (n * 83 % 17) / 30 }" />
          </div>
          <div class="turnover" :key="current.drawId">
            <img class="turn-back" src="/tarot/cinema/solstice.svg" alt="" />
            <MoonlitCardArtwork ref="art" class="turn-face" :card="current.card" depth="auto" />
          </div>
        </div>
        <div class="revelation">
          <p class="moon-sr" role="status" aria-atomic="true">第 {{ index + 1 }} 张，共 {{ items.length }} 张。{{ group.name }} · {{ shortTitle(current.card) }}，{{ current.resultType === 'first' ? '首次收藏' : '再次相遇' }}。</p>
          <div :key="current.drawId" class="discovery">
            <p class="moon-eyebrow"><MoonGlyph name="star" solid /> {{ current.resultType === 'first' ? '首次收藏' : '再次相遇' }}</p>
            <h2>{{ group.name }}<span>{{ shortTitle(current.card) }}</span></h2>
            <p class="meaning">{{ current.card.meaning }}</p>
            <div class="description">
              <span>{{ current.resultType === 'first' ? '第 1 张' : '第 ' + current.count + ' 张' }}</span>
              <button v-if="!reducedMotion" @click="replay" :aria-label="'重播动效 ' + score.label">
                <MoonGlyph name="replay"/> {{ score.label }}
              </button>
            </div>
          </div>
          <div v-if="multiple" class="slots" :class="{ five:items.length === 5 }" role="group" aria-label="本组牌">
            <button v-for="(item,i) in items" :key="item.drawId" :aria-pressed="i === index" :aria-label="slotLabel(i)"
              @click="focusCard(i)">
              <span class="moon-cover">
                <img v-if="seen.has(i)" :src="item.card.image" alt="">
                <img v-else class="covered" src="/tarot/cinema/solstice.svg" alt="">
              </span>
            </button>
          </div>
          <div class="result-actions">
            <template v-if="multiple">
              <button class="moon-action" @click="advance">
                <template v-if="seen.size !== items.length">揭开下一张 <span>{{ seen.size }} / {{ items.length }}</span></template>
                <template v-else>查看整组</template>
              </button>
              <button class="moon-subtle" @click="seen.size !== items.length ? all(true) : $emit('finish')">
                {{ seen.size !== items.length ? '全部揭示' : '回到抽卡' }}
              </button>
            </template>
            <button v-else class="moon-action" @click="$emit('finish')">回到抽卡</button>
            <RouterLink :to="{ path:'/moonlit-collection', query:{card:current.card.id} }">在收藏库查看 <MoonGlyph name="arrow"/></RouterLink>
          </div>
        </div>
      </div>
    </template>
  </section>
</template>
<script setup>
import { computed, onMounted, ref, nextTick } from 'vue'
import { moonlitCardGroups, shortTitle } from '@/data/moonlitDeck'
import { useMoonMotion } from '@/composables/useMoonMotion'
import { moonCue } from '@/composables/useMoonSound'
import MoonlitCardArtwork from '@/components/matchmaking/MoonlitCardArtwork.vue'
import MoonWheel from '@/components/moon/MoonWheel.vue'
import MoonGlyph from '@/components/moon/MoonGlyph.vue'
import { scores } from '@/components/moon/effects/scores'

const props = defineProps({ items:{type:Array,required:true}, immediate:Boolean, recovered:Boolean })
defineEmits(['finish'])
const { reducedMotion } = useMoonMotion()
const multiple = computed(() => props.items.length > 1)
const instant = ref(props.immediate)
const overview = ref(props.immediate && multiple.value)
const index = ref(0)
const seen = ref(new Set(overview.value ? props.items.map((_, i) => i) : [0]))
const current = computed(() => props.items[index.value])
const group = computed(() => moonlitCardGroups[current.value.card.sourceId])
const score = computed(() => scores.get(current.value.card.id))
const fresh = computed(() => props.items.filter(row => row.resultType === 'first').length)
const art = ref(null)
const stage = ref(null)
function focusPanel() {
  nextTick(() => {
    if (!stage.value) return
    stage.value.focus({ preventScroll:true })
    if (stage.value.getBoundingClientRect().top < -40) stage.value.scrollIntoView({ block:'start' })
  })
}
function focusCard(i) {
  if (!overview.value && i === index.value) return
  if (!seen.value.has(i)) moonCue('light')
  else moonCue('flip')
  const switching = overview.value
  instant.value = false
  overview.value = false
  index.value = i
  seen.value.add(i)
  if (switching) focusPanel()
}
function slotLabel(i) {
  const suffix = seen.value.has(i) ? shortTitle(props.items[i].card) : '待揭示'
  return '第 ' + (i + 1) + ' 张，' + suffix
}
function advance() {
  const size = props.items.length
  for (let d = 1; d <= size; d++) {
    const next = (index.value + d) % size
    if (!seen.value.has(next)) return focusCard(next)
  }
  all()
}
function arrow(e) {
  if (overview.value || !multiple.value || e.altKey || e.metaKey || e.ctrlKey || e.defaultPrevented
    || !['ArrowLeft','ArrowRight'].includes(e.key)) return
  e.preventDefault()
  const nextFocus = e.target.closest('.slots') ? '.slots [aria-pressed="true"]'
    : e.target.closest('.description') ? '.description button' : null
  const count = props.items.length
  focusCard((index.value + count + (e.key === 'ArrowLeft' ? -1 : 1)) % count)
  if (nextFocus) nextTick(() => stage.value?.querySelector(nextFocus)?.focus({ preventScroll:true }))
}
function all(immediate = false) {
  for (let i = 0; i < props.items.length; i++) seen.value.add(i)
  instant.value = immediate
  overview.value = true
  moonCue('flip')
  focusPanel()
}
function replay() {
  moonCue('light')
  art.value?.replay()
}
onMounted(() => {
  focusPanel()
  if (!props.recovered && !props.immediate) moonCue('light')
})
</script>
<style scoped>
.draw-results { width:100%; flex:1; outline:none; display:flex; flex-direction:column; align-items:center; justify-content:center; position:relative; padding:22px 0 40px; gap:26px; }
.encounter { width:min(1090px,90%); display:grid; grid-template-columns:47% 48%; align-items:center; gap:5%; text-align:left; }
.light-table { position:relative; isolation:isolate; --dial:min(66vw,82svh,840px); }
.light-table :deep(.nocturnal-clock) { color:var(--radiance); mask-image:linear-gradient(90deg,#000 68%,transparent 88%); }
.turnover { position:relative; margin:auto; width:min(81%,37svh,350px); aspect-ratio:2/3; transform-style:preserve-3d; animation:unfold 1.12s cubic-bezier(.2,.68,.2,1) both; }
.draw-results.immediate :is(.turnover, .discovery, .panorama button) { animation:none; }
.turn-back, .turn-face { position:absolute; inset:0; width:100%; height:100%; backface-visibility:hidden; }
.turn-back { transform:rotateY(-180deg); border-radius:5% / 3.33%; }
.turn-face { transform:translateZ(2px); }
@keyframes unfold {
  from { transform:perspective(1300px) rotateY(180deg) translateY(3%) scale(.92); }
  40% { transform:perspective(1300px) rotateY(84deg) translateY(-3%) scale(1.1); }
  75% { transform:perspective(1300px) rotateY(-7deg) translateY(-2%) scale(1.04); }
  to { transform:perspective(1300px) rotateY(0deg); }
}
.flare { position:absolute; pointer-events:none; width:100%; height:100%; left:0; top:0; }
.flare::before { content:''; position:absolute; inset:-38%; background:radial-gradient(var(--radiance),transparent 66%); animation:light 1.6s ease-out .29s both; }
.flare i {
  position:absolute; transform-origin:center top; left:50%; top:50%; width:1px; height:22%;
  background:linear-gradient(transparent,var(--radiance)); transform:rotate(calc(var(--ray)*137.5deg));
  animation:ray 1.2s var(--ease) .45s both;
}
@keyframes light { from, to {opacity:0} 15% { opacity:.82; } }
@keyframes ray {
  from { opacity:1; transform:rotate(calc(var(--ray)*137.5deg)) scaleY(.6); }
  to { opacity:0; transform:rotate(calc(var(--ray)*137.5deg)) translateY(calc(390%*var(--length))) scaleY(.08); }
}
.discovery { animation:arrive .65s var(--ease) .29s backwards; }
@keyframes arrive { from { transform:translateY(18px); opacity:0; } }
.moon-eyebrow { font-size:14px; }
.discovery .moon-eyebrow::before { display:none; }
h2 { margin:18px 0 16px; display:flex; align-items:baseline; gap:15px; flex-wrap:wrap; line-height:1.3; font-size:clamp(34px,4vw,55px); }
h2 span { color:var(--honey); font-size:.56em; letter-spacing:.12em; }
.meaning { color:#e0ecf1; max-width:407px; font-size:17px; line-height:1.86; text-wrap:pretty; }
.description, .description button, .slots, .result-actions, .result-actions a { display:flex; align-items:center; }
.description { gap:18px; margin:12px 0 16px; min-height:40px; color:#c6dbe4; font-size:14px; }
.description button { color:var(--honey); min-height:40px; gap:8px; }
.description svg { width:16px; }
.slots { margin:8px 0 26px; gap:9px; }
.slots button { width:calc((100% - 81px)/10); max-width:45px; min-width:0; border-radius:3px; min-height:44px; }
.slots .moon-cover { border-radius:3px; width:100%; }
.slots button[aria-pressed=true] .moon-cover { outline:1px solid var(--honey); outline-offset:2px; }
.slots img.covered { transform:none; }
.result-actions { flex-wrap:wrap; gap:12px 16px; }
.result-actions a { color:var(--honey); gap:8px; font-size:14px; min-height:42px; }
.result-actions a:hover { color:white; }
.result-actions span { font-size:13px; font-weight:500; }
.batch-heading { display:grid; justify-items:center; gap:10px; }
.batch-heading h2 { margin:0; font-size:clamp(24px,3.3vw,40px); }
.batch-heading p:last-child { color:var(--cool); font-size:14px; }
.panorama { display:grid; grid-template-columns:repeat(5,1fr); gap:20px clamp(15px,2vw,38px); width:min(92%,109svh,951px); }
.panorama button { min-width:0; display:flex; flex-direction:column; align-items:center; gap:4px; animation:arrive .6s var(--ease) calc(var(--seq)*.065s) both; }
.panorama .moon-cover { width:min(100%,15svh); margin-bottom:4px; }
.panorama button:hover .moon-cover { border-color:var(--honey); }
.panorama b { font:500 17px/1.26 var(--type); }
.panorama small { color:var(--cool); font-size:12px; }
.panorama em { position:absolute; right:4px; bottom:4px; font-size:12px; font-style:normal; color:#372614; letter-spacing:.1em; background:#ffe3ae; padding:2px 5px; border-radius:4px; }
@media(max-width:735px){
  .draw-results { padding:24px 0; gap:18px; }
  .encounter { display:flex; flex-direction:column; text-align:center; gap:23px; }
  .revelation { position:relative; width:100%; }
  .light-table { width:min(80vw, 394px); --dial:min(118vw,64svh); }
  .light-table :deep(.nocturnal-clock) { mask-image:linear-gradient(transparent,#000 15%,#000 68%, transparent 85%); }
  .turnover { width:min(55vw,28svh,238px); }
  .discovery .moon-eyebrow { justify-content:center; font-size:12px; gap:9px; }
  .discovery .moon-eyebrow::before { display:inline-block; }
  .discovery .moon-eyebrow svg { display:none; }
  h2 { margin:7px 0; font-size:30px; gap:9px; justify-content:center; }
  .meaning { margin:auto; font-size:14px; line-height:1.65; }
  .description, .result-actions, .slots { justify-content:center; }
  .description { margin:3px 0 8px; font-size:13px; }
  .slots { gap:7px; margin:0 0 15px; }
  .slots button { width:calc((100% - 63px)/10); }
  .slots.five button { width:calc((100% - 28px)/5); max-width:44px; }
  .result-actions { gap:5px 12px; }
  .result-actions button { font-size:14px; min-height:44px; padding-inline:17px; }
  .result-actions a { font-size:13px; }
  .panorama { grid-template-columns:repeat(5,1fr); gap:17px 9px; }
  .panorama b { font-size:14px; }
  .panorama small { font-size:12px; }
  .panorama em { right:1px; bottom:1px; font-size:10px; padding:1px 3px; }
}
@media(max-width:450px) {
  .panorama { grid-template-columns:repeat(6,minmax(0,1fr)); }
  .panorama button { grid-column:span 2; }
  .panorama:not(.ten) button:nth-child(4) { grid-column:2 / span 2; }
  .panorama .moon-cover { width:80%; }
  .panorama.ten { grid-template-columns:repeat(8,minmax(0,1fr)); gap:13px 8px; }
  .panorama.ten .moon-cover { width:min(95%,9svh); }
  .panorama.ten button:is(:first-child,:nth-child(8)) { grid-column:2 / span 2; }
  .panorama.ten button:nth-child(4) { grid-column:1 / span 2; }
}
@media(max-width:350px) {
  .turnover { width:25svh; }
  .result-actions button { padding-inline:12px; }
  .slots:not(.five) { gap:4px; }
  .slots:not(.five) button { width:calc((100% - 36px)/10); }
}
</style>
