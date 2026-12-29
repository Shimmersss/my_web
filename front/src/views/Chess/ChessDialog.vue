<template>
  <dialog ref="modal" :class="{ compact: promotion }" aria-labelledby="chess-dialog-title" @cancel.prevent="close()">
    <header>
      <h2 id="chess-dialog-title">{{ promotion ? '兵的升变' : '国际象棋图鉴' }}</h2>
      <button type="button" aria-label="关闭" class="dismiss" @click="close()"><n-icon aria-hidden="true" size="22"><CloseOutline /></n-icon></button>
    </header>
    <template v-if="promotion">
      <p>兵已抵达底线，选一枚棋子替换它。</p>
      <div class="options">
        <button v-for="type in ['q','r','b','n']" :key="type" type="button" :autofocus="type === 'q'"
          :aria-label="'升为' + pieces[type]" @click="close(type)">
          <ChessPiece :color="promotion[0].color" :type="type" />{{ pieces[type] }}
        </button>
      </div>
    </template>
    <template v-else>
      <p>白方先走，双方轮流走一步。让对方的王受到攻击且无路可解，就赢了。</p>
      <div class="options">
        <button v-for="(name, type) in pieces" :key="type" type="button" :aria-pressed="type === selected" @click="selected = type">
          <ChessPiece :type="type" color="w" />{{ name }}
        </button>
      </div>
      <div class="example">
        <div class="sample" aria-hidden="true">
          <div v-for="tile in demo" :key="tile.square" :class="{ dark: tile.dark, source: tile.source, legal: tile.legal }">
            <ChessPiece v-if="tile.piece" :type="tile.piece.type" :color="tile.piece.color" />
          </div>
        </div>
        <div role="status">
          <h3>{{ pieces[selected] }}{{ values[selected] ? ' · 约 ' + values[selected] + ' 分' : '' }}</h3>
          <p>{{ lessons[selected] }}</p>
        </div>
      </div>
      <details v-for="row in notes" :key="row[0]">
        <summary>{{ row[0] }}</summary>
        <p>{{ row[1] }}</p>
      </details>
    </template>
  </dialog>
</template>
<script setup>
import { computed, onMounted, ref } from 'vue'
import { Chess, SQUARES } from 'chess.js'
import { NIcon } from 'naive-ui'
import { CloseOutline } from '@vicons/ionicons5'
import { pieces, values } from './chess'
import ChessPiece from './ChessPiece.vue'

defineProps({ promotion: Array })
const emit = defineEmits(['close'])
const modal = ref(null)
const selected = ref('n')
const lessons = {
  k: '每次向任意方向走一格，不能走到对手能攻击的格子。王被将军时，必须立刻解除威胁。',
  q: '横、竖或斜走任意格，不能越子。后能控制许多格子，开局别让它独自深入。',
  r: '沿横线或竖线走任意格，不能越子。兵让出通道后，车的威力会更大。',
  b: '沿斜线走任意格，不能越子。同一枚象始终在同一种颜色的格子上。',
  n: '先朝一个方向走两格，再向侧面走一格。马能越过其他棋子，站在中心时最多能去八个格子。',
  p: '向前走一格，初始位置可直走两格，前方必须空着。吃子时斜向前走一格，图中的黑兵就能被吃掉。'
}
const notes = [
  ['将军、将死与和棋', '王被攻击就是将军。移王、挡住攻击或吃掉攻击者都无法解围时，就是将死。未被将军却无合法走法为逼和。本桌依规则库自动判定子力不足、三次重复局面和连续五十回合无吃子也无兵移动的和棋。'],
  ['王车易位', '王和同侧的车都没移动过，中间没有棋子。王未被将军，也不能经过或停在被攻击的格子。把王向车移动两格，车会自动落到王经过的格子。'],
  ['吃过路兵', '对手的兵从原位走了两格，恰好停在己方兵旁边。仅在紧接着的一步中，己方兵可斜进对方兵经过的空格，吃掉它。'],
  ['兵的升变', '兵抵达对面底线时，必须升为同色的后、车、象或马。即使原来的后还在，也可以再升一个后。'],
  ['棋谱和键盘操作', 'K、Q、R、B、N 分别代表王、后、车、象、马，兵省略字母。× 或 x 表示吃子，+ 表示将军，# 表示将死。O-O 为短易位，O-O-O 为长易位。按 Tab 进入棋盘，方向键移动，回车或空格选子与落子，Esc 取消。']
]

