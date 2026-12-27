<template>
  <div class="moon-film draw-scene" :class="'act-' + phase">
    <MoonSky />
    <div class="ritual">
      <header class="mast">
        <span class="purse" v-if="owner"><MoonGlyph name="coin" /> <b>{{ auth.credits }}</b> 积分</span>
        <h1 :class="{ 'moon-sr': phase !== 'choose' }">月下抽卡</h1>
        <button v-if="owner" class="journal-open" type="button" @click="openJournal">
          <MoonGlyph name="history"/> 抽取记录
        </button>
      </header>
      <p class="draw-note" v-if="recovered && batch.length" role="status">已找回本次抽取记录</p>
      <template v-if="['choose','sending'].includes(phase)">
        <p class="instruction">{{ phase !== 'sending' ? '轻点一张牌背，让它带领这次相遇' : skipping || reducedMotion ? '正在等待抽取结果' : '正在收拢牌阵' }}</p>
        <InvitationFan :gathering="phase === 'sending'" :settled="skipping || reducedMotion" />
        <div v-if="phase === 'choose'" class="controls">
          <div class="quantities" role="group" aria-label="抽取张数">
            <button v-for="(label,n) in choices" :key="n" :aria-pressed="amount === Number(n)" @click="amount = Number(n)">
              {{ label }}
            </button>
          </div>
          <button v-if="!owner" class="moon-action purchase" :disabled="auth.loading" @click="login">
            {{ auth.loading ? '读取中…' : '登录后抽卡' }} <MoonGlyph name="arrow"/>
          </button>
          <button v-else-if="lastError" class="moon-subtle" @click="refresh">重新读取单价</button>
          <button v-else class="moon-action purchase" :disabled="loading || !price || !enough" @click="confirm(false)">
            <MoonGlyph name="star" solid/>{{ amount === 1 ? '抽一张' : choices[amount] }} <i></i>
            <span>{{ price ? price * amount + ' 积分' : '读取中…' }}</span>
          </button>
          <p v-if="!owner" class="odds">110 款主题等概率抽取，重复获得的牌累计张数。</p>
          <p v-else-if="lastError || error" class="moon-issue" ref="issue" role="alert" tabindex="-1">{{ lastError || error }}</p>
          <p v-else-if="price && !enough" class="moon-issue" role="status">还差 {{ price * amount - auth.credits }} 积分，可先去收藏库看展。</p>
          <p v-else class="odds">110 款主题等概率，选牌背不影响结果。重复只累计张数。</p>
        </div>
        <div v-else class="collecting" role="status">
          <p>正在确认 {{ choices[confirmation.count] }}…</p>
          <button v-if="!skipping && !reducedMotion" @click="skip">跳过动画</button>
        </div>
      </template>
      <section v-else-if="phase === 'turn'" class="reveal">
        <p class="moon-eyebrow">The Unveiling</p>
        <h2>{{ batch.length > 1 ? batch.length + ' 张牌已收入收藏库' : '一张牌已收入收藏库' }}</h2>
        <div class="sealed">
          <MoonWheel/>
          <button ref="sealed" class="seal" aria-label="轻触牌背揭示" @click="reveal">
            <img src="/tarot/cinema/solstice.svg" width="360" height="540" alt="">
          </button>
        </div>
        <button class="moon-action" @click="reveal"><MoonGlyph name="star" solid/>{{ batch.length > 1 ? '逐张揭示' : '点击揭示' }}</button>
        <button class="fast" @click="skip">{{ batch.length > 1 ? '全部揭示' : '跳过动画' }}</button>
      </section>
      <DrawResults v-else-if="phase === 'results'" :items="batch" :immediate="skipping || reducedMotion"
        :recovered="recovered" @finish="finish"/>
      <div v-else-if="phase === 'verifying'" class="verify" role="status">
        <MoonGlyph name="star" solid/> 正在核对本次记录…
      </div>
      <section v-else class="resolve">
        <p class="moon-eyebrow">核对抽取</p>
        <h2>先确认上一次的结果</h2>
        <p role="alert" id="receipt-issue">{{ error }}</p>
        <p>{{ choices[confirmation.count] }} · {{ confirmation.price * confirmation.count }} 积分</p>
        <div>
          <button class="moon-action" ref="checkReceipt" aria-describedby="receipt-issue" @click="verify">再次核对</button>
          <button class="moon-subtle" @click="confirm(true)">按原编号重试</button>
        </div>
        <button class="fast" @click="abandon">结束核对</button>
      </section>
      <DrawJournal v-if="journal" :items="history" :loading="loading" :error="lastError" @refresh="refresh" @close="journal=false" />
      <dialog ref="question" class="draw-check" aria-labelledby="confirm-title">
        <div v-if="quote">
          <p class="moon-eyebrow">{{ cancelling ? '核对记录' : choices[quote.count] }}</p>
          <h2 id="confirm-title">{{ cancelling ? '结束本次核对？' : retrying ? '按原编号重试？' : '确认积分抽取' }}</h2>
          <p v-if="cancelling">结束核对不会撤销已完成的交易。若服务器仍在处理，结果稍后会写入抽取记录。下次抽卡会另外扣费。</p>
          <template v-else>
            <p v-if="retrying">若原交易已完成，将取回那一组牌。若尚未执行，将按原单价提交，只扣一次。</p>
            <p>{{ quote.price }} 积分 × {{ quote.count }} 张，合计 <b>{{ quote.price * quote.count }} 积分</b></p>
            <p>当前余额 {{ auth.credits }} 积分。每次从 110 款主题中等概率独立抽取，可能重复。</p>
          </template>
          <div class="decision">
            <button class="moon-subtle" autofocus @click="question.close()">取消</button>
            <button class="moon-action" @click="approve">{{ cancelling ? '结束核对' : retrying ? '确认重试' : '确认抽取' }}</button>
          </div>
        </div>
      </dialog>
    </div>
  </div>
