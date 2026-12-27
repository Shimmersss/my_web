import { computed, onScopeDispose, ref, shallowRef, watch } from 'vue'
import { getMoonlitState } from '@/api'
import { useAuthStore } from '@/stores/auth'
import { cardForResult, collectionCounts } from '@/data/moonlitDeck'

export function useMoonLibrary() {
  const auth = useAuthStore()
  const owner = computed(() => auth.isMatchmakingTrial ? null : auth.user?.id)
  const price = ref(null)
  const loading = ref(false)
  const lastError = ref('')
  const counts = shallowRef({})
  const history = shallowRef([])
  let query

  function cancel() {
    query?.abort()
    query = null
    loading.value = false
  }

  async function refresh() {
    cancel()
    lastError.value = ''
    if (!owner.value) return
    const account = owner.value
    const balance = auth.credits
    query = new AbortController()
    const { signal } = query
    loading.value = true
    try {
      const { data } = await getMoonlitState(account, signal)
      if (signal.aborted || account !== owner.value) return
      if (!Number.isSafeInteger(data?.price) || data.price <= 0) throw new Error('暂时无法读取抽卡单价')
      price.value = data.price
      counts.value = collectionCounts(data.collection)
      history.value = (data.history || []).map(item => ({ ...item, card: cardForResult(item) })).filter(item => item.card)
      if (balance === auth.credits) auth.updateCredits(data.credits)
    } catch (e) {
      if (signal.aborted) return
      lastError.value = e.name === 'AbortError' ? '读取超时，请重试' : e.message || '未能读取收藏'
      if (e.status === 401 || e.status === 403) auth.refresh({ force: true }).catch(() => {})
    } finally {
      if (!signal.aborted) loading.value = false
    }
  }
  watch(owner, () => {
    price.value = null
    history.value = []
    counts.value = {}
    refresh()
  }, { immediate: true, flush: 'sync' })
  watch(() => auth.dailyCheckin?.claimed, (claimed, previous) => {
    if (claimed && previous === false) refresh()
  })
  onScopeDispose(cancel)
  return { owner, price, loading, lastError, counts, history, refresh, cancel }
}
