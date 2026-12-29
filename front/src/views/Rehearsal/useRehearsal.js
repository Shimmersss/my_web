import { computed, onBeforeUnmount, onMounted, ref, shallowRef, nextTick } from 'vue'
import { elapsed, startRun, transition, summary, maxDuration } from './timing'
import { useMicrophone } from './useMicrophone'

export function useRehearsal(sections, changed) {
  const mic = useMicrophone()
  const withVoice = ref(false)
  const audio = shallowRef(null)
  const phase = ref('plan')
  const page = ref(0)
  const single = ref(null)
  const run = shallowRef(null)
  const finishing = ref(false)
  const tick = ref(0)
  const reason = ref('')
  const result = shallowRef(null)
  const previous = shallowRef(null)
  let full = null
  let timer
  let disposed = false
  const live = computed(() => phase.value === 'live')
  const paused = computed(() => live.value && run.value?.activeSince === null)
  const inScope = computed(() => single.value === null ? sections.value.map((_, i) => i) : [single.value])
  const planned = computed(() => inScope.value.reduce((sum, i) => sum + Number(sections.value[i].target || 0), 0))
  const measured = computed(() => run.value ? elapsed(run.value, tick.value) : { total: 0, page: 0 })
  const overlay = '.n-modal, .n-drawer, dialog[open], [aria-modal="true"]'

  function pauseForDialog() {
    if (live.value && !paused.value && document.querySelector(overlay)) {
      togglePause('打开弹窗时已自动暂停。准备好后点「继续」。')
    }
  }

  function focusTop() {
    nextTick(() => {
      document.getElementById('main-content')?.focus({ preventScroll: true })
      window.scrollTo(0, 0)
    })
  }
  function update() {
    pauseForDialog()
    if (paused.value) return
    tick.value = performance.now()
    mic.checkLimit(measured.value.total)
    if (measured.value.total >= maxDuration) {
      reason.value = '已练满两小时，已结束本轮。'
      finish()
    }
  }
  function animate() {
    clearInterval(timer)
    timer = setInterval(update, 120)
  }
  function checkpoint(index, pause) {
    const now = performance.now()
    run.value = transition(run.value, now, index, pause)
    tick.value = now
  }
  function go(index) {
    if (!Number.isInteger(index) || !inScope.value.includes(index) || index === page.value || finishing.value) return
    if (live.value) checkpoint(index, paused.value)
    page.value = index
  }
  async function start() {
    if (phase.value !== 'plan' || mic.asking.value || disposed || !sections.value.length) return
    mic.notice.value = ''
    if (withVoice.value && !await mic.begin()) return
    if (disposed || document.hidden || phase.value !== 'plan' || document.querySelector(overlay)) {
      mic.cancel()
      return
    }
    changed()
    reason.value = ''
    audio.value = null
    result.value = null
    page.value = inScope.value[0]
    tick.value = performance.now()
    run.value = startRun(inScope.value, tick.value)
    phase.value = 'live'
    animate()
    if (!document.hasFocus()) pauseCapture()
    focusTop()
  }
  function togglePause(because = '') {
    if (!live.value || finishing.value) return
    const pause = !paused.value
    if (!pause && (document.hidden || document.querySelector(overlay))) return
    checkpoint(page.value, pause)
    mic.pause(pause)
    reason.value = pause ? because : ''
    if (pause) clearInterval(timer)
    else animate()
  }
  function hide() {
    if (document.hidden && live.value && !paused.value) togglePause('离开页面时已自动暂停。')
    if (document.hidden && mic.asking.value) {
      mic.cancel()
      mic.notice.value = '录音请求已取消，请回到本页后重新开始。'
    }
  }
  // A recorder can stay visible while the user switches windows. Pause the
  // microphone in that case too. A permission prompt itself may blur the tab,
  // so only inspect focus when recording has actually started.
  function pauseCapture() {
    if (live.value && mic.recording.value && !paused.value) {
      togglePause('录音窗口已失去焦点，麦克风和计时已暂停。')
    }
  }
  async function finish() {
    if (!live.value || finishing.value) return
    finishing.value = true
    clearInterval(timer)
    checkpoint(page.value, true)
    const data = await mic.finish()
    if (disposed) return
    audio.value = data
    previous.value = full
    result.value = summary(run.value, sections.value)
    if (!result.value.single) full = result.value
    phase.value = 'report'
    run.value = null
    finishing.value = false
    withVoice.value = false
    focusTop()
  }
  function prepare(index) {
    if (phase.value !== 'report') return
    single.value = index
    page.value = index ?? 0
    phase.value = 'plan'
    reason.value = mic.notice.value = ''
    focusTop()
  }
  function report() {
    if (result.value && !mic.asking.value) {
      phase.value = 'report'
      focusTop()
    }
  }
  onMounted(() => {
    window.addEventListener('blur', pauseCapture)
    document.addEventListener('visibilitychange', hide)
    document.addEventListener('focusin', pauseForDialog, true)
  })
  onBeforeUnmount(() => {
    disposed = true
    clearInterval(timer)
    window.removeEventListener('blur', pauseCapture)
    document.removeEventListener('visibilitychange', hide)
    document.removeEventListener('focusin', pauseForDialog, true)
    audio.value = null
  })

  return {
    withVoice, audio, phase, page, single, finishing, reason, result, previous,
    live, paused, planned, measured, go, start, togglePause, finish, prepare, report,
    micAvailable: mic.available, micNotice: mic.notice, recording: mic.recording,
    asking: mic.asking, cancelMic: mic.cancel
  }
}