</template>
<script setup>
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { useAuthStore } from '@/stores/auth'
import { useMoonLibrary } from '@/composables/useMoonLibrary'
import { useMoonMotion } from '@/composables/useMoonMotion'
import MoonWheel from '@/components/moon/MoonWheel.vue'
import MoonSky from '@/components/moon/MoonSky.vue'
import MoonGlyph from '@/components/moon/MoonGlyph.vue'
import InvitationFan from './InvitationFan.vue'
import DrawResults from './DrawResults.vue'
import DrawJournal from './DrawJournal.vue'
import { usePaidDraw } from './usePaidDraw'
import '@/styles/moon-cinema.scss'

const auth = useAuthStore()
const { reducedMotion } = useMoonMotion()
const library = useMoonLibrary()
const { owner, price, loading, lastError, refresh, history } = library
const { phase, batch, confirmation, error, recovered, skipping, reset, verify, submit, skip } = usePaidDraw(library)
const choices = {1:'单抽',5:'五连',10:'十连'}
const amount = ref(1)
const enough = computed(() => price.value * amount.value <= auth.credits)
const journal = ref(false)
const question = ref(null)
const quote = ref(null)
const retrying = ref(false)
const cancelling = ref(false)
const sealed = ref(null)
const issue = ref(null)
const checkReceipt = ref(null)
function login() {
  if (auth.isMatchmakingTrial) auth.requestPermissionDenied()
  else auth.requestLogin('/moonlit-draw')
}
function openJournal() {
  journal.value = true
  refresh()
}
async function ask() {
  await nextTick()
  if (quote.value?.owner === owner.value && !question.value?.open) question.value?.showModal()
}
function confirm(retry) {
  if (!owner.value) return login()
  if (!retry && (loading.value || !price.value || !enough.value)) return
  retrying.value = retry
  cancelling.value = false
  quote.value = retry ? confirmation.value : { owner:owner.value, count:amount.value, price:price.value }
  ask()
}
function abandon() {
  cancelling.value = true
  quote.value = confirmation.value
  ask()
}
function approve() {
  if (!question.value?.open) return
  question.value.close()
  if (cancelling.value) finish()
  else submit(quote.value)
}
function reveal() { phase.value = 'results' }
function finish() {
  reset()
  refresh()
  nextTick(() => document.querySelector('.quantities [aria-pressed="true"]')?.focus({preventScroll:true}))
}
watch(phase, async step => {
  await nextTick()
  if (phase.value !== step || journal.value) return
  if (step === 'turn') sealed.value?.focus({ preventScroll:true })
  if (step === 'uncertain') checkReceipt.value?.focus()
  if (step === 'choose' && error.value) issue.value?.focus()
})
watch(reducedMotion, value => { if (value && ['sending', 'turn'].includes(phase.value)) skip() })
onBeforeUnmount(() => question.value?.close())
</script>
<style scoped>
.draw-scene { position:relative; isolation:isolate; overflow:clip; text-align:center; }
.draw-scene::before { content:''; position:absolute; z-index:-2; inset:0; background:linear-gradient(transparent 56%,#00101e33 69%, #03101c66); }
.ritual { width:100%; margin:auto; display:flex; flex-direction:column; align-items:center; min-height:calc(100svh - var(--nav-space)); }
.mast { display:grid; grid-template-columns:1fr auto 1fr; align-items:center; gap:12px; width:min(1190px,91%); padding:clamp(28px,4.7svh,64px) 0 0; position:relative; z-index:1; }
.mast h1 { font-size:clamp(38px,3.7vw,61px); letter-spacing:.23em; padding-left:.23em; line-height:1.42; grid-column:2; text-shadow:0 3px 24px #113042; }
.mast h1::before, .mast h1::after { content:'✦'; font:18px Georgia,serif; vertical-align:middle; color:var(--honey); }
.mast h1::before { margin-right:23px; }
.mast h1::after { margin-left:22px; }
.mast .purse, .journal-open { display:flex; align-items:center; gap:7px; color:var(--cool); min-height:42px; font-size:14px; }
.mast .purse { grid-column:1; justify-self:start; }
.purse b { font:23px Georgia,serif; font-variant-numeric:tabular-nums; color:var(--ivory); }
.purse svg { color:var(--honey); }
.journal-open { grid-column:3; justify-self:end; }
.journal-open:hover { color:var(--honey); }
.instruction { position:relative; z-index:1; color:#d7e6ef; margin:9px 0 18px; font-size:15px; line-height:1.7; letter-spacing:.1em; }
.controls, .collecting { position:relative; display:grid; justify-items:center; align-content:start; gap:15px; margin:12px 0 clamp(20px,3.7svh,64px); padding:0 20px; }
.controls { width:min(550px,100%); }
.quantities { display:flex; align-items:center; justify-content:space-between; width:min(264px,100%); gap:12px; }
.quantities button { position:relative; color:#e0e9f1; line-height:41px; font-size:16px; letter-spacing:.12em; flex:1; opacity:.85; }
.quantities button[aria-pressed=true], .quantities button:hover { color:var(--honey); opacity:1; }
.quantities button[aria-pressed=true]::before { content:''; position:absolute; inset:auto 3px 0; height:1px; background:linear-gradient(90deg, transparent, var(--honey), transparent); }
.quantities button[aria-pressed=true]::after { content:''; position:absolute; bottom:-2px; left:calc(50% - 2px); width:5px; height:5px; transform:rotate(45deg); background:var(--honey); box-shadow:0 0 9px var(--honey); }
.purchase { width:min(270px,100%); min-height:56px; font-size:18px; letter-spacing:.1em; gap:12px; }
.purchase i { width:1px; height:19px; background:#89541e61; margin:0 6px; }
.purchase span { font-size:16px; letter-spacing:.03em; }
.odds { color:#c4d3db; font-size:13px; line-height:1.75; letter-spacing:.025em; text-shadow:0 1px 8px #000; }
.draw-check { width:408px; padding:33px 30px 26px; text-align:center; }
.draw-check p:not(.moon-eyebrow) { margin:10px 0; color:var(--cool); line-height:1.85; font-size:15px; }
.draw-check b { color:var(--honey); font-weight:500; }
.draw-check h2, .resolve h2 { margin:16px 0 20px; font-size:26px; }
.decision, .resolve div { display:flex; justify-content:center; gap:14px; flex-wrap:wrap; margin-top:27px; }
.decision button { flex:1; padding-inline:10px; }
.moon-eyebrow { justify-content:center; }
.collecting { height:156px; color:var(--honey); padding-top:22px; }
.collecting button, .fast { color:var(--cool); font-size:14px; min-height:42px; text-decoration:underline; text-underline-offset:5px; text-decoration-color:var(--gilt); }
.act-turn .mast, .act-results .mast, .act-verifying .mast, .act-uncertain .mast { padding-top:18px; }
.draw-note { color:var(--honey); font-size:14px; position:relative; z-index:1; }
.reveal, .resolve { display:flex; width:100%; flex-direction:column; align-items:center; justify-content:center; margin:auto; padding:14px 0 22px; }
.reveal h2 { font-size:clamp(23px,2.4vw,38px); margin:15px 0 0; letter-spacing:.1em; position:relative; z-index:1; }
.sealed { position:relative; isolation:isolate; width:min(48vw,31svh,318px); margin:clamp(17px,2.8svh,46px) 0; }
.sealed :deep(.nocturnal-clock) { --dial:240%; mask-image:linear-gradient(transparent,black 21%,black 76%,transparent); }
/* Keep the tap target and keyboard focus ring still while the printed back floats. */
.seal { display:block; width:100%; border-radius:12px; position:relative; }
.seal img { display:block; width:100%; height:auto; pointer-events:none; animation:suspension 3.5s ease-in-out infinite; filter:drop-shadow(0 15px 18px #0007) drop-shadow(0 0 22px #ffc77844); transition:filter .4s; }
.seal:hover img { filter:drop-shadow(0 0 24px #ffc77888) brightness(1.26); }
.reveal .moon-action { width:214px; min-height:52px; font-size:17px; letter-spacing:.08em; }
.reveal .fast { margin-top:9px; }
@keyframes suspension { 50% { transform:perspective(900px) translateY(-7px) rotateY(-7deg); } }
.verify { display:flex; align-items:center; gap:12px; padding:120px 20px; color:var(--honey); margin:auto; }
.resolve { max-width:455px; padding:32px; background:#061728c9; border-radius:16px; border:1px solid var(--gilt); }
.resolve p { line-height:1.85; }
.resolve .fast { margin-top:15px; }
@media(max-height:815px) and (min-width:701px){
  .mast { padding-top:15px; }
  .reveal { padding:6px 0 15px; }
  .reveal h2 { margin-top:0; }
  .reveal .moon-eyebrow { display:none; }
  .sealed { width:min(30svh,243px); margin:16px auto; }
  .reveal .fast { margin-top:3px; }
  .mast h1 { font-size:38px; }
  .instruction { margin:6px 0 17px; }
  .controls, .collecting { margin:5px 0 15px; gap:11px; }
  .purchase { min-height:49px; }
}
@media(max-width:700px) {
  .mast { width:calc(100% - 36px); grid-template-columns:1fr 1fr; padding-top:14px; gap:5px; }
  .mast h1 { grid-column:1/-1; grid-row:2; font-size:clamp(32px,8vw,43px); margin-top:9px; }
  .mast .purse, .journal-open { grid-row:1; font-size:13px; gap:6px; }
  .journal-open { grid-column:2; }
  .mast .purse b { font-size:20px; }
  .mast svg { width:18px; }
  .instruction { font-size:13px; letter-spacing:.06em; }
  .controls, .collecting { margin:20px 0 44px; gap:15px; }
  .purchase { min-height:54px; width:240px; font-size:16px; }
  .odds { font-size:12px; max-width:250px; text-wrap:balance; }
  .resolve { width:calc(100% - 28px); padding:24px 17px; }
  .draw-check { padding-inline:20px; }
}
@media(max-height:750px) and (max-width:700px){
  .mast { padding-top:6px; }
  .mast h1 { margin-top:0; }
  .controls, .collecting { margin:4px 0 22px; gap:11px; }
  .instruction { margin:6px 0 9px; }
  .purchase { min-height:49px; }
  .act-results .mast { padding-top:4px; }
  .reveal .moon-eyebrow { display:none; }
  .reveal h2 { margin-top:0; }
  .reveal { padding-block:0 12px; }
}
</style>
