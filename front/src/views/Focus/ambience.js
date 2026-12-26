import { onBeforeUnmount, reactive } from 'vue'

// Short stereo beds of filtered noise. The buffer is built only after a user
// gesture, mixed by Web Audio, and released when the listener leaves the page.
// There is no soundtrack, microphone permission, audio fetch or background timer.
const rate = 24000
export function noiseBed(context, type) {
  const seconds = type === 'rail' ? 15.4 : 21.8
  const sound = context.createBuffer(2, Math.round(rate * seconds), rate)
  const rail = type === 'rail'
  const rain = type === 'rain'
  for (let side = 0; side < 2; side++) {
    const samples = sound.getChannelData(side)
    let slow = 0, mid = 0, fast = 0, spray = 0, next = 0, swell = 0
    for (let i = 0; i < samples.length; i++) {
      if (i % 96 === 0) {
        const t = i / rate
        const phase = Math.PI * 2 * t / seconds
        const tide = .5 + .5 * Math.sin(phase * 3 + .35 * Math.sin(phase * 5) + side * .14)
        swell = .27 + .57 * tide ** 2 + .1 * Math.cos(phase * 4 - side * .18)
      }
      const noise = 2 * Math.random() - 1
      slow += .024 * (noise - slow)
      mid += .13 * (noise - mid)
      fast += .46 * (noise - fast)
      let value
      if (rail) {
        // Two axles, a short gap and the low rumble of a passing joint.
        const joint = (i / rate + side * .005) % .77
        const impact = Math.exp(-37 * joint) + (joint < .115 ? 0 : .86 * Math.exp(-46 * (joint - .115)))
        value = slow * (1.16 + .54 * swell) + mid * (.17 + .69 * impact) + fast * .28 * impact
      } else if (rain) {
        if (i >= next) {
          spray = .08 + .24 * Math.random()
          next = i + 90 + Math.round(1050 * Math.random())
        }
        spray *= .993
        value = .46 * slow + .26 * mid + (.14 + .04 * swell) * (fast - slow) + spray * (noise - fast)
      } else {
        value = (.51 + 1.38 * swell) * slow + (.08 + .24 * swell) * mid + .23 * swell * swell * (fast - mid)
      }
      const edge = Math.min(1, i / 300, (samples.length - 1 - i) / 300)
      samples[i] = value * edge
    }
  }
  return sound
}

export function useAmbience() {
  let context, current, output
  const state = reactive({
    supported: typeof window.AudioContext === 'function',
    playing: '', volume: 28, busy: false, error: false, toggle, adjust
  })

  function adjust(value) {
    state.volume = Math.max(0, Math.min(100, Number(value) || 0))
    output?.gain.setTargetAtTime(state.volume / 125, context.currentTime, .035)
  }
  function releaseSource() {
    if (!current) return
    current.gain.gain.setTargetAtTime(0, context.currentTime, .06)
    current.source.stop(context.currentTime + .38)
    current = null
    state.playing = ''
  }
  async function toggle(type) {
    if (state.busy || !state.supported) return
    state.error = false
    const stop = state.playing === type
    releaseSource()
    if (stop) return
    state.busy = true
    try {
      if (!context) {
        context = new AudioContext()
        output = context.createGain()
        output.connect(context.destination)
        output.gain.value = state.volume / 125
      }
      const audio = context
      await audio.resume()
      if (audio !== context) return
      const source = audio.createBufferSource()
      const gain = audio.createGain()
      source.buffer = noiseBed(audio, type)
      source.loop = true
      source.connect(gain).connect(output)
      source.onended = () => {
        source.disconnect()
        gain.disconnect()
        if (context === audio && !current) audio.suspend().catch(() => {})
      }
      gain.gain.value = 0
      gain.gain.setTargetAtTime(1, audio.currentTime, .14)
      source.start()
      current = { source, gain }
      state.playing = type
    } catch {
      dispose()
      state.error = true
    } finally { state.busy = false }
  }
  function dispose() {
    context?.close().catch(() => {})
    context = current = output = null
    state.playing = ''
    state.busy = false
  }
  window.addEventListener('pagehide', dispose)
  onBeforeUnmount(() => {
    window.removeEventListener('pagehide', dispose)
    dispose()
  })
  return state
}
