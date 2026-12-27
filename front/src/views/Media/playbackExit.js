import { nextTick } from 'vue'

// A route can be refused by a later guard, replaced, or fail to load. Only
// the still-mounted player that agreed to wait may resume after that attempt.
export function playbackExit(router, shelf, getPlayer, confirmLoss) {
  let leaving

  function thaw(ticket) {
    if (!ticket || leaving !== ticket) return
    leaving = null
    if (!shelf.signal.aborted && ticket.dialog === getPlayer()) ticket.dialog?.thaw()
  }

  async function leave(to) {
    const ticket = { to, dialog: getPlayer() }
    const paused = leaving?.dialog === ticket.dialog
    leaving = ticket
    if (!paused) ticket.dialog?.quiesce()
    const saved = await shelf.pending()
    if (shelf.signal.aborted) return
    if (leaving !== ticket) return false
    if (!saved && !confirmLoss()) {
      thaw(ticket)
      return false
    }
  }

  const removeAfter = router.afterEach((to, from, failure) => {
    const ticket = leaving
    if (!ticket || ticket.to !== to) return
    if (failure) thaw(ticket)
    else nextTick(() => thaw(ticket))
  })
  const removeError = router.onError((error, to) => {
    if (leaving?.to === to) thaw(leaving)
  })
  shelf.signal.addEventListener('abort', () => {
    leaving = null
    removeAfter()
    removeError()
  }, { once: true })
  return leave
}
