import { computed, onBeforeUnmount, ref, shallowRef, watch } from 'vue'
import { Chess } from 'chess.js'
import { useConfirmation } from '@/composables/useConfirmation'
import { colorName, counterplay, describe, levels, outcome, pieceName, undoLength } from './chess'
import { progressKey, readStudies, studies } from './studies'

function readProgress() {
  try { return readStudies(localStorage.getItem(progressKey)) }
  catch { return null }
}

export function useChess() {
  const confirm = useConfirmation()
  const mode = ref('coach')
  const human = ref('w')
  const level = ref('steady')
  const studyIndex = ref(0)
  const study = computed(() => studies[studyIndex.value])
  const completed = ref(readProgress() || [])
  const saved = ref(true)
  const flipped = ref(false)
  const guide = ref(false)
  const confirming = ref(false)
  const pending = ref('')
  const failed = ref('')
  const selected = ref('')
  const note = ref('')
  const hint = shallowRef(null)
  const promotion = shallowRef(null)
  const result = shallowRef(null)

  // Only this instance accepts moves and maintains threefold history. The
  // board renders immutable snapshots, including when browsing the score.
  let game = new Chess()
  const initial = ref(game.fen())
  const line = shallowRef([])
  const ply = ref(0)
  const last = computed(() => line.value[ply.value - 1])
  const board = computed(() => new Chess(last.value?.after || initial.value))
  const reviewing = computed(() => ply.value < line.value.length)
  const turn = computed(() => board.value.turn())
  const check = computed(() => board.value.isCheck())
  const coachTurn = computed(() => mode.value === 'coach' && human.value !== turn.value)
  const locked = computed(() => reviewing.value || !!result.value || !!promotion.value || guide.value || confirming.value)
  const canMove = computed(() => !locked.value && !coachTurn.value)
  const undoCount = computed(() => undoLength(line.value, mode.value, human.value))
  const targets = computed(() => selected.value ? board.value.moves({ square: selected.value, verbose: true }) : [])
  const uniqueTargets = computed(() => [...new Set(targets.value.map(move => move.to))])

  const title = computed(() => {
    if (reviewing.value) return '回看第 ' + ply.value + ' / ' + line.value.length + ' 步'
    if (result.value) return mode.value === 'study' ? '将死，解开了！' : result.value.text
    if (failed.value) return '陪练暂时无法计算'
    if (promotion.value) return '选择升变棋子'
    const side = colorName(turn.value) + '方'
    if (pending.value === 'hint') return '正在寻找走法'
    if (coachTurn.value) return '陪练思考中…'
    if (check.value) return side + '被将军'
    if (mode.value === 'study') return side + '走，一步将死'
    return mode.value === 'coach' ? '轮到你了' : '轮到' + side
  })
  const explanation = computed(() => {
    if (reviewing.value) return last.value ? describe(last.value) : '开局位置'
    if (result.value) return mode.value === 'study' ? study.value.lesson : '共走了 ' + line.value.length + ' 步，可在棋谱中逐步回看。'
    if (failed.value) return '检查浏览器是否支持本地计算，再试一次。'
    if (note.value) return note.value
    if (hint.value) return '试试' + describe(hint.value)
    if (selected.value) {
      const name = pieceName(board.value.get(selected.value)) + ' ' + selected.value
      return uniqueTargets.value.length ? name + ' 可走 ' + uniqueTargets.value.length + ' 格。' : name + ' 暂时不能移动。'
    }
    if (mode.value === 'study') return study.value.clue
    if (check.value) return '必须移动王、挡住将军或吃掉进攻的棋子。'
    return last.value ? '上一步 · ' + describe(last.value) : '选一枚棋子，点亮可走的位置。'
  })

  function clear() {
    selected.value = note.value = ''
    hint.value = promotion.value = null
    if (pending.value === 'hint') stop()
  }

  function syncProgress({ key, newValue, oldValue }) {
    if (key !== null && key !== progressKey) return
    const latest = readProgress()
    if (!latest) return
    // Reload on clear, removal or the first saved result after a clear.
    if (newValue === null || (oldValue === null && saved.value)) completed.value = latest
    else completed.value = [...new Set([...latest, ...completed.value])]
  }

  function complete(id) {
    const latest = readProgress()
    if (latest?.length === 0 && saved.value) completed.value = []
    if (completed.value.includes(id)) return
    completed.value = [...new Set([...(latest || []), ...completed.value, id])]
    try {
      localStorage.setItem(progressKey, JSON.stringify(completed.value))
      saved.value = true
    } catch { saved.value = false }
  }

  function commit(move) {
    stop()
    clear()
    if (mode.value === 'study' && !move.san.endsWith('#')) {
      note.value = counterplay(move)
      return
    }
    const played = game.move(move)
    line.value = [...line.value, played]
    ply.value = line.value.length
    result.value = outcome(game)
    if (mode.value === 'study' && result.value) complete(study.value.id)
    resume()
  }

  function choose(square) {
    if (!canMove.value) return
    if (pending.value === 'hint') stop()
    failed.value = note.value = ''
    if (square === selected.value) return clear()
    if (board.value.get(square)?.color === turn.value) {
      hint.value = null
      selected.value = square
      return
    }
    const candidates = targets.value.filter(move => move.to === square)
    if (candidates.length > 1) promotion.value = candidates
    else if (candidates.length === 1) commit(candidates[0])
    else note.value = selected.value ? '这里不能落子，看看标出的格子。' : '先选择一枚' + colorName(turn.value) + '棋。'
  }

  function promote(type) {
    const move = promotion.value?.find(item => item.promotion === type)
    promotion.value = null
    if (move) commit(move)
  }

  function showHint(move) {
    note.value = ''
    selected.value = move.from
    hint.value = move
  }
  function suggest() {
    if (!canMove.value || pending.value) return
    clear()
    if (mode.value === 'study') showHint(game.moves({ verbose: true }).find(move => move.san.endsWith('#')))
    else request('hint')
  }

  // Each request owns its worker. Terminate it on undo, review, mode switch,
  // background or exit. Check both identity and legality before accepting a reply.
  let disposed = false
  let worker
  let timeout
  let delay
  function stop() {
    clearTimeout(delay)
    clearTimeout(timeout)
    worker?.terminate()
    worker = null
    pending.value = ''
  }
  function request(kind) {
    stop()
    failed.value = ''
    pending.value = kind
    const skill = kind === 'hint' ? 'hard' : level.value
    const fen = game.fen()
    const started = performance.now()
    const fail = () => {
      stop()
      failed.value = kind
    }
    try {
      const task = new Worker(new URL('./opponent.worker.js', import.meta.url), { type: 'module' })
      worker = task
      timeout = setTimeout(fail, 3000 + levels.find(l => l.id === skill).ms)
      task.onerror = () => { if (task === worker) fail() }
      task.onmessage = ({ data }) => {
        if (task !== worker) return
        const move = data && game.moves({ verbose: true }).find(m =>
          m.from === data.from && m.to === data.to && m.promotion === data.promotion)
        if (!move || game.fen() !== fen) return fail()
        const wait = kind === 'move' ? Math.max(0, 370 - (performance.now() - started)) : 0
        delay = setTimeout(() => {
          if (task !== worker) return
          stop()
          if (kind === 'hint') showHint(move)
          else commit(move)
        }, wait)
      }
      task.postMessage({ fen, level: skill })
    } catch { fail() }
  }

  function resume() {
    if (!disposed && !document.hidden && !locked.value && coachTurn.value && !pending.value && !failed.value) request('move')
  }
  function retry() {
    const kind = failed.value
    failed.value = ''
    if (kind === 'hint') suggest()
    else resume()
  }

  function seek(index) {
    if (index < 0 || index > line.value.length || mode.value === 'study') return
    stop()
    clear()
    failed.value = ''
    ply.value = index
    resume()
  }
  function undo() {
    if (reviewing.value || !undoCount.value) return
    stop()
    clear()
    const n = undoCount.value
    for (let i = 0; i < n; i++) game.undo()
    line.value = line.value.slice(0, -n)
    ply.value = line.value.length
    result.value = null
    failed.value = ''
    resume()
  }

  async function begin(nextMode = mode.value, side = human.value, index = studyIndex.value) {
    if (confirming.value) return
    stop()
    if (line.value.length && !result.value && mode.value !== 'study') {
      confirming.value = true
      const ok = await confirm('结束当前棋局？', '开始后会清空这一局的棋谱。', '开始新局', '继续下棋')
      confirming.value = false
      if (!ok) return resume()
    }
    clear()
    failed.value = ''
    result.value = null
    mode.value = nextMode
    human.value = side
    studyIndex.value = index
    game = new Chess(nextMode === 'study' ? study.value.fen : undefined)
    flipped.value = nextMode === 'coach' ? side === 'b' : game.turn() === 'b'
    initial.value = game.fen()
    line.value = []
    ply.value = 0
    resume()
  }
  function difficulty(value) {
    stop()
    failed.value = ''
    level.value = value
    resume()
  }
  function visibility() {
    if (document.hidden) stop()
    else resume()
  }
  watch(guide, open => open ? stop() : resume())
  window.addEventListener('storage', syncProgress)
  document.addEventListener('visibilitychange', visibility)
  window.addEventListener('pagehide', stop)
  window.addEventListener('pageshow', resume)
  onBeforeUnmount(() => {
    disposed = true
    stop()
    window.removeEventListener('storage', syncProgress)
    document.removeEventListener('visibilitychange', visibility)
    window.removeEventListener('pagehide', stop)
    window.removeEventListener('pageshow', resume)
  })
  return {
    mode, human, level, study, studyIndex, completed, saved, flipped, guide, pending, failed,
    selected, hint, promotion, result, line, ply, last, board, reviewing, turn, check, canMove,
    undoCount, uniqueTargets, title, explanation, choose, clear, promote, suggest, retry, seek, undo, begin, difficulty
  }
}
