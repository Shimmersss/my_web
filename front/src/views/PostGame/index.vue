<template>
  <div class="station-width sea-post">
    <header class="title-row">
      <div>
        <h1 class="station-title">海风投递</h1>
        <p>帮站长猫把信送进红邮筒，沿途收集星星邮票。</p>
      </div>
      <button type="button" class="station-action journal" @click="readLetters">
        <n-icon aria-hidden="true" size="20"><MailOpenOutline/></n-icon>海岸回信 <span>{{ received }} / {{ route.length }}</span>
      </button>
    </header>

    <div class="game" ref="game">
      <FlightScene :level="level" :sky-index="day ? level.sky : Math.floor(number / 4)" :aim="aim" :flight="flight" :frame="frame" :phase="phase" :assist="assist"
        @aim="adjust" @act="act"/>
      <section class="letter" aria-labelledby="harbour-name">
        <div class="destination">
          <span class="issue" v-if="day">{{ day.slice(5).replace('-', '/') }}</span>
          <span class="issue" v-else>第 {{ label(number + 1) }} 封</span>
          <h2 id="harbour-name">{{ level.name }}</h2>
          <span class="attempts">{{ attempts }} 次试投</span>
        </div>
        <p class="message" role="status" :class="{ delivered: sent, failed: phase === 'missed' }">{{ message }}</p>
        <div class="sliders">
          <div v-for="field in fields" :key="field.id" class="slider">
            <label :for="'mail-' + field.id">{{ field.name }}</label>
            <output :for="'mail-' + field.id">{{ aim[field.id] }}{{ field.unit }}</output>
            <div class="control">
              <button type="button" :aria-label="'减小' + field.name" :disabled="active || aim[field.id] <= limits[field.id][0]"
                @click="adjust({ [field.id]: aim[field.id] - 1 })"><n-icon aria-hidden="true" size="18"><RemoveOutline/></n-icon></button>
              <input type="range" :id="'mail-' + field.id" :min="limits[field.id][0]" :max="limits[field.id][1]"
                :style="{ '--progress': progress(field.id) }" :value="aim[field.id]" :disabled="active"
                :aria-valuetext="aim[field.id] + field.unit" @input="adjust({ [field.id]: Number($event.target.value) })"/>
              <button type="button" :aria-label="'增大' + field.name" :disabled="active || aim[field.id] >= limits[field.id][1]"
                @click="adjust({ [field.id]: aim[field.id] + 1 })"><n-icon aria-hidden="true" size="18"><AddOutline/></n-icon></button>
            </div>
          </div>
        </div>
        <div class="options">
          <label><input type="checkbox" :checked="assist" :disabled="active" @change="toggleAssist">完整轨迹</label>
          <button type="button" class="retry" @click="retry">
            <n-icon aria-hidden="true" size="17"><RefreshOutline/></n-icon>{{ retryLabel }}
          </button>
        </div>
        <button type="button" class="station-action primary send" @click="act">
          <n-icon aria-hidden="true" size="20">
            <Pause v-if="phase === 'flying'"/><Play v-else-if="phase === 'paused'"/>
            <ArrowForwardOutline v-else-if="sent"/><PaperPlaneOutline v-else/>
          </n-icon>{{ action }}
        </button>
      </section>
    </div>
    <p id="steering">在画面上左右拖调力度，上下拖调仰角。<span>也可选中画面，用方向键微调，空格键投递或暂停。</span></p>

    <section class="itinerary" aria-labelledby="route-title">
      <div class="route-head">
        <h2 id="route-title">沿海邮路</h2>
        <p>送达得一星，每张邮票再加一星。</p>
        <button type="button" class="daily" :aria-pressed="Boolean(day)" @click="toggleDaily">
          <n-icon aria-hidden="true" size="17"><ArrowBackOutline v-if="day"/><FlashOutline v-else/></n-icon>
          {{ day ? '返回邮路' : '今日加急' }}<span v-if="!day && dailyScore">· {{ dailyScore }} 星</span>
        </button>
        <strong><n-icon aria-hidden="true" size="17"><Star/></n-icon>{{ total }} / {{ route.length * 3 }}</strong>
      </div>
      <div class="journey">
        <div v-for="(leg, chapter) in chapters" :key="leg.title" class="leg" :class="'leg-' + chapter">
          <h3>
            <n-icon aria-hidden="true" size="20"><SunnyOutline v-if="!chapter"/><PartlySunnyOutline v-else-if="chapter === 1"/><MoonOutline v-else/></n-icon>
            {{ leg.title }}
          </h3>
          <div class="stops">
            <button v-for="index in leg.stops" :key="index" type="button" class="stop"
              :aria-current="!day && index === number ? 'step' : undefined"
              :aria-label="'第 ' + (index + 1) + ' 封，' + route[index].name + '，' + scoreLabel(index)"
              :title="route[index].name" @click="goTo(index)">
              <span>{{ label(index + 1) }}</span>
              <span class="stamps" aria-hidden="true">
                <n-icon aria-hidden="true" v-for="star in 3" :key="star" size="13" :class="{ earned: star <= scores[index] }">
                  <Star v-if="star <= scores[index]"/><StarOutline v-else/>
                </n-icon>
              </span>
            </button>
          </div>
        </div>
      </div>
      <p class="privacy" role="status">
        <template v-if="expired">这封信已跨日，送达不会覆盖今日星数。返回邮路后可重新进入今日加急。</template>
        <template v-else-if="day">加急信每天北京时间零点换题，今日最高 {{ dailyScore }} 星，单独计分。</template>
        <template v-else>任意选关，不消耗积分。加急信每天更新，单独计分。</template>
        {{ durable ? '最高星数只保存在此浏览器。' : '此浏览器无法保存星数，成绩仅在当前页面有效。' }}
      </p>
    </section>
    <ReplyBook v-if="reading" :scores="scores" :number="number" @close="reading = false" @choose="goTo"/>
  </div>
