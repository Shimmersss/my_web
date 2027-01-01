<template>
  <DialogFrame class="screening" :class="{ windowed }" labelledby="playing-title" @close="dismiss">
    <div ref="surface" class="theatre" :class="{ expanded: fullscreen, immersive, concealed }" @keydown="shortcut" tabindex="-1" :aria-busy="leaving"
      @pointermove="reveal" @pointerdown="wake" @focusin="reveal" @keydown.capture="reveal">
      <header class="title-line">
        <div class="now">
          <span class="signal" :class="{ live: playing }" aria-hidden="true"><i></i><i></i><i></i></span>
          <h2 id="playing-title" class="cine-trim">{{ series.title }}</h2>
          <span v-if="series.remote" class="episode-no">在线</span>
          <span v-else class="episode-no">{{ pad(ep.order) }} / {{ pad(series.episodes.length) }}</span>
        </div>
        <div class="room-actions">
          <button class="chapter-button" :class="{ marked: from != null }" aria-label="章节与循环" title="章节与循环" :aria-expanded="chapterOpen" @click="toggleChapters">
            <CineIcon :name="from != null ? 'loop' : 'time'" /><span>{{ looping ? '循环中' : from != null ? '设终点' : sheet.chapters.length ? '章节' : '片段' }}</span>
          </button>
          <button class="cc" :class="{ loaded: hasSubtitles }" :aria-expanded="subtitleOpen" aria-label="字幕设置" title="字幕设置" @click="toggleSubtitles">
            <span aria-hidden="true">CC</span>
          </button>
          <button class="key-help" :aria-expanded="showHelp" @click="toggleHelp">快捷键</button>
          <button v-if="!fullscreen && !series.remote" class="screen-button" :aria-pressed="!collapsed && !subtitleOpen && !chapterOpen" @click="togglePlaylist" aria-label="剧集列表" title="剧集列表">
            <CineIcon name="list" :size="22" />
          </button>
          <button class="screen-button" aria-label="关闭播放器" title="关闭播放器" @click="close"><CineIcon name="close" :size="24" /></button>
        </div>
      </header>
      <p v-if="showHelp" class="hints">
        <span><kbd>空格</kbd> 播放 / 暂停</span><span><kbd>←</kbd> <kbd>→</kbd> 跳转 5 秒</span>
        <span><kbd>J</kbd> <kbd>L</kbd> 跳转 10 秒</span><span><kbd>M</kbd> 静音</span>
        <span><kbd>F</kbd> 全屏</span><span><kbd>W</kbd> 网页全屏</span><span><kbd>N</kbd> 下一集</span>
        <span><kbd>R</kbd> 设起点 / 设终点 / 取消循环</span>
        <span><kbd>C</kbd> 字幕</span><span><kbd>[</kbd> <kbd>]</kbd> 字幕提前或延迟半秒</span>
        <span><kbd>?</kbd> 收起帮助</span>
      </p>
      <div :class="['auditorium', { wide: collapsed || series.remote || fullscreen || subtitleOpen || chapterOpen }]">
        <div class="screen-rail">
          <div class="screen" @click="screenClick">
            <video ref="video" :key="ep.id" :class="{ resuming }" :src="permitted && stream || undefined" :poster="permitted && poster || undefined"
              preload="metadata" playsinline tabindex="-1" :aria-label="episodeTitle(ep)"
              @loadedmetadata="ready" @timeupdate="tick" @durationchange="measure" @progress="buffer"
              @waiting="waiting = true" @playing="started" @pause="paused" @ended="ended"
              @error="failed" @canplay="canPlay" @seeking="loop.cancel" @seeked="seeked" @ratechange="loop.schedule" @volumechange="volumeChanged" />
            <div v-if="isAudio && permitted" class="sound-art">
              <CoverArt :series="series" />
              <div class="record" :class="{ spinning: playing }"><CineIcon name="audio" :size="30" /></div>
              <p>{{ ep.title }}</p>
            </div>
            <span class="audio-cue" v-if="overlayCue && cueText">{{ cueText }}</span>
            <div v-if="problem" role="alert" class="overlay failure" @click.stop>
              <p>{{ problem }}</p><button @click="retry"><CineIcon name="refresh" /> 重新加载</button>
            </div>
            <div v-else-if="finished" class="overlay choice" @click.stop>
              <button @click="replay"><CineIcon name="refresh" /> 重播</button>
              <button v-if="next" class="bright" @click="switchTo(next)"><CineIcon name="next" /> 下一集</button>
            </div>
            <div v-else-if="waiting && stalled" class="overlay failure" role="status" @click.stop>
              <p>{{ online ? '缓冲时间较长，可以继续等待或重新连接。' : '网络已断开，恢复后可以重新连接。' }}</p>
              <button @click="retry"><CineIcon name="refresh" /> 重新连接</button>
            </div>
            <div v-else-if="waiting" class="overlay pending" role="status"><i></i>{{ online ? '正在缓冲…' : '正在等待网络恢复…' }}</div>
            <button v-else-if="!playing" class="centre-play" @click.stop="toggle" aria-label="播放当前集"><CineIcon name="play" :size="30" /></button>
            <span v-if="cue && !problem" class="cue" role="status">{{ cue }}</span>
          </div>

          <div class="deck">
            <div class="scrub">
              <span class="readout">{{ elapsed(displayTime) }}</span>
              <div class="track" @pointermove="track.preview" @pointerleave="track.hide">
                <div class="buffer" aria-hidden="true">
                  <i v-for="part in parts" :key="part.start" class="buffered"
                    :style="{ left: percent(part.start, length) + '%', width: percent(part.end - part.start, length) + '%' }"></i>
                  <i class="played" :style="{ width: percent(displayTime, length) + '%' }"></i>
                  <span v-for="part in markers" :key="part.start" class="chapter-marker" :style="{left: percent(part.start,length) + '%'}"></span>
                  <span v-if="from != null" :class="['loop-marker', {range:looping}]"
                    :style="{left: percent(from,length)+'%', width: looping ? percent(until-from,length)+'%' : '2px'}"></span>
                </div>
                <input type="range" aria-label="播放进度" :disabled="!length || !!problem"
                  min="0" :max="length || 0" step="0.1" :value="displayTime"
                  :aria-valuetext="current ? elapsed(displayTime) + ' ' + current.title : elapsed(displayTime)"
                  @pointerdown="track.begin" @input="track.input" @change="save()" />
                <output v-if="point != null && length" :style="{ left: point + '%', transform: 'translateX(-' + point + '%)' }" aria-hidden="true">
                  {{ elapsed(length * point / 100) }} {{ pointed?.title }}
                </output>
              </div>
              <span class="readout">{{ elapsed(length) }}</span>
            </div>
            <div class="transport">
              <div class="keys">
                <button class="screen-button" :disabled="!previous" @click="switchTo(previous)" aria-label="上一集" title="上一集"><CineIcon name="previous" /></button>
                <button class="screen-button toggle" :disabled="!!problem" :aria-label="playing ? '暂停' : '播放'" @click="toggle">
                  <CineIcon :name="playing ? 'pause' : 'play'" :size="22" />
                </button>
                <button class="screen-button" :disabled="!next" @click="switchTo(next)" aria-label="下一集" title="下一集"><CineIcon name="next" /></button>
                <template v-if="!series.sample">
                  <button class="screen-button" :aria-label="muted ? '恢复声音' : '静音'" @click="toggleMute">
                    <CineIcon :name="muted || volume === 0 ? 'muted' : 'volume'" :size="21" />
                  </button>
                  <input type="range" aria-label="音量" class="volume" min="0" max="1" step=".05" :value="muted ? 0 : volume" @input="adjustVolume(Number($event.target.value))" />
                </template>
                <span v-else class="silent">无声短片</span>
              </div>
              <div class="keys">
                <select v-model.number="rate" aria-label="播放速度" @change="applyRate">
                  <option v-for="n in [.5, .75, 1, 1.25, 1.5, 1.75, 2]" :key="n" :value="n">{{ n }}×</option>
                </select>
                <button v-if="pipEnabled" class="screen-button" :aria-label="pip ? '退出画中画' : '画中画'" title="画中画" @click="picture">
                  <svg width="20" height="17" viewBox="0 0 24 20" fill="none" stroke="currentColor" aria-hidden="true">
                    <rect x="1" y="1" width="22" height="18" rx="2" stroke-width="1.8" />
                    <rect x="11" y="9" width="9" height="7" rx="1" fill="currentColor" />
                  </svg>
                </button>
                <button v-if="nativeAvailable && !fullscreen" class="screen-button fit-page" aria-label="网页全屏" title="网页全屏 (W)" @click="expand(true)">
                  <svg width="21" height="18" viewBox="0 0 24 20" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">
                    <rect x="1" y="1" width="22" height="18" rx="2" /><path d="M1 6h22" />
                  </svg>
                </button>
                <button class="screen-button" :aria-label="fullscreen ? '退出全屏' : '全屏'"
                  :title="fullscreen ? '退出全屏' : nativeAvailable ? '全屏 (F)' : '网页全屏 (F)'" @click="expand()">
                  <CineIcon :name="fullscreen ? 'exit' : 'fullscreen'" :size="22" />
                </button>
              </div>
            </div>
          </div>

          <ChapterPanel v-if="chapterOpen" :from="from" :until="until" :length="length" :disabled="!length || !!problem"
            :chapters="sheet.chapters" :current="current" @close="chapterOpen = false" @mark="loop.mark" @clear="loop.clear()"
            @repeat="loop.begin" @select="captionJump" />
          <SubtitlePanel :key="ep.id" ref="subtitles" :open="subtitleOpen"
            :overlay="overlayCue" :video="video" :length="length" :native-locked="nativeLocked"
            @state="hasSubtitles = $event" @close="subtitleOpen = false"
            @flash="flash" @overlay-cue="cueText = $event" @jump="captionJump" />
          <div v-if="!fullscreen && !subtitleOpen && !chapterOpen" class="episode-info">
            <div class="episode-heading">
              <h3>{{ ep.title }}</h3>
              <span v-if="bufferedEnd != null && !problem && !finished" class="buffer-note">
                {{ bufferedEnd >= length - .1 ? '已缓冲至片尾' : '已缓冲至 ' + elapsed(bufferedEnd) }}
              </span>
            </div>
            <button v-if="sheet.chapters.length" class="cue-link" @click="toggleChapters">
              <CineIcon name="time" :size="16"/><span>{{ sheet.chapters.length }} 章<span v-if="current"> · {{ current.title }}</span></span>
            </button>
            <p v-if="sheet.text || series.description">{{ sheet.text || series.description }}</p>
            <div v-if="series.remote" class="online-actions">
              <a v-if="sourcePage" :href="sourcePage" target="_blank" rel="noopener noreferrer nofollow" referrerpolicy="no-referrer">查看来源<CineIcon name="external" :size="14" /></a>
              <button v-if="!remoteCopy" @click="cache.choose(series.item, 'cache', series.source.compact)">
                <CineIcon name="down" :size="16" />缓存到片库
              </button>
              <span v-else-if="remoteCopy.seriesId" role="status">已缓存到私人片库</span>
              <template v-else>
                <button v-if="cache.state.active === remoteCopy.id" :disabled="cache.state.pausing" @click="cache.pause(remoteCopy)">
                  <CineIcon name="pause" :size="16" />{{ cache.state.pausing ? '正在暂停' : '暂停缓存' }}
                </button>
                <button v-else-if="cache.position(remoteCopy)" @click="cache.pause(remoteCopy)">
                  <CineIcon name="pause" :size="16" />暂停排队
                </button>
                <button v-else :disabled="!!cache.state.cancelling" @click="cache.resume(remoteCopy)">
                  <CineIcon name="down" :size="16" />{{ cache.state.active ? '加入队列' : '继续缓存' }}
                </button>
                <span role="status">{{ cache.position(remoteCopy) ? '排队第 ' + cache.position(remoteCopy) + ' 位' : Math.floor(100 * remoteCopy.offset / remoteCopy.bytes) + '%' }}</span>
                <span v-if="cache.state.errors[remoteCopy.id]" role="alert">{{ cache.state.errors[remoteCopy.id] }}</span>
              </template>
            </div>
            <p class="sync-warning" v-if="progressError && !series.sample && !series.remote" role="alert">{{ progressError }}</p>
          </div>
        </div>

        <EpisodeRail v-if="!series.remote && !collapsed && !fullscreen && !subtitleOpen && !chapterOpen" v-model:continuous="continuous" :series="series"
          :selected="ep.id" :playing="playing" :finished="finished" @select="switchTo" />
      </div>
    </div>
  </DialogFrame>
