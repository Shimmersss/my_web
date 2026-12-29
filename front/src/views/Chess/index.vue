<template>
  <div class="station-width chess">
    <header class="heading">
      <div><h1 class="station-title">海湾棋桌</h1><span>国际象棋</span></div>
      <button type="button" class="station-action" @click="guide = true">
        <n-icon aria-hidden="true" size="19"><BookOutline /></n-icon>玩法图鉴
      </button>
      <button type="button" class="station-action primary" @click="begin()">
        <n-icon aria-hidden="true" size="19"><RefreshOutline /></n-icon>{{ mode === 'study' ? '重试' : '新一局' }}
      </button>
    </header>

    <div class="layout">
      <section class="panel options" :class="{ coaching: mode === 'coach' }" aria-label="对局设置">
        <div class="modes" role="group" aria-label="对局模式">
          <button v-for="item in modes" :key="item.id" type="button" :aria-pressed="mode === item.id"
            @click="mode !== item.id && begin(item.id)">{{ item.title }}</button>
        </div>
        <template v-if="mode === 'coach'">
          <div class="setting">
            <span>执子</span>
            <div role="group" aria-label="执子方">
              <button v-for="(label, side) of { w: '白方先手', b: '黑方后手' }" :key="side" type="button"
                :aria-pressed="human === side" :aria-label="label" @click="side !== human && begin('coach', side)">
                <span class="full-name">{{ label }}</span><span class="short-name">{{ side === 'w' ? '执白' : '执黑' }}</span>
              </button>
            </div>
          </div>
          <div class="setting">
            <span>难度</span>
            <div role="group" aria-label="陪练难度">
              <button v-for="option in levels" :key="option.id" type="button" :aria-pressed="level === option.id"
                @click="option.id !== level && difficulty(option.id)">{{ option.label }}</button>
            </div>
          </div>
        </template>
        <div v-else-if="mode === 'study'" class="study-head">
          <button type="button" aria-label="上一题" @click="advance(-1)"><n-icon aria-hidden="true" size="20"><ChevronBack /></n-icon></button>
          <h2><small>{{ studyIndex + 1 }} / {{ studies.length }}</small>{{ study.title }}</h2>
          <button type="button" aria-label="下一题" @click="advance(1)"><n-icon aria-hidden="true" size="20"><ChevronForward /></n-icon></button>
        </div>
        <p v-else class="pairing">两人在同一台设备上轮流走棋。白方先行，交给对手时可以翻转棋盘。</p>
      </section>

      <ChessBoard class="board-area" :board="board" :mode="mode" :human="human" :targets="uniqueTargets"
        :selected="selected" :enabled="canMove" :flipped="flipped" :hint="hint" :last="last"
        :history="line.slice(0, ply)" :ended="!!result && !reviewing" :reviewing="reviewing" @choose="choose" @clear="clear" />

      <section class="panel advice" :class="{ alert: check && !reviewing, finished: result && !reviewing }" aria-label="局面提示">
        <div role="status">
          <h2><i :class="{ thinking: pending }" />{{ title }}</h2>
          <p>{{ explanation }}</p>
        </div>
        <button v-if="failed" type="button" class="station-action" @click="retry">重试计算</button>
        <button v-if="mode === 'study' && result" type="button" class="station-action primary" @click="advance(1)">继续挑战</button>
        <div class="actions">
          <button type="button" :disabled="reviewing || !undoCount" @click="undo">
            <n-icon aria-hidden="true" size="18"><ArrowUndoOutline /></n-icon>悔棋
          </button>
          <button type="button" :disabled="!canMove || !!pending" @click="hint ? clear() : suggest()">
            <n-icon aria-hidden="true" size="19"><BulbOutline /></n-icon>{{ hint ? '收起' : '提示' }}
          </button>
          <button type="button" @click="flipped = !flipped">
            <n-icon aria-hidden="true" size="18"><SyncOutline /></n-icon>翻转
          </button>
        </div>
      </section>

      <MoveRecord v-if="mode !== 'study'" class="panel history" :line="line" :ply="ply" @seek="seek" />
      <section v-else class="panel collection" aria-label="残局题册">
        <div>
          <h2>一步将死</h2>
          <span>{{ completed.length }} / {{ studies.length }} 题已解开</span>
        </div>
        <div class="studies">
          <button v-for="(item,i) in studies" :key="item.id" type="button" :aria-pressed="i === studyIndex"
            :aria-label="'第 ' + (i+1) + ' 题，' + item.title + (completed.includes(item.id) ? '，已解开' : '')"
            @click="i !== studyIndex && begin('study', human, i)">
            <n-icon aria-hidden="true" v-if="completed.includes(item.id)" size="18"><CheckmarkCircle /></n-icon>
            <small v-else>{{ i + 1 }}</small>
            {{ item.title }}
          </button>
        </div>
      </section>
    </div>

    <p class="footnote" v-if="mode === 'study'">{{ saved ? '解题进度仅保存在此浏览器。' : '浏览器未允许保存，解题进度仅留在本页。' }}</p>
    <p class="footnote" v-else>点选或拖动棋子走棋。棋局只在本页保留，离开或刷新后结束。</p>
    <ChessDialog v-if="guide || promotion" :promotion="promotion" @close="dismiss" />
  </div>