</template>

<script setup>
import { computed, ref } from 'vue'
import { NIcon } from 'naive-ui'
import {
  AddOutline, ArrowBackOutline, ArrowForwardOutline, FlashOutline, MailOpenOutline, MoonOutline, PaperPlaneOutline, PartlySunnyOutline,
  Pause, Play, RefreshOutline, RemoveOutline, Star, StarOutline, SunnyOutline
} from '@vicons/ionicons5'
import FlightScene from './FlightScene.vue'
import ReplyBook from './ReplyBook.vue'
import { limits } from './flight'
import { legs, route } from './route'
import { useDelivery } from './useDelivery'

const game = ref(null)
const reading = ref(false)
const chapters = legs.map((title, i) => ({ title, stops: Array.from({ length: 4 }, (_, j) => i * 4 + j) }))
const fields = [{ id: 'angle', name: '仰角', unit: '°' }, { id: 'power', name: '力度', unit: '%' }]
const {
  scores, durable, day, expired, dailyScore, number, level, aim, flight, phase, frame, attempts, active, assist,
  play, pause, stop, choose, adjust, switchMail
} = useDelivery()
const label = n => String(n).padStart(2, '0')
const received = computed(() => scores.value.filter(Boolean).length)
const total = computed(() => scores.value.reduce((sum, value) => sum + value, 0))
const sent = computed(() => phase.value === 'sent')
const last = computed(() => number.value === route.length - 1)
const action = computed(() => ({
  ready: '投出信件', flying: '暂停飞行', paused: '继续飞行', missed: '再次投递',
  sent: day.value ? '返回邮路' : last.value ? (received.value === route.length ? '翻阅回信' : '继续投递') : '下一封'
})[phase.value])
const retryLabel = computed(() => active.value ? '收回信件' : sent.value ? '再投一次' : '恢复初始')
const feedback = {
  pier: '撞上栈桥了。试着让信再飞高一点。',
  stone: '被石堤挡住了，调整弧线越过它。',
  balloon: '碰到热气球了，试试从下方穿过。',
  high: '飞得太高啦。把仰角或力度调低些。',
  far: '飞过头啦，试着减小力度。',
  back: '信飞回岸边了，试试把仰角调高些。',
  sea: '信落进海里了。打开完整轨迹再试试。'
}
const message = computed(() => {
  if (sent.value && expired.value) return '这封加急信已送达，跨日后不计入今日星数。'
  if (sent.value) return '送达，获得 ' + flight.value.score + ' 星！' + level.value.letter
  if (phase.value === 'missed') return feedback[flight.value.result]
  if (phase.value === 'paused') return '投递已暂停，继续后会从原处起飞。'
  if (phase.value === 'flying') return day.value ? '加急信正在飞越海湾…' : '信件正飞往' + level.value.name + '…'
  if (!day.value && number.value === 0 && (attempts.value || aim.value !== level.value.start)) {
    return assist.value ? '让信碰到红邮筒。完整轨迹会预告结果。' : '让信碰到红邮筒。勾选完整轨迹可预看落点。'
  }
  return level.value.tip
})
function progress(key) {
  const [min, max] = limits[key]
  return (aim.value[key] - min) * 100 / (max - min) + '%'
}
function scoreLabel(index) {
  return scores.value[index] ? scores.value[index] + ' 星' : '待投递'
}
function showGame(focus) {
  const { top, bottom, height } = game.value.getBoundingClientRect()
  if ((top < 0 || bottom > window.innerHeight) && (focus || height <= window.innerHeight)) {
    game.value.scrollIntoView({ block: height <= window.innerHeight ? 'center' : 'start', behavior: 'instant' })
  }
  if (focus) game.value.querySelector('.scene').focus({ preventScroll: true })
}
function goTo(index) {
  choose(index)
  showGame(true)
}
function toggleDaily() {
  switchMail()
  showGame(true)
}
function readLetters() {
  pause()
  reading.value = true
}
function retry() {
  if (!active.value && !sent.value) adjust(level.value.start)
  stop()
}
function toggleAssist() {
  if (active.value) return
  stop()
  assist.value = !assist.value
}
function act() {
  if (phase.value === 'flying') pause()
  else if (!sent.value) {
    showGame(false)
    play()
  }
  else if (day.value) switchMail()
  else if (!last.value) choose(number.value + 1)
  else if (scores.value.includes(0)) choose(scores.value.indexOf(0))
  else readLetters()
}
</script>

<style scoped src="./post.css"></style>
