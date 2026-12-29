import { onBeforeUnmount, ref } from 'vue'
import { isShimmerAndroid } from '@/utils/androidBridge'
import { audioLimit } from './timing'

const mimeTypes = ['audio/webm;codecs=opus', 'audio/ogg;codecs=opus', 'audio/mp4']
const stopTracks = stream => stream?.getTracks().forEach(track => track.stop())

// One owner per capture. A permission prompt can outlive this route, so even
// a successful late reply must close its stream without starting a recorder.
export function useMicrophone() {
  const available = !isShimmerAndroid() && !!(navigator.mediaDevices?.getUserMedia && window.MediaRecorder)
  const recording = ref(false)
  const asking = ref(false)
  const notice = ref('')
  let generation = 0
  let current = null

  function cancel() {
    generation++
    asking.value = false
    recording.value = false
    if (current) {
      const capture = current
      current = null
      stopTracks(capture.stream)
      if (capture.recorder.state !== 'inactive') capture.recorder.stop()
      capture.complete(null)
    }
  }
  onBeforeUnmount(cancel)

  async function begin() {
    if (!available || current || asking.value) return false
    const token = ++generation
    asking.value = true
    notice.value = ''
    let stream
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1 }, video: false })
      if (token !== generation || document.hidden) {
        stopTracks(stream)
        if (token === generation) notice.value = '页面已转入后台，麦克风已关闭。'
        return false
      }
      const mimeType = mimeTypes.find(type => MediaRecorder.isTypeSupported?.(type))
      const recorder = new MediaRecorder(stream, { audioBitsPerSecond: 64000, ...(mimeType ? { mimeType } : {}) })
      const chunks = []
      let resolve, size = 0
      const done = new Promise(settle => { resolve = settle })
      const capture = { recorder, stream, done, closing: false, timer: null, complete }
      function complete(value) {
        clearTimeout(capture.timer)
        stopTracks(stream)
        recorder.ondataavailable = recorder.onerror = recorder.onstop = null
        chunks.length = 0
        resolve(value)
      }
      recorder.ondataavailable = ({ data }) => {
        if (!data.size || token !== generation) return
        size += data.size
        if (size > 16000000) {
          notice.value = '录音超过 16 MB，已关闭麦克风并丢弃录音。计时继续。'
          cancel()
          return
        }
        chunks.push(data)
      }
      recorder.onstop = () => {
        if (token === generation) {
          recording.value = false
          if (!capture.closing) notice.value = '麦克风已中断。保留已有录音，计时继续。'
        }
        complete(chunks.length ? new Blob(chunks, { type: chunks[0].type || recorder.mimeType }) : null)
      }
      recorder.onerror = () => {
        if (token !== generation) return
        notice.value = '录音中断。麦克风已关闭，计时继续。'
        cancel()
      }
      recorder.start(1000)
      current = capture
      recording.value = true
      return true
    } catch (error) {
      stopTracks(stream)
      if (token === generation) {
        notice.value = error.name === 'NotAllowedError'
          ? '没有获得麦克风权限。可关闭录音后开始，或允许使用麦克风再试。'
          : '未能启动麦克风。检查输入设备，或关闭录音后开始。'
      }
      return false
    } finally {
      if (token === generation) asking.value = false
    }
  }

  function pause(value) {
    if (!current || !recording.value) return
    const { stream, recorder } = current
    try {
      for (const track of stream.getAudioTracks()) track.enabled = !value
      if (value && recorder.state === 'recording') recorder.pause()
      else if (!value && recorder.state === 'paused') recorder.resume()
    } catch {
      notice.value = '设备不能暂停录音，已关闭麦克风。'
      stop()
    }
  }
  function stop() {
    if (!current) return null
    const capture = current
    if (!capture.closing && recording.value) {
      capture.closing = true
      recording.value = false
      const { recorder, stream } = capture
      if (recorder.state !== 'inactive') recorder.stop()
      stopTracks(stream)
      // Some interrupted capture devices never dispatch their final stop.
      capture.timer = setTimeout(() => capture.complete(null), 4000)
    }
    return capture.done
  }
  function checkLimit(seconds) {
    if (recording.value && seconds >= audioLimit) {
      notice.value = '已录满 10 分钟，麦克风已关闭。之后只计时。'
      stop()
    }
  }
  async function finish() {
    const capture = current
    if (!capture) return null
    const value = await stop()
    if (current === capture) {
      current = null
      if (!value) notice.value = '没有取得可播放的声音，本次仅保留用时记录。'
    }
    return value
  }
  return { available, asking, recording, notice, begin, pause, finish, cancel, checkLimit }
}