</template>

<script setup>
import { NIcon } from 'naive-ui'
import {
  BookOutline, RefreshOutline, ArrowUndoOutline, BulbOutline, CheckmarkCircle, ChevronBack, ChevronForward, SyncOutline
} from '@vicons/ionicons5'
import ChessBoard from './ChessBoard.vue'
import ChessDialog from './ChessDialog.vue'
import MoveRecord from './MoveRecord.vue'
import { levels, studies } from './chess'
import { useChess } from './useChess'

const modes = [
  { id: 'coach', title: '本机陪练' },
  { id: 'local', title: '同屏双人' },
  { id: 'study', title: '残局挑战' }
]
const {
  mode, human, level, study, studyIndex, completed, saved, flipped, guide, pending, failed,
  selected, hint, promotion, result, line, ply, last, board, reviewing, check, canMove,
  undoCount, uniqueTargets, title, explanation, choose, clear, promote, suggest, retry, seek, undo, begin, difficulty
} = useChess()

function advance(delta) {
  begin('study', human.value, (studyIndex.value + delta + studies.length) % studies.length)
}
function dismiss(type) {
  if (promotion.value) promote(type)
  else guide.value = false
}
</script>

<style scoped>
.chess { max-width: 1060px; padding: 22px 0 54px; min-height: calc(100vh - 178px); }
.heading, .heading > div, .modes, .setting, .setting > div, .actions, .study-head,
.collection > div:first-child, .advice h2, .panel :where(button:not(.station-action)) { display: flex; align-items: center; }
.heading { gap: 12px; margin-bottom: 13px; }
.heading > div { margin-right: auto; gap: 14px; align-items: baseline; }
.heading span, .pairing, .setting > span, .footnote, .study-head small, .collection span, .advice p { color: var(--desk-muted); }
.heading span { font-size: 15px; }
.layout {
  display: grid; gap: 14px 26px; grid-template-columns: minmax(0,1.64fr) minmax(325px,1fr);
  grid-template-rows: auto auto minmax(0,1fr);
}
.board-area { grid-column: 1; grid-row: 1 / 4; }
.panel {
  grid-column: 2; min-width: 0; border: 1px solid var(--desk-border); border-radius: 18px;
  background: var(--desk-surface); box-shadow: var(--desk-shadow); padding: 17px 19px;
}
.panel :where(button:not(.station-action)) {
  background: transparent; border: 0; cursor: pointer; gap: 6px; border-radius: 10px; color: var(--desk-text);
  justify-content: center; min-height: 39px; font-size: 15px; white-space: nowrap; padding: 0 5px;
}
.panel :where(button:not(.station-action)):enabled:hover { color: var(--desk-accent); background: var(--desk-tint); }
.panel button:disabled { opacity: .45; cursor: default; }
.modes { gap: 3px; background: var(--desk-soft); border-radius: 13px; padding: 4px; margin-bottom: 13px; }
.modes button, .setting button, .actions button { flex: 1; }
.modes button[aria-pressed=true] {
  font-weight: 650; background: var(--desk-surface); box-shadow: 0 1px 5px #351c140e; color: var(--desk-accent);
}
.short-name { display: none; }
.setting { font-size: 14px; gap: 15px; }
.setting + .setting { margin-top: 7px; }
.setting > div { flex: 1; gap: 7px; }
.setting button { border: 1px solid var(--desk-border); }
.setting button[aria-pressed=true], .studies button[aria-pressed=true] {
  color: var(--station-teal); background: var(--station-teal-soft); border-color: transparent; font-weight: 600;
}
.study-head { justify-content: space-between; }
.study-head small { font-weight: 400; margin-right: 12px; }
.study-head button { min-width: 40px; }
h2 { font-weight: 650; font-size: 18px; }
.advice { display: flex; flex-direction: column; gap: 12px; }
.advice h2 { gap: 10px; }
.advice h2 i { display: block; height: 9px; width: 9px; background: var(--station-teal); border-radius: 50%; }
.alert h2, .finished h2 { color: var(--desk-accent); }
.alert h2 i, .finished h2 i { background: var(--desk-accent); }
.advice p { margin-top: 5px; font-size: 14px; min-height: 22px; }
.pairing, .footnote, .collection span { font-size: 14px; }
.actions { gap: 8px; }
.actions button, .studies button { background: var(--desk-soft); }
.history { padding-block: 11px 9px; }
.collection > div:first-child { justify-content: space-between; }
.studies { display: grid; grid-template-columns: repeat(2,minmax(0,1fr)); gap: 9px; margin-top: 14px; }
.studies button { min-height: 47px; }
.studies small { font-variant-numeric: tabular-nums; color: var(--desk-muted); }
.studies .n-icon { color: var(--station-teal); }
.footnote { margin-top: 13px; }
@media(prefers-reduced-motion:no-preference) {
  .thinking { animation: thinking .85s ease-in-out infinite alternate; }
}
@keyframes thinking { to { box-shadow: 0 0 0 5px var(--station-teal-soft); } }
@media(min-width: 851px) and (max-height: 830px) {
  .chess { max-width: clamp(870px,calc(155vh - 250px),1030px); padding-top: 8px; }
  .heading { margin-bottom: 6px; }
  .layout { gap: 11px 20px; grid-template-columns: minmax(0,1.5fr) minmax(320px,1fr); }
  .panel { padding: 13px 15px; }
}
@media(max-width: 980px) {
  .layout { gap: 10px 16px; }
  .panel { padding: 13px; }
}
@media(max-width: 850px) {
  .chess { max-width: 612px; padding-top: 12px; }
  .layout { grid-template-columns: minmax(0,1fr); grid-template-rows: auto; gap: 9px; }
  .layout > .panel, .board-area { grid-column: 1; grid-row: auto; }
  .history { height: 265px; }
  .modes { margin-bottom: 6px; }
  .setting + .setting { margin-top: 3px; }
  .setting > div { gap: 5px; }
  .advice { gap: 9px; }
}
@media(max-width: 530px) {
  .heading { gap: 6px; margin-bottom: 11px; }
  .heading span { display: none; }
  .heading button { padding: 5px 10px; gap: 5px; font-size: 14px; min-height: 41px; }
  .panel { padding: 10px; border-radius: 14px; }
  .setting { gap: 10px; padding-inline: 3px; }
  .panel :where(button:not(.station-action)) { font-size: 14px; min-height: 37px; }
  .advice h2 { font-size: 17px; }
  .advice p { margin-top: 2px; }
  .footnote { font-size: 13px; }
  .studies { gap: 6px; }
  .studies button { min-height: 42px; }
}
@media(max-width: 370px) {
  .options.coaching { display: grid; grid-template-columns: 2fr 3fr; gap: 6px; }
  .coaching .modes { grid-column: 1 / -1; margin-bottom: 0; }
  .coaching .setting { padding: 0; margin: 0; }
  .setting > span, .full-name { display: none; }
  .short-name { display: inline; }
  .heading .n-icon { display: none; }
  .heading button { padding-inline: 8px; }
  .panel :where(button:not(.station-action)) { font-size: 13px; }
}
</style>