</template>

<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { duration, elapsed, episodeTitle, externalLink, localResource, pad, percent, position } from './catalogue'
import DialogFrame from './DialogFrame.vue'
import CineIcon from './CineIcon.vue'
import CoverArt from './CoverArt.vue'
import SubtitlePanel from './SubtitlePanel.vue'
import EpisodeRail from './EpisodeRail.vue'
import ChapterPanel from './ChapterPanel.vue'
import { chapterSheet, chapterAt } from './chapters'
import { usePlayerLoop } from './usePlayerLoop'
import { usePlayerDisplay } from './usePlayerDisplay'
import { usePlayerTrack } from './usePlayerTrack'
import { usePlayerNetwork } from './usePlayerNetwork'

const props = defineProps({
  series: { type: Object, required: true }, initial: { type: String, required: true },
  playback: { type: Object, required: true }, cache: Object, progressError: String, nativeLocked: Boolean
})
const emit = defineEmits(['close', 'progress', 'change'])
const surface = ref()
const subtitles = ref()
const subtitleOpen = ref(false)
const hasSubtitles = ref(false)
const cueText = ref('')
const chapterOpen = ref(false)
const leaving = ref(false)
const video = ref()
const sourcePage = computed(() => externalLink(props.series.source?.url))
const remoteCopy = computed(() => props.series.remote && props.cache?.find(props.series.item.id))
const selected = ref(props.initial)
const index = computed(() => Math.max(0, props.series.episodes.findIndex(e => e.id === selected.value)))
const ep = computed(() => props.series.episodes[index.value])
const previous = computed(() => props.series.episodes[index.value - 1])
const next = computed(() => props.series.episodes[index.value + 1])
const isAudio = computed(() => ep.value.mime?.startsWith('audio/'))
const poster = computed(() => props.series.sample ? ep.value.poster : localResource(props.series.coverUrl))
const stream = computed(() => props.series.sample ? ep.value.streamUrl : localResource(ep.value.streamUrl))
const pipEnabled = computed(() => !isAudio.value && document.pictureInPictureEnabled && !!video.value?.requestPictureInPicture)
const { fullscreen, windowed, nativeAvailable, expand } = usePlayerDisplay({ surface, video, isAudio, flash })
const pip = ref(false)
const continuous = ref(false)
const collapsed = ref(false)
const showHelp = ref(false)
const rate = ref(1)
const volume = ref(1)
const muted = ref(false)
const time = ref(0)
const length = ref(duration(ep.value))
const track = usePlayerTrack({ video, time, length, jump, save })
const { displayTime, point, parts, bufferedEnd, buffer } = track
const playing = ref(false)
const finished = ref(false)
const waiting = ref(true)
const stalled = ref(false)
const problem = ref('')
const immersive = computed(() => fullscreen.value && !subtitleOpen.value && !chapterOpen.value && !showHelp.value)
// Move caption text above the transport while it is visible in fullscreen.
// In normal playback and picture-in-picture the browser owns video captions.
const overlayCue = computed(() => isAudio.value || (immersive.value && !pip.value))
const sheet = computed(() => chapterSheet(ep.value.description, length.value))
const markers = computed(() => sheet.value.chapters.filter(part => part.start > 0))
const current = computed(() => chapterAt(sheet.value.chapters, displayTime.value))
const pointed = computed(() => chapterAt(sheet.value.chapters, length.value * point.value / 100))
const loop = usePlayerLoop({ video, length, jump, play, flash })
const { from, until, active:looping } = loop
const network = usePlayerNetwork({ props, ep, next, time, length, rate, playing, continuous,
  waiting, problem, looping, bufferedEnd, video, leaving })
