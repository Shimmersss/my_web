<template>
  <section class="premiere" :class="{ compact, featured: now }" aria-label="放映推荐">
    <Transition name="exposure">
      <CoverArt v-if="now" :key="now.series.id" :series="now.series" plain class="panorama" />
      <img v-else :key="film.id" :src="film.poster" class="panorama" alt="" fetchpriority="high" />
    </Transition>
    <div class="scrim"></div>
    <div class="scene">
      <span v-if="now" class="tag"><i aria-hidden="true"></i>继续观看<span>{{ kindTitle(now.series.kind) }} · {{ now.series.episodes.length }} 集</span></span>
      <span v-else class="tag"><i aria-hidden="true"></i>小站出品<span>原创短片</span></span>
      <div class="intro" :key="now?.series.id || film.id" aria-live="polite">
        <h2>{{ now ? now.series.title : film.title }}</h2>
        <p>{{ now ? episodeTitle(now.ep) : film.description.split('\n')[0] }}</p>
      </div>
      <div class="watch" v-if="now">
        <button @click="$emit('play', now.series, now.ep)" :aria-label="'继续观看' + now.series.title + '第' + now.ep.order + '集'">
          <CineIcon name="play" :size="20" />{{ now.ep.progress ? '继续播放' : '看下一集' }}
        </button>
        <div v-if="position(now.ep)" class="progress">
          <span>{{ elapsed(position(now.ep)) }} / {{ elapsed(duration(now.ep)) }}</span>
          <span class="bar"><i :style="{ width: watched(now.ep) + '%' }"></i></span>
        </div>
        <span v-else>第 {{ now.ep.order }} 集</span>
      </div>
      <div class="watch" v-else>
        <button @click="$emit('play', reel, film)" :aria-label="'播放' + film.title">
          <CineIcon name="play" :size="20" />立即播放
        </button>
        <span>{{ elapsed(film.duration) }}<b>·</b>无声<b>·</b>720p</span>
      </div>
    </div>
    <div class="clips" :class="{ three: resume }" role="group" aria-label="切换推荐">
      <button v-if="resume" aria-label="展示在看作品" :aria-pressed="!!now" @click="selected = null">
        <CoverArt :series="resume.series" plain />
        <span>在看</span>
      </button>
      <button v-for="clip in shorts" :key="clip.id" type="button"
        :aria-label="'展示' + clip.title" :aria-pressed="!now && film.id === clip.id" @click="selected = clip.id">
        <img :src="!now && film.id === clip.id ? clip.poster : '/cinema/' + clip.id + '-320.webp'"
          fetchpriority="low" decoding="async" alt="" />
        <span><em>{{ pad(clip.order) }}</em>{{ clip.title }}</span>
      </button>
    </div>
  </section>
</template>

<script setup>
import { computed, ref, watch } from 'vue'
import { reel, shorts, elapsed, pad, episodeTitle, kindTitle, duration, position, watched } from './catalogue'
import CineIcon from './CineIcon.vue'
import CoverArt from './CoverArt.vue'

const props = defineProps({ resume: Object, compact: Boolean })
defineEmits(['play'])
const selected = ref(null)
const now = computed(() => selected.value ? null : props.resume)
const film = computed(() => shorts.find(clip => clip.id === selected.value) || shorts[0])
watch(() => props.resume?.updated, () => { selected.value = null })
</script>

