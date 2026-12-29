import { computed, onBeforeUnmount, ref, shallowRef, watch } from 'vue'
import { useConfirmation } from '@/composables/useConfirmation'
import { cutPuzzle, newGame } from './puzzle'

export function useRound(props) {
  const { shelf, count, scene } = props
  const confirm = useConfirmation()
  const read = () => shelf.read(scene.id, count)
  const game = ref()
  const board = shallowRef()
  const elapsed = ref(0)
  const started = ref(false)
  const paused = ref(false)
  const confirming = ref(false)
  const stale = ref(false)
  const record = ref(false)
  let revision
  let ticker
  let since

  function load(saved = read()) {
    // Disarm the previous run before accepting a different tab's revision.
    // Its synchronous pause watcher must not save the discarded game.
    clearInterval(ticker)
    since = null
    revision = JSON.stringify(saved)
    stale.value = started.value = paused.value = record.value = false
    game.value = saved || newGame(count)
    elapsed.value = game.value.elapsed
    board.value = cutPuzzle(count, game.value.seed)
    for (const id of game.value.placed) board.value.place(id, id)
  }
  load()
  const solved = computed(() => game.value.placed.length === count && board.value.solved())
  const running = computed(() => started.value && !paused.value && !props.album && !confirming.value && !solved.value)

  // Another tab may hold the same puzzle. An old tab must not replace a
  // different cut, undo moves or roll back a record on background/close.
  function save() {
    if (revision !== JSON.stringify(read())) {
      stale.value = true
      return
    }
    sample()
    game.value.elapsed = elapsed.value
    shelf.save(scene.id, count, game.value)
    revision = JSON.stringify(game.value)
  }

  function sample() {
    if (since != null) elapsed.value = Math.floor(performance.now() - since)
  }
  function stop() {
    if (since == null) return
    sample()
    since = null
    clearInterval(ticker)
    if (!solved.value) save()
  }
  watch(running, play => {
    if (!play) return stop()
    since = performance.now() - elapsed.value
    ticker = setInterval(sample, 250)
  }, { flush: 'sync' })

  function place(id, slot) {
    if (!running.value) return false
    const success = board.value.place(id, slot)
    if (success) game.value.placed.push(id)
    else game.value.misses++
    if (solved.value) {
      elapsed.value = Math.max(1, elapsed.value)
      if (!game.value.best || elapsed.value < game.value.best) {
        record.value = !!game.value.best
        game.value.best = elapsed.value
      }
    }
    save()
    return success
  }

  async function restart() {
    if (confirming.value) return
    if (!solved.value && (started.value || game.value.placed.length)) {
      confirming.value = true
      const accepted = await confirm('重新拼这幅图？', '会换一套切法并清零本局进度，保留最快用时。', '重新开始', '继续拼')
      confirming.value = false
      if (!accepted) return
    }
    if (revision !== JSON.stringify(read())) {
      stale.value = true
      return
    }
    started.value = false
    paused.value = record.value = false
    game.value = newGame(count, game.value)
    board.value = cutPuzzle(count, game.value.seed)
    elapsed.value = 0
    save()
  }

  function hide() {
    if (started.value && !solved.value) paused.value = true
  }
  function visibility() {
    if (document.hidden) hide()
  }
  window.addEventListener('pagehide', hide)
  document.addEventListener('visibilitychange', visibility)
  onBeforeUnmount(() => {
    stop()
    window.removeEventListener('pagehide', hide)
    document.removeEventListener('visibilitychange', visibility)
  })
  return { game, board, elapsed, started, paused, stale, solved, record, restart, save, place, load }
}
