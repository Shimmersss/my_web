import { onMounted, onScopeDispose, ref, shallowRef } from 'vue'
import { drawMoonlitCard, retrieveMoonlitReceipt } from '@/api'
import { useAuthStore } from '@/stores/auth'
import { useMoonMotion } from '@/composables/useMoonMotion'
import { moonCue } from '@/composables/useMoonSound'
import { readConfirmation, rememberConfirmation, forgetConfirmation, unpackDraw } from './receipt'

export function usePaidDraw(library) {
  const auth = useAuthStore()
  const { reducedMotion } = useMoonMotion()
  const { owner } = library
  const phase = ref('choose')
  const error = ref('')
  const recovered = ref(false)
  const batch = shallowRef([])
  const confirmation = shallowRef(null)
  const skipping = ref(false)
  let alive = true
  let current, finishAnimation, timer

  function active(ticket) {
    return alive && ticket === confirmation.value && ticket.owner === owner.value
  }
  function startRequest() {
    current?.abort()
    current = new AbortController()
    return current.signal
  }
  function reset() {
    if (['sending', 'verifying'].includes(phase.value)) return
    forgetConfirmation(confirmation.value)
    confirmation.value = null
    error.value = ''
    batch.value = []
    recovered.value = false
    skipping.value = false
    phase.value = 'choose'
  }
  function present(ticket, data, isRecovery) {
    if (!active(ticket)) return
    const cards = unpackDraw(data, ticket.count)
    if (!cards) {
      phase.value = 'uncertain'
      error.value = '收到的记录不完整，请核对本次抽取或查看收藏库。'
      return
    }
    batch.value = cards
    recovered.value = isRecovery
    error.value = ''
    library.cancel()
    auth.updateCredits(data.credits)
    library.refresh()
    phase.value = skipping.value || reducedMotion.value ? 'results' : 'turn'
  }
  async function verify() {
    const ticket = confirmation.value
    if (!ticket || !active(ticket) || phase.value === 'verifying') return
    phase.value = 'verifying'
    error.value = ''
    try {
      const { data } = await retrieveMoonlitReceipt(ticket, startRequest())
      if (!active(ticket)) return
      if (data?.confirmed !== false) return present(ticket, data, true)
      error.value = '暂时没有查到本次记录，可能仍在处理。请稍后再核对，或用相同编号重试。'
    } catch (e) {
      if (!active(ticket)) return
      error.value = '连接中断，扣费状态尚未确认。请先核对本次记录。'
      if (e.status === 401 || e.status === 403) auth.refresh({ force: true }).catch(() => {})
    }
    if (active(ticket)) phase.value = 'uncertain'
  }

  function skip() {
    skipping.value = true
    finishAnimation?.()
    if (phase.value === 'turn') phase.value = 'results'
  }
  function gather() {
    if (reducedMotion.value) return Promise.resolve()
    return new Promise(resolve => {
      finishAnimation = () => {
        clearTimeout(timer)
        finishAnimation = undefined
        resolve()
      }
      timer = setTimeout(finishAnimation, 1280)
    })
  }
  // Only the confirmation dialog can enter this method. Recovery never calls it automatically.
  async function submit(quote) {
    const retry = phase.value === 'uncertain'
    if ((!retry && phase.value !== 'choose') || !owner.value || quote.owner !== owner.value) return
    if (!retry) {
      if (!globalThis.crypto?.randomUUID) {
        error.value = '当前环境无法保护抽取记录。请使用 HTTPS 或本机预览。'
        return
      }
      confirmation.value = { ...quote, requestId: crypto.randomUUID() }
      rememberConfirmation(confirmation.value)
    }
    const ticket = confirmation.value
    if (!active(ticket)) return
    library.cancel()
    phase.value = 'sending'
    error.value = ''
    skipping.value = false
    moonCue('shuffle')
    const animation = gather()
    try {
      const { data } = await drawMoonlitCard(ticket, startRequest())
      await animation
      present(ticket, data, false)
    } catch (e) {
      finishAnimation?.()
      if (!active(ticket)) return
      // A network failure can happen after the database commit. First read the ordered receipt.
      if (!e.status || e.status >= 500 || [408, 425, 429].includes(e.status)) return verify()
      if (e.status === 401 || e.status === 403) {
        phase.value = 'uncertain'
        error.value = '登录状态已变化，请重新登录后核对本次记录。'
        auth.refresh({ force: true }).catch(() => {})
        return
      }
      phase.value = 'choose'
      forgetConfirmation(ticket)
      confirmation.value = null
      error.value = e.message || '未能完成抽取，请核对记录。'
      library.refresh()
    }
  }

  onMounted(() => {
    confirmation.value = readConfirmation(owner.value)
    if (confirmation.value) verify()
  })
  onScopeDispose(() => {
    alive = false
    current?.abort()
    finishAnimation?.()
  })
  return { phase, batch, confirmation, error, recovered, skipping, reset, verify, submit, skip }
}