<style scoped>
.premiere {
  position: relative; isolation: isolate; overflow: hidden; color: #fff; border-radius: var(--frame-radius);
  min-height: clamp(345px, 33.5vw, 460px); padding: clamp(28px, 4.3vw, 64px);
  background: radial-gradient(ellipse at 76% 60%, #376377, transparent 60%), #0b1723;
  display: flex; align-items: center; gap: 30px; justify-content: space-between;
  box-shadow: 0 10px 35px rgba(7, 16, 27, .12);
}
.panorama, .scrim { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; z-index: -2; }
.panorama { object-position: 68% 50%; }
.scrim {
  z-index: -1;
  background: linear-gradient(90deg, #050f1dda 0%, #06101fa1 28%, #06101f38 58%, transparent 85%),
    linear-gradient(0deg, #05101d77, transparent 40%);
}
.scene { flex: 1 1 auto; min-width: 0; max-width: 530px; }
.featured .scrim { background: linear-gradient(90deg, #050f1dde, #06101f77 58%, #06101f26), linear-gradient(0deg,#05101d99,transparent 46%); }
.featured h2, .featured p { display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; overflow-wrap: anywhere; }
.featured h2 { font-size: clamp(29px, 3.4vw, 54px); line-height: 1.32; }
.progress { display: grid; gap: 6px; min-width: 106px; }
.progress .bar { height: 4px; background: #ffffff50; border-radius: 8px; }
.bar i { height: 100%; background: #ffdbb5; border-radius: 8px; }
@media (min-width: 841px) {
  .premiere.compact { min-height: clamp(265px,26vw,360px); padding: clamp(28px, 3.2vw, 48px); }
  .compact .intro { margin-block: 17px 26px; }
  .compact p { margin-top: 8px; }
  .compact .clips.three button { width: clamp(108px, 10.3vw, 146px); }
}
.tag { display: inline-flex; gap: 9px; align-items: center; color: #fff5df; font-size: 13px; font-weight: 500; letter-spacing: .14em; }
.tag span { padding-left: 12px; border-left: 1px solid #ffffff66; line-height: 1.15; letter-spacing: .09em; }
.tag i { width: 14px; height: 14px; border-radius: 50%; border: 1px solid currentColor; box-shadow: inset 0 0 0 2px #0f1d29; background: #ffe5ae; }
.intro { margin: clamp(18px, 2vw, 30px) 0 clamp(25px, 3vw, 46px); text-shadow: 0 2px 18px #08112566; }
h2 { font: 500 clamp(46px, 5.2vw, 76px)/1.17 var(--station-serif); letter-spacing: .04em; }
p { margin-top: 15px; font-size: clamp(14px, 1.16vw, 16px); color: #fffefa; line-height: 1.75; }
.watch, .watch span, .watch button { display: flex; align-items: center; }
.watch { gap: 19px; flex-wrap: wrap; }
.watch button {
  gap: 10px; justify-content: center; padding: 0 26px; height: 48px;
  background: #fff9ed; color: #14212c; border-radius: 12px; font-size: 16px; font-weight: 600;
}
.watch span { gap: 8px; font-size: 13px; font-variant-numeric: tabular-nums; color: #ffffffec; }
.clips { flex: none; align-self: flex-end; display: flex; align-items: flex-end; gap: 12px; margin: 0 -1% -1% 0; }
.clips button {
  position: relative; width: clamp(112px, 11.5vw, 158px); aspect-ratio: 16 / 9;
  border-radius: 12px; background: #06101f; isolation: isolate; color: #fff;
}
.clips button[aria-pressed=true] { box-shadow: 0 0 0 2px #112232, 0 0 0 4px #fff8eb; }
.clips img, .clips .sleeve { width: 100%; height: 100%; display: block; object-fit: cover; border-radius: inherit; }
.clips button::before {
  position: absolute; z-index: 1; content: ''; inset: 0; border-radius: inherit; box-shadow: inset 0 0 0 1px #ffffff4f;
  background: linear-gradient(0deg, #061221e6, transparent 87%);
}
.clips span { position: absolute; z-index: 2; bottom: 10%; left: 9%; font-size: 13px; display: inline-flex; align-items: center; gap: 6px; }
.clips em { font-size: 11px; font-style: normal; color: #ffedcc; }
button:focus-visible { outline: 2px solid #fff; outline-offset: 6px; }
@media (hover:hover) {
  .clips button:hover { transform: translateY(-4px); }
  .watch button:hover { transform: translateY(-2px); background: #fff; box-shadow: 0 8px 25px #08112555; }
}
@media (prefers-reduced-motion: no-preference) {
  .panorama { animation: settle 4.5s var(--desk-ease); }
  .intro { animation: text-in .5s var(--desk-ease); }
  .exposure-enter-active, .exposure-leave-active { transition: opacity .65s ease; }
  .exposure-enter-from, .exposure-leave-to { opacity: 0; }
  @keyframes settle { from { transform: scale(1.045); } }
  @keyframes text-in { from { transform: translateY(10px); opacity: .2; } }
}
@media (max-width: 840px) {
  .premiere { align-items: flex-start; flex-direction: column; gap: 25px; padding: 28px; }
  .scene { flex: 0 1 auto; max-width: 100%; }
  .clips { margin: 0; }
}
@media (max-width: 600px) {
  .premiere { min-height: 0; padding: 0 19px 19px; gap: 26px; }
  .panorama { object-position: 67% 50%; position: absolute; height: 76%; }
  .scrim { background: linear-gradient(0deg,#091524 0%,#091524 25%,#091524ab 53%,transparent 83%); }
  .scene { width: 100%; margin-top: clamp(102px, 32vw, 175px); }
  .tag { font-size: 12px; letter-spacing: .08em; text-shadow: 0 1px 5px #091524; }
  .intro { margin: 10px 0 18px; }
  h2 { font-size: clamp(37px, 11vw, 54px); }
  p { margin-top: 9px; }
  .watch { gap: 12px; }
  .watch button { height: 44px; padding-inline: 17px; font-size: 14px; gap: 7px; }
  .watch span { gap: 5px; font-size: 12px; }
  .clips { width: 100%; }
  .compact .scene { margin-top: clamp(58px, 19vw, 115px); }
  .featured .scrim { background: linear-gradient(0deg,#091524 0%,#091524 25%,#091524bf 60%,#09152422); }
  .clips.three { gap: 9px; }
  .clips.three button { min-height: 47px; }
  .three span { font-size: 12px; }
  .three em { display: none; }
  .progress { min-width: 90px; }
  .clips button { flex: 1; min-width: 0; max-width: 146px; }
}
@media (max-width: 355px) {
  .premiere { padding-inline: 15px; gap: 21px; }
  .watch button { padding-inline: 12px; }
  .watch span { gap: 3px; }
}
</style>
