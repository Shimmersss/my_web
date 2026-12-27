<template>
  <div class="moon-film library-page">
    <h1 v-if="!wallMounted" class="moon-sr">月下收藏库</h1>
    <section v-if="wallMounted" class="library-hall" :class="{ 'behind-screen': selected }" aria-labelledby="library-heading">
      <MoonSky :paused="!!selected" />
      <div class="exhibit">
        <div class="exhibit-copy">
          <p class="moon-eyebrow">The Lunar Archive</p>
          <h1 id="library-heading">月下收藏库</h1>
          <p class="invitation">22 张大阿尔卡那，110 个流动的世界。</p>
          <div class="library-actions">
            <button class="moon-action" @click="open(featured)">进入展厅 <MoonGlyph name="arrow" /></button>
            <button v-if="!reducedMotion" class="play-all" @click="open(featured, true)">
              <span><MoonGlyph name="play" solid /></span> 连续放映
            </button>
          </div>
          <p v-if="owner && price" class="progress-note">
            已收藏 <b>{{ owned }}</b> / 110 个主题 <i></i> 共 {{ total }} 张
          </p>
          <button v-else-if="!owner && !auth.loading && !auth.isMatchmakingTrial" class="login-note" @click="auth.requestLogin(route.fullPath)">登录查看我的收藏 <MoonGlyph name="next"/></button>
          <span v-else-if="auth.loading || loading" class="progress-note" aria-hidden="true"></span>
        </div>
        <div class="featured-show">
          <div class="show-card">
            <MoonWheel />
            <button v-for="direction in [-1,1]" :key="direction" class="sidelight moon-cover" :class="{ right: direction === 1 }"
              :aria-label="'展出' + side(direction).name + ' · ' + side(direction).themeName" @click="turn(direction)">
              <img :srcset="coverCandidates(side(direction))" sizes="(max-width: 735px) 36vw, 205px"
                :src="side(direction).image" alt="" decoding="async" />
            </button>
            <button class="center-piece" :key="featured.id" :aria-label="'查看' + featured.name + ' · ' + featured.themeName" @click="open(featured)">
              <MoonlitCardArtwork v-if="!selected" :card="featured" depth="auto" priority
                frame-sizes="(max-width: 735px) min(40vw, 28svh, 232px), 287px" />
              <span v-else class="moon-cover" />
            </button>
          </div>
          <div class="plate">
            <button aria-label="上一幅精选" @click="turn(-1)"><MoonGlyph name="prev"/></button>
            <span aria-live="polite"><b>{{ moonlitCardGroups[featured.sourceId].name }}</b> · {{ shortTitle(featured) }}</span>
            <button aria-label="下一幅精选" @click="turn(1)"><MoonGlyph name="next"/></button>
          </div>
        </div>
      </div>
    </section>
    <section v-if="wallMounted" class="catalogue" aria-labelledby="catalogue-title">
      <div class="library-toolbar">
        <h2 id="catalogue-title">群星图鉴 <small>{{ visible.length }} / 22</small></h2>
        <div ref="filterTools" class="filter-tools" role="group" aria-label="收藏筛选">
          <button v-for="item in filters" :key="item.key" :aria-pressed="filter === item.key" @click="filter = item.key">{{ item.label }}</button>
        </div>
        <label class="search"><MoonGlyph name="search" />
          <input v-model.trim="term" type="search" maxlength="64" placeholder="搜索牌名、主题或动效" aria-label="搜索牌名、主题、寓意或动效" />
        </label>
      </div>
      <p v-if="lastError" class="moon-issue" role="alert">{{ lastError }} <button @click="refresh">重试</button></p>
      <p v-else-if="loading" role="status">正在读取个人收藏…</p>
      <p v-if="temporary && !selected" class="moon-issue" role="status">无法写入本机存储，选集改动只在本页保留。</p>
      <span class="moon-sr" role="status">{{ visible.length }} 张主牌符合条件</span>
      <div v-if="reel.length && (term || filter !== 'all')" class="reel">
        <p>已找到 {{ reel.length }} 款主题</p>
        <button class="moon-subtle" @click="openReel"><MoonGlyph :name="reducedMotion ? 'expand' : 'play'" solid />
          {{ reducedMotion || reel.length === 1 ? '沉浸观赏' : filter === 'saved' ? '放映我的选集' : '放映这些主题' }}
        </button>
      </div>
      <div v-if="visible.length" class="library-wall">
        <MoonlitCardTile v-for="{ group, cover, marked } in visible" :key="group.id"
          :group="group" :card="cover" :counts="counts" :mine="!!owner && !!price" :marked="marked"
          :subheading="!!term || ['recent', 'saved'].includes(filter)"
          @select="open" />
      </div>
      <div v-else-if="!loading" class="library-empty">
        <MoonGlyph name="star" solid/>
        <h3>{{ emptyTitle }}</h3>
        <p v-if="filter === 'saved' && !term">在展厅里点「留在选集」，这里就会出现你挑选的牌。选集只保存在本机。</p>
        <button class="moon-subtle" @click="reset">查看全部</button>
      </div>
      <div v-if="!auth.isMatchmakingTrial" class="library-end">
        <p>五个主题分别收藏，重复获得的牌会累计张数。</p>
        <RouterLink to="/moonlit-draw">前往积分抽卡 <MoonGlyph name="arrow" /></RouterLink>
      </div>
    </section>
    <ScreeningRoom v-if="selected" :card="selected" :auto="auto" :counts="counts" :reel="playing"
      :synced="!!owner && !!price" :saved="saved" :temporary="temporary" @show="show" @save="toggleSaved" @close="close" />
  </div>