const demo = computed(() => {
  const game = new Chess()
  game.clear()
  const from = selected.value === 'p' ? 'd2' : 'd4'
  game.put({ type: 'k', color: 'b' }, 'h6')
  if (selected.value !== 'k') game.put({ type: 'k', color: 'w' }, 'b1')
  if (selected.value === 'p') game.put({ type: 'p', color: 'b' }, 'e3')
  game.put({ type: selected.value, color: 'w' }, from)
  const targets = game.moves({ square: from, verbose: true }).map(move => move.to)
  return SQUARES.map(square => ({
    square, source: square === from, dark: game.squareColor(square) === 'dark',
    piece: game.get(square), legal: targets.includes(square)
  }))
})
function close(type) {
  modal.value.close()
  emit('close', type)
}
onMounted(() => modal.value.showModal())
</script>
<style scoped>
dialog {
  width: min(620px, 94vw); margin: auto; padding: 19px 23px 24px; max-width: none; max-height: 90vh; max-height: 90dvh;
  border: 1px solid var(--desk-border); border-radius: 20px; background: var(--desk-surface);
  color: var(--desk-text); overscroll-behavior: contain; box-shadow: 0 20px 80px #00162446;
}
dialog::backdrop { background: #0b212d99; backdrop-filter: blur(5px); }
.compact { width: min(420px, 94vw); }
header, .options, .example { display: flex; align-items: center; }
header { justify-content: space-between; margin-bottom: 8px; }
h2 { font: 600 25px/1.4 var(--station-serif); }
button { border: 0; display: grid; place-items: center; background: none; color: inherit; cursor: pointer; border-radius: 12px; }
.dismiss { width: 40px; height: 40px; }
p { color: var(--desk-muted); font-size: 14px; line-height: 1.8; }
.options { gap: 6px; margin-top: 16px; }
.options button { flex: 1; font-size: 15px; padding: 6px 0; min-width: 0; background: var(--desk-soft); }
.options button:hover, .dismiss:hover { background: var(--desk-tint); }
.options button[aria-pressed=true] { background: var(--station-teal-soft); color: var(--station-teal); box-shadow: inset 0 0 0 2px; }
.options .figure { width: 90%; max-width: 52px; }
.example { padding: 19px 0; gap: 20px; }
.sample { display: grid; grid-template: repeat(8,1fr) / repeat(8,1fr); flex: 0 0 42%; aspect-ratio: 1; border-radius: 7px; overflow: hidden; }
.sample > div { position: relative; background: #f2e4c5; display: grid; min-width: 0; min-height: 0; }
.sample .figure { width: 100%; position: absolute; }
.sample .dark { background: #77a59b; }
.sample .source { background: #ffc357; }
.sample .legal::after { content:''; width: 27%; aspect-ratio: 1; place-self: center; background: #12584f; border-radius: 50%; position: absolute; }
.sample .legal:has(svg)::after { width: 84%; border: 2px solid #ad4223; background: transparent; }
h3 { font-size: 17px; margin-bottom: 8px; }
details { border-top: 1px solid var(--desk-border); padding: 11px 0; }
summary { cursor: pointer; font-weight: 600; font-size: 15px; }
details p { margin-top: 8px; }
@media(max-width: 520px) {
  dialog { padding: 12px 14px; }
  .options { gap: 3px; }
  .options button { border-radius: 8px; font-size: 14px; }
  .example { flex-direction: column; align-items: flex-start; gap: 10px; padding: 14px 0; }
  .sample { flex: none; width: min(220px,76%); margin-inline: auto; }
  h3 { margin-bottom: 3px; }
}
</style>
