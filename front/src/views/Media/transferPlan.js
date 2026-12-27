// Only the earliest unresolved episode of each series may run. A paused or
// failed episode must not be overtaken by later episodes of its own series.
export function transferPlan(rows) {
  const first = new Set()
  const stopped = new Set()
  const blocked = new Set()
  let next = null
  for (const job of rows) {
    if (!first.has(job.seriesId) && !next && job.status === 'queued') next = job
    if (stopped.has(job.seriesId) && job.status === 'queued') blocked.add(job.key)
    if (job.pause || ['paused', 'failed', 'cancelling'].includes(job.status)) stopped.add(job.seriesId)
    first.add(job.seriesId)
  }
  return { next, blocked }
}