</template>
<script setup>
import { computed, ref, shallowRef, onMounted, onBeforeUnmount, nextTick, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import { useMoonLibrary } from '@/composables/useMoonLibrary'
import { useMoonMotion } from '@/composables/useMoonMotion'
import { cardFromQuery, coverCandidates, shortTitle, moonlitCardGroups } from '@/data/moonlitDeck'
import MoonlitCardTile from '@/components/matchmaking/MoonlitCardTile.vue'
import MoonlitCardArtwork from '@/components/matchmaking/MoonlitCardArtwork.vue'
import MoonSky from '@/components/moon/MoonSky.vue'
import MoonWheel from '@/components/moon/MoonWheel.vue'
import MoonGlyph from '@/components/moon/MoonGlyph.vue'
import ScreeningRoom from './ScreeningRoom.vue'
import { matchingGroups } from './catalogue'
import { localSelection } from './selection'
import '@/styles/moon-cinema.scss'

const auth = useAuthStore()
const route = useRoute()
const router = useRouter()
const { owner, history, counts, price, lastError, refresh, loading } = useMoonLibrary()
const { reducedMotion } = useMoonMotion()
const owned = computed(() => Object.keys(counts.value).length)
const total = computed(() => Object.values(counts.value).reduce((n, x) => n + x, 0))
const term = ref('')
const filter = ref('all')
const auto = ref(false)
const filters = computed(() => [
  { key: 'all', label: '全部' },
  ...(owner.value ? [
    { key: 'owned', label: '已收藏' }, { key: 'missing', label: '未集齐' }, { key: 'recent', label: '最近获得' }
  ] : []),
  { key: 'saved', label: '本机选集' }
])
const savedKey = 'shimmer.gallery.' + (owner.value || 'visitor') + (document.documentElement.dataset.shimmerInstance || '')
const selection = localSelection(savedKey)
const saved = shallowRef(selection.read())
const temporary = ref(false)
function syncSaved(event) {
  if (event.key === null || event.key === savedKey) saved.value = selection.read()
}
onMounted(() => window.addEventListener('storage', syncSaved))
onBeforeUnmount(() => window.removeEventListener('storage', syncSaved))
function toggleSaved(card) {
  saved.value = selection.toggle(card.id)
  temporary.value = selection.temporary
}
const visible = computed(() => matchingGroups({
  counts: counts.value, history: history.value, saved: saved.value, filter: filter.value, term: term.value
}))
const reel = computed(() => {
  const cards = visible.value.flatMap(row => row.matches)
  if (filter.value === 'saved') cards.sort((a,b) => saved.value.indexOf(a.id) - saved.value.indexOf(b.id))
  if (filter.value === 'recent') {
    const ids = history.value.map(item => item.card.id)
    cards.sort((a,b) => ids.indexOf(a.id) - ids.indexOf(b.id))
  }
  return cards
})
const playing = shallowRef([])
function openReel() {
  if (reel.value.length) open(reel.value[0], reel.value.length > 1, reel.value)
}
const emptyTitle = computed(() => {
  if (term.value) return '没有符合条件的牌'
  if (filter.value === 'saved') return '选集里还没有牌'
  if (filter.value === 'missing' && owned.value === 110) return '110 款主题已全部集齐'
  return '还没有获得主题卡'
})
function reset() { term.value = ''; filter.value = 'all' }

// Lead with a hand-picked set of contrasting compositions. Every other work is available on the wall.
const highlights = ['18-02', '19-05', '00-02', '06-03', '16-02', '07-04', '10-03', '17-05'].map(item => {
  const [number, theme] = item.split('-')
  return cardFromQuery('major-' + number + '-theme-' + theme)
})
const spotlight = ref(0)
const side = delta => highlights[(spotlight.value + delta + highlights.length) % highlights.length]
const featured = computed(() => side(0))
function turn(delta) { spotlight.value = highlights.indexOf(side(delta)) }

const selected = computed(() => cardFromQuery(route.query.card))
// A direct link opens the full-viewport dialog. Avoid fetching the wall behind
// it. Once visited, preserve the wall's scroll position, filters and focus.
const wallMounted = ref(!selected.value)
const filterTools = ref(null)
let opener
function open(card, play = false, playlist = []) {
  opener = document.activeElement
  auto.value = play
  playing.value = playlist
  router.push({ query: { ...route.query, card: card.id }, state: { fromWall: true } })
}
// Unsaving the last visible theme can remove the tile that opened the dialog.
// Native focus restoration then has no target on the wall.
watch(selected, async (card, previous) => {
  if (card || !previous) return
  wallMounted.value = true
  const trigger = opener
  opener = null
  await nextTick()
  if (trigger && !trigger.isConnected && !selected.value && document.activeElement === document.body) {
    filterTools.value?.querySelector('[aria-pressed=true]')?.focus()
  }
})
function show(card) {
  router.replace({ query: { ...route.query, card: card.id }, state: { fromWall: !!window.history.state?.fromWall } })
}
function close() {
  auto.value = false
  if (window.history.state?.fromWall) router.back()
  else router.replace({ query: { ...route.query, card: undefined } })
}
</script>
<style scoped>
.library-page { background:linear-gradient(#081c28, var(--ink) min(640px,90svh), #081420); }
.reel { margin:4px 0 24px; display:flex; align-items:center; gap:12px 20px; flex-wrap:wrap; color:var(--cool); font-size:14px; }
.reel .moon-subtle { color:var(--honey); padding:7px 18px; }
.reel svg { width:16px; }
@media(max-width:400px) { .reel { justify-content:space-between; font-size:13px; } .reel .moon-subtle { padding-inline:12px; } }
.library-hall { position:relative; isolation:isolate; overflow:clip; }
.library-hall::after { content:''; position:absolute; z-index:-2; inset:0; background:linear-gradient(90deg,#05121e79,transparent 70%),linear-gradient(0deg,var(--ink),transparent 30%); }
.exhibit, .catalogue { width:min(1260px, 90%); margin:auto; }
.exhibit { display:grid; grid-template-columns:46% 54%; min-height:clamp(490px,60svh,680px); align-items:center; }
.exhibit-copy { padding:0 0 0 6%; }
.exhibit-copy .moon-eyebrow::before { display:none; }
.exhibit-copy .moon-eyebrow::after { width:84px; }
h1 { font-size:clamp(48px,4.7vw,81px); letter-spacing:.083em; line-height:1.45; margin:17px 0 12px; }
.invitation { font-size:clamp(14px,1.26vw,20px); color:#dce4e7; letter-spacing:.045em; line-height:1.9; }
.library-actions, .play-all, .plate, .progress-note, .login-note, .library-toolbar, .filter-tools, .search, .library-end, .library-end a { display:flex; align-items:center; }
.library-actions { margin:38px 0 20px; gap:30px; }
.library-actions .moon-action { min-height:52px; min-width:171px; padding:12px 26px; gap:21px; font-size:16px; }
.play-all, .login-note { gap:11px; min-height:40px; font-size:14px; }
.play-all span { display:grid; place-items:center; width:30px; height:30px; border:1px solid var(--gilt); border-radius:50%; }
.play-all svg { width:12px; margin-left:2px; }
.play-all:hover, .login-note:hover { color:var(--honey); }
.login-note, .progress-note { color:var(--cool); font-size:13px; gap:6px; min-height:36px; }
.login-note svg { width:13px; }
.progress-note b { color:var(--honey); font:21px/1 Georgia,serif; }
.progress-note i { height:11px; width:1px; background:var(--gilt); margin:0 11px; }
.featured-show { display:grid; justify-items:center; margin:54px auto 20px; width:100%; }
.show-card { position:relative; isolation:isolate; width:min(42%, 34svh, 287px); min-width:min(46%, 215px); aspect-ratio:2/3; }
.show-card :deep(.nocturnal-clock) { --dial:227%; top:48%; opacity:.9; mask-image:linear-gradient(transparent, #000 16%, #000 78%, transparent 90%); }
.sidelight { position:absolute; width:79%; left:-55%; top:19%; border-radius:10px; border-color:#f1ca7682; transform:rotate(-15deg); transition:transform .46s var(--ease),filter .4s; box-shadow:0 20px 31px #010914a6; filter:brightness(.73); }
.sidelight.right { left:auto; right:-55%; transform:rotate(15deg); }
.sidelight:hover { transform:rotate(-18deg) translate(-5%, -5%); filter:none; }
.right:hover { transform:rotate(18deg) translate(5%, -5%); }
.center-piece { position:relative; width:100%; display:block; animation:focus-card .68s var(--ease); filter:drop-shadow(0 20px 24px #0007); }
.behind-screen .show-card :deep(*) { animation-play-state:paused; }
@keyframes focus-card { from { transform:perspective(900px) rotateY(-24deg) translateY(8%) scale(.94); opacity:.1; } }
.plate { gap:14px; margin-top:21px; letter-spacing:.08em; font-size:14px; color:#e3d9c8; }
.plate b { font-family:var(--type); font-weight:500; color:var(--ivory); }
.plate button { display:grid; place-items:center; width:44px; height:44px; color:var(--honey); }
.plate button:hover { color:#fff; }
.plate svg { width:16px; }
.catalogue { padding:14px 0 86px; }
.library-toolbar { gap:clamp(16px,3vw,52px); padding:7px 0 25px; margin-bottom:33px; border-bottom:1px solid #d5c7a630; }
.library-toolbar h2 { font-size:clamp(24px,2.1vw,34px); letter-spacing:.08em; }
.library-toolbar h2 small { font:13px Georgia,serif; color:var(--honey); white-space:nowrap; letter-spacing:.05em; }
.filter-tools { gap:clamp(14px,2.2vw,30px); }
.filter-tools button { line-height:40px; position:relative; font-size:14px; color:var(--cool); }
.filter-tools button[aria-pressed=true], .filter-tools button:hover { color:var(--honey); }
.filter-tools button[aria-pressed=true]::before { content:''; position:absolute; inset:auto 0 0; height:1px; background:currentColor; }
.search { padding:0 14px; gap:10px; border-radius:24px; color:var(--cool); background:#d1e6fd0c; border:1px solid #bbd0de39; margin-left:auto; }
.search svg { width:18px; }
.search input { background:transparent; height:41px; color:var(--ivory); padding:0; border:none; outline:none; font:inherit; font-size:14px; width:190px; }
.search:focus-within { border-color:var(--honey); }
.search input::placeholder { color:#a7b6c7; }
.library-wall { display:grid; gap:36px clamp(18px,2.9vw,43px); grid-template-columns:repeat(6,minmax(0,1fr)); }
.library-empty { padding:50px 0; text-align:center; }
.library-empty h3 { font-size:23px; margin:10px 0; }
.library-empty svg { color:var(--honey); }
.library-empty p { color:var(--cool); font-size:14px; }
.library-empty button { margin-top:22px; }
.library-end { margin-top:64px; padding:26px 0; justify-content:space-between; border-top:1px solid #f5deb31e; font-size:14px; gap:12px; color:var(--cool); }
.library-end a { color:var(--honey); gap:10px; min-height:40px; }
@media(max-width:1110px) {
  .exhibit-copy { padding-left:0; }
  .library-wall { grid-template-columns:repeat(5,minmax(0,1fr)); }
  .library-actions { gap:20px; }
  .library-toolbar { gap:20px; }
  .library-toolbar .filter-tools { gap:17px; }
  .search input { width:158px; }
}
@media(max-width:940px) {
  .library-toolbar { flex-wrap:wrap; gap:10px 24px; padding-bottom:10px; margin-bottom:24px; }
  .library-toolbar .filter-tools { width:100%; gap:clamp(15px,4vw,36px); order:3; }
  .library-wall { grid-template-columns:repeat(4,minmax(0,1fr)); }
  .show-card { width:42%; min-width:auto; }
  h1 { font-size:42px; }
  .exhibit { min-height:425px; }
  .library-actions { margin-top:28px; gap:15px; }
  .library-actions .moon-action { min-width:0; font-size:15px; min-height:46px; gap:11px; padding-inline:19px; }
}
@media(max-width:735px) {
  .exhibit { grid-template-columns:1fr; text-align:center; padding-top:28px; position:relative; }
  .exhibit-copy { display:contents; }
  .exhibit-copy .moon-eyebrow { justify-content:center; font-size:10px; }
  .exhibit-copy .moon-eyebrow::before { display:inline-block; }
  .exhibit-copy .moon-eyebrow::after { width:43px; }
  h1 { font-size:clamp(32px,8vw,43px); margin:8px 0 3px; line-height:1.44; }
  .featured-show { grid-row:4; margin:35px 0 8px; }
  .show-card { width:min(40vw, 28svh, 232px); }
  .plate { font-size:13px; margin-top:12px; }
  .library-actions { margin:0 auto; gap:24px; }
  .login-note, .progress-note { margin:8px auto; }
  .library-wall { grid-template-columns:repeat(3,minmax(0,1fr)); gap:30px 20px; }
  .library-toolbar { padding-top:22px; gap:14px; }
  .library-toolbar .filter-tools { gap:0; justify-content:space-between; }
  .filter-tools button { font-size:13px; }
  .library-end { flex-direction:column; align-items:center; text-align:center; }
}
@media(max-width:535px) {
  .library-wall { grid-template-columns:repeat(2,minmax(0,1fr)); gap:23px 17px; }
  .library-toolbar { gap:9px; }
  .library-toolbar h2 { font-size:21px; display:flex; flex-direction:column; gap:1px; }
  .library-toolbar h2 small { font-size:12px; }
  .search { flex:1; min-width:0; max-width:212px; }
  .search input { min-width:0; width:100%; font-size:13px; }
  .search svg { width:16px; }
}
@media(max-width:370px) {
  .library-toolbar .filter-tools { flex-wrap:wrap; column-gap:8px; }
  .filter-tools button { font-size:12px; }
  .library-actions { gap:18px; }
  .invitation { font-size:13px; }
}
</style>
