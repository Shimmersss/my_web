import { onBeforeUnmount, ref, shallowRef, watch } from 'vue'

// One cancellable request per panel. Changing accounts or permissions clears prior data immediately.
export function useRemotePanel(fetchData, scope = () => true) {
  const data = shallowRef(null)
  const loading = ref(false)
  const failed = ref(false)
  let pending

  function stop() {
    pending?.abort()
    pending = null
    loading.value = false
  }

  async function load() {
    stop()
    if (!scope()) return
    const request = new AbortController()
    pending = request
    loading.value = true
    failed.value = false
    try {
      const response = await fetchData({ signal: request.signal })
      if (response.code !== 200 || response.data == null) throw new Error('无法读取数据')
      if (request === pending) data.value = response.data
    } catch (error) {
      if (request !== pending) return
      if ([401, 403, 503].includes(error.status)) data.value = null
      failed.value = true
    } finally {
      if (request === pending) {
        pending = null
        loading.value = false
      }
    }
  }

  watch(scope, () => { data.value = null; failed.value = false; load() }, { immediate: true })
  onBeforeUnmount(stop)
  return { data, loading, failed, load, stop }
}
