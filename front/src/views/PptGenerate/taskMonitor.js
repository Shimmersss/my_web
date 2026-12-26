// The event stream provides progress. The status endpoint is authoritative for
// settlement and file availability, including after a dropped SSE connection.
export function createPptMonitor({ connect, read, progress, update, connection }) {
  let stream, timer, request, current

  function closeStream() {
    const previous = stream
    stream = undefined
    previous?.close()
  }
  function stop() {
    closeStream()
    clearTimeout(timer)
    request?.abort()
    request = current = undefined
  }
  function start(id) {
    stop()
    current = id
    connection('')
    try {
      const source = connect(id)
      stream = source
      for (const event of ['queued', 'progress']) {
        source.addEventListener(event, payload => {
          if (stream !== source) return
          let data
          try { data = JSON.parse(payload.data) } catch { return }
          if (data && (!data.taskId || data.taskId === id)) progress(event, data)
        })
      }
      const settle = () => {
        if (stream === source) refresh()
      }
      for (const event of ['done', 'task-error', 'cancelled']) source.addEventListener(event, settle)
      source.onerror = () => {
        if (stream !== source) return
        connection('实时连接已断开，正在查询后台状态。')
        refresh()
      }
    } catch { refresh() }
  }
  async function refresh() {
    if (!current) return
    closeStream()
    clearTimeout(timer)
    request?.abort()
    request = new AbortController()
    const { signal } = request
    let data
    try {
      const response = await read(current, signal)
      if (signal.aborted) return
      data = response.data
      if (data?.taskId !== current || !data.status) throw new Error('状态不完整')
    } catch (error) {
      if (signal.aborted) return
      if ([401, 403, 404].includes(error.status)) {
        connection(error.status === 404 ? '任务已过期或不存在。' : '访问权限已变化，请重新登录后查看。')
        return
      }
      connection('暂时无法获取进度，稍后自动重试。')
      timer = setTimeout(refresh, 4500)
      return
    }
    connection('')
    if (['completed', 'error', 'cancelled'].includes(data.status)) stop()
    else timer = setTimeout(refresh, 2500)
    update(data)
  }
  return { start, stop, refresh }
}