const { permitted, online } = network
const resuming = ref(false)
const concealed = ref(false)
const attempt = ref(0)
const cue = ref('')
let cueTimer
let stallTimer
let controlsTimer
let tapToReveal = false
let lastCheckpoint = 0
let dirty = false
let disposed = false
let changing = false
let pausedForNavigation
let pendingResume = position(ep.value)

function reveal() {
  clearTimeout(controlsTimer)
  concealed.value = false
  if (immersive.value && playing.value && !waiting.value) {
    controlsTimer = setTimeout(() => {
      if (!surface.value?.querySelector(':focus-visible')) concealed.value = true
    }, 2700)
  }
}
function wake(event) {
  tapToReveal = concealed.value && event.pointerType === 'touch'
  reveal()
}
function screenClick() {
  if (tapToReveal) { tapToReveal = false; return }
  toggle()
}
watch([immersive, playing, waiting], reveal)

watch([waiting, selected, attempt], () => {
  clearTimeout(stallTimer)
  stalled.value = false
  if (waiting.value) stallTimer = setTimeout(() => { stalled.value = true }, 14000)
}, { immediate: true })

function flash(text) {
  clearTimeout(cueTimer)
  cue.value = text
  cueTimer = setTimeout(() => cue.value = '', 2300)
}
function measure() {
  const n = video.value?.duration
  if (Number.isFinite(n) && n > 0) length.value = n
}
function ready() {
  const el = video.value
  if (!el) return
  measure()
  buffer()
  // A seek at loadedmetadata can abort the browser's in-flight cache
  // revalidation. Let the first playable data settle, then seek once.
  if (!(pendingResume >= .5 && pendingResume < length.value - .25)) pendingResume = undefined
  resuming.value = pendingResume != null
  applyRate()
}
function canPlay() {
  const el = video.value
  if (!el || changing || disposed || problem.value) return
  buffer()
  if (pendingResume != null) {
    const resume = pendingResume
    pendingResume = undefined
    try {
      el.currentTime = resume
      time.value = resume
      if (el.seeking) return
    } catch { flash('暂不能跳转，已从头播放') }
    resuming.value = false
  }
  waiting.value = false
}
function started() {
  if (leaving.value) { video.value?.pause(); return }
  if (disposed || changing || !video.value || video.value.seeking || video.value.paused) return
  playing.value = true
  dirty = true
  finished.value = false
  waiting.value = false
  loop.schedule()
}
function paused() {
  loop.cancel()
  const el = video.value
  if (disposed || changing || !el) return
  playing.value = false
  waiting.value = false
  if (!el.ended && !problem.value) {
    // play() can promote a metadata-only preload to a continuous read.
    // Restore the hint on pause without unloading the current frame.
    if (el.paused && el.networkState === el.NETWORK_LOADING) el.preload = 'metadata'
    save()
  }
}
function ended() {
  if (disposed || changing || leaving.value || loop.repeatAtEnd()) return
  playing.value = false
  waiting.value = false
  finished.value = true
  time.value = length.value
  dirty = true
  save(true)
  if (continuous.value && next.value) switchTo(next.value)
}
function failed() {
  if (disposed || changing) return
  resuming.value = false
  track.cancel()
  const code = video.value?.error?.code
  if (code === 1) return
  loop.clear()
  waiting.value = false
  playing.value = false
  problem.value = code === 3 || code === 4
    ? '这段媒体暂时无法解码或读取。请检查权限和文件格式，也可尝试 MP4（H.264）或 WebM。'
    : '读取媒体中断，请检查网络和登录状态后重试。'
}
function tick() {
  const el = video.value
  // load() can queue an empty timeupdate at 0 before metadata arrives.
  if (disposed || changing || leaving.value || !el?.readyState || resuming.value || problem.value) return
  time.value = el.currentTime
  if (el.paused || el.ended || el.seeking) return
  if (looping.value && el.currentTime >= until.value) { loop.schedule(); return }
  dirty = true
  if (Date.now() - lastCheckpoint > 8000) save()
}
function seeked() {
  if (disposed || changing || leaving.value || !video.value) return
  buffer()
  time.value = video.value.currentTime
  if (resuming.value) {
    resuming.value = false
    flash('已回到 ' + elapsed(time.value))
  }
  if (video.value.paused) {
    waiting.value = false
    video.value.preload = 'metadata'
    save()
  } else if (!video.value.ended && video.value.readyState >= 3) {
    // WebKit may deliver its only playing event during the resume seek.
    // Reconcile the controls with the actual element once that seek settles.
    started()
  } else loop.schedule()
}
function save(done = false) {
  const el = video.value
  if (disposed || changing || leaving.value || !dirty || !el?.readyState || resuming.value || !length.value || props.series.sample || props.series.remote) return
  const current = done ? length.value : el.currentTime
  if (!Number.isFinite(current)) return
  dirty = false
  lastCheckpoint = Date.now()
  emit('progress', props.series, ep.value, {
    position: Math.min(length.value, Math.max(0, current)), duration: length.value, finished: done
  })
}
function jump(value) {
  if (leaving.value || !video.value || !length.value || problem.value) return
  resuming.value = false
  finished.value = false
  const desired = Math.min(length.value, Math.max(0, value))
  if (!video.value.readyState) {
    pendingResume = time.value = desired
    return
  }
  pendingResume = undefined
  try {
    loop.seeking(desired)
    video.value.currentTime = desired
    time.value = desired
    dirty = true
  } catch { flash('当前无法快进') }
}
async function play() {
  const el = video.value
  if (!el || disposed || changing || leaving.value || !permitted.value) return
  if (!stream.value) { problem.value = '播放地址不可用。'; waiting.value = false; return }
  try {
    await el.play()
  } catch (e) {
    if (el !== video.value || disposed || e.name === 'AbortError') return
    waiting.value = false
    if (e.name === 'NotAllowedError') flash('请点一下播放')
    else if (!problem.value) failed()
  }
}
function replay() { jump(0); play() }
function captionJump(time) {
  jump(time)
  if (chapterOpen.value) play()
  const dialog = surface.value?.closest('dialog')
  if (dialog) dialog.scrollTop = 0
}
function toggleChapters() {
  chapterOpen.value = !chapterOpen.value
  subtitleOpen.value = showHelp.value = false
}
function toggleSubtitles() {
  subtitleOpen.value = !subtitleOpen.value
  chapterOpen.value = showHelp.value = false
}
function toggleHelp() {
  showHelp.value = !showHelp.value
  chapterOpen.value = subtitleOpen.value = false
}
function togglePlaylist() {
  if (subtitleOpen.value || chapterOpen.value) {
    subtitleOpen.value = chapterOpen.value = false
    collapsed.value = false
  } else collapsed.value = !collapsed.value
}
function toggle() {
  if (problem.value || !video.value || changing) return
  if (finished.value) return replay()
  if (video.value.paused) play()
  else video.value.pause()
}
function volumeChanged() {
  if (!video.value || changing) return
  volume.value = video.value.volume
  muted.value = video.value.muted
}
function adjustVolume(value) {
  if (!video.value) return
  video.value.volume = Math.min(1, Math.max(0, value))
  video.value.muted = video.value.volume === 0
}
function toggleMute() {
  if (!video.value || props.series.sample) return
  if (video.value.volume === 0) adjustVolume(.6)
  else video.value.muted = !video.value.muted
}
function applyRate() {
  if (!video.value) return
  try { video.value.playbackRate = rate.value } catch { rate.value = 1; flash('浏览器不支持这个倍速') }
}
function updatePip() { pip.value = !!document.pictureInPictureElement }
function dismiss() {
  if (windowed.value) expand()
  else close()
}
async function picture() {
  try {
    if (document.pictureInPictureElement) await document.exitPictureInPicture()
    else await video.value.requestPictureInPicture()
  } catch { flash('浏览器未允许画中画') }
}
// load() can reselect the old poster before Vue updates the element.
function detachSource(el) {
  el.removeAttribute('poster')
  el.removeAttribute('src')
}
function release() {
  network.reset()
  const el = video.value
  if (!el) return
  if (document.pictureInPictureElement === el) document.exitPictureInPicture().catch(() => {})
  el.pause()
  detachSource(el)
  el.load()
}
function switchTo(item) {
  if (disposed || changing || leaving.value || !item) return
  if (item.id === ep.value.id) return toggle()
  save()
  pendingResume = position(item)
  resuming.value = false
  track.reset()
  loop.clear()
  changing = true
  release()
  subtitleOpen.value = hasSubtitles.value = chapterOpen.value = false
  cueText.value = ''
  selected.value = item.id
  emit('change', item.id)
  time.value = 0
  length.value = duration(item)
  dirty = false
  playing.value = finished.value = false
  waiting.value = true
  problem.value = cue.value = ''
  nextTick(prepare)
}
// A reconnect is still the same episode. Retain the media element, its
// local text tracks, playback settings and A/B markers.
function retry() {
  const el = video.value
  if (!el || disposed || changing || leaving.value) return
  pendingResume ??= el.currentTime || time.value
  changing = true
  dirty = playing.value = finished.value = resuming.value = false
  problem.value = cue.value = ''
  waiting.value = true
  attempt.value++
  loop.cancel()
  track.reset()
  network.reset()
  if (!permitted.value) detachSource(el)
  el.load()
  nextTick(prepare)
}
async function prepare() {
  if (disposed || !video.value) return
  changing = false
  if (!permitted.value && !await network.authorize()) return
  if (changing || disposed || !video.value) return
  lastCheckpoint = Date.now()
  video.value.volume = volume.value
  video.value.muted = muted.value
  applyRate()
  play()
  surface.value?.focus({ preventScroll: true })
}
function shortcut(e) {
  if (leaving.value || e.ctrlKey || e.metaKey || e.altKey || e.target.closest('input,select,textarea,[contenteditable]')) return
  if (e.key === ' ' && e.target.closest('button')) return
  const actions = {
    ' ': toggle, k: toggle, ArrowLeft: () => jump(time.value - 5), ArrowRight: () => jump(time.value + 5),
    j: () => jump(time.value - 10), l: () => jump(time.value + 10), m: toggleMute,
    f: expand, w: () => expand(true), n: () => switchTo(next.value),
    r: loop.mark,
    c: () => { if (!subtitles.value?.toggle()) toggleSubtitles() },
    '[': () => subtitles.value?.shift(-500), ']': () => subtitles.value?.shift(500),
    '?': toggleHelp
  }
  const key = e.key.length === 1 ? e.key.toLowerCase() : e.key
  if (Object.hasOwn(actions, key)) {
    e.preventDefault()
    if (!e.repeat || ['ArrowLeft', 'ArrowRight', 'j', 'l'].includes(key)) actions[key]()
  }
}
function close() { save(); emit('close') }
function checkpoint() { save() }
function quiesce() {
  if (leaving.value || disposed) return
  const el = video.value
  pausedForNavigation = el && !el.paused && !el.ended ? el : null
  track.cancel()
  loop.cancel()
  el?.pause()
  save()
  leaving.value = true
}
function thaw() {
  if (!leaving.value || disposed) return
  leaving.value = false
  if (pausedForNavigation && pausedForNavigation === video.value) play()
  pausedForNavigation = null
}
defineExpose({ checkpoint, quiesce, thaw })
function visibility() { if (document.hidden) { track.cancel(); save() } }
onMounted(() => {
  document.addEventListener('enterpictureinpicture', updatePip, true)
  document.addEventListener('leavepictureinpicture', updatePip, true)
  document.addEventListener('visibilitychange', visibility)
  window.addEventListener('pagehide', checkpoint)
  prepare()
})
onBeforeUnmount(() => {
  disposed = true
  clearTimeout(cueTimer)
  clearTimeout(stallTimer)
  clearTimeout(controlsTimer)
  document.removeEventListener('enterpictureinpicture', updatePip, true)
  document.removeEventListener('leavepictureinpicture', updatePip, true)
  document.removeEventListener('visibilitychange', visibility)
  window.removeEventListener('pagehide', checkpoint)
  release()
})
</script>

<style scoped lang="scss" src="./player.scss"></style>
