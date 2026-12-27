import { computed, reactive, ref } from "vue";
import catalogue from "@/data/tarotReading.json";
import { useMoonMotion } from "@/composables/useMoonMotion";
import { drawRecovery } from "./drawRecovery";
import { createTarotDraw, getCurrentMatchmakingTarot, pickTarotCards, readingError } from "@/api/tarotReading";
import { buildInstantReading, findSpread, findTopic, questionProblem, spreadProblem } from "@/utils/tarotReading";
import { preloadThemes, resolveTheme } from "@/data/tarotThemeLibrary";

export const RITUAL_STEPS = [
  { key: "question", label: "提问", title: "选择方向，写下问题" },
  { key: "spread", label: "牌阵", title: "选择牌阵" },
  { key: "shuffling", label: "洗牌", title: "洗牌与切牌" },
  { key: "picking", label: "抽牌", title: "凭直觉，选出你的牌", hint: "按顺序轻点牌背，选满后自动落定。" },
  { key: "revealing", label: "翻牌", title: "翻开你的牌", hint: "轻点任意一张，近距离看它显现。" },
  { key: "reading", label: "解读", title: "阅读你的牌阵" },
];

/** State machine for one divination: question → spread → shuffle → pick → reveal → reading. */
export function useReadingFlow(requestOptions) {
  const { reducedMotion } = useMoonMotion();
  const phase = ref("question");
  const form = reactive({ topicId: "general", question: "", spreadId: "triangle", optionA: "", optionB: "" });
  const draw = ref(null);
  const picks = ref([]);
  const revealed = ref([]);
  const lastRevealedIndex = ref(-1);
  const flyFrom = ref(null);
  const problem = ref("");
  const error = ref("");
  const drawReady = ref(false);
  const busy = ref(false);
  const recovery = ref("");
  let pending = new AbortController();
  let releaseArt;

  const spread = computed(() => findSpread(catalogue, draw.value?.spreadId || form.spreadId));
  const topic = computed(() => findTopic(catalogue, draw.value?.topicId || form.topicId));
  const question = computed(() => draw.value?.question || form.question.trim());
  const boardCards = computed(() => {
    const cards = draw.value?.cards || [];
    if (!cards.length || !spread.value) return [];
    return spread.value.positions.map((position, index) => {
      const card = cards.find(item => item.position === position.id) || cards[index];
      return card ? { ...card, theme: resolveTheme({ ...card, position: position.id }, draw.value.drawId) } : null;
    });
  });
  const reading = computed(() => (draw.value?.cards?.length ? buildInstantReading({ catalogue, draw: draw.value, resolveTheme }) : null));
  /** Colour of the theme the sky should lean towards: the shared series if any, else the latest revealed card. */
  const aura = computed(() => {
    if (reading.value?.resonance && revealed.value.every(Boolean)) return reading.value.resonance.family.aura;
    const last = lastRevealedIndex.value;
    return last >= 0 ? boardCards.value[last]?.theme?.aura || "" : "";
  });
  const stepIndex = computed(() => RITUAL_STEPS.findIndex(step => step.key === phase.value));

  function toSpread() {
    problem.value = questionProblem(catalogue, form);
    if (!problem.value) phase.value = "spread";
  }

  function backToQuestion() {
    problem.value = error.value = "";
    phase.value = "question";
  }

  function clearDraw() {
    pending.abort();
    pending = new AbortController();
    releaseArt?.();
    releaseArt = null;
    draw.value = flyFrom.value = null;
    picks.value = [];
    revealed.value = [];
    lastRevealedIndex.value = -1;
    drawReady.value = busy.value = false;
    problem.value = error.value = recovery.value = "";
  }

  function requestBody() {
    return {
      spreadId: form.spreadId,
      topicId: form.topicId,
      question: form.question.trim(),
      optionA: spread.value?.requiresOptions ? form.optionA.trim() : "",
      optionB: spread.value?.requiresOptions ? form.optionB.trim() : "",
    };
  }

  async function beginShuffle() {
    problem.value = spreadProblem(catalogue, form);
    if (problem.value || busy.value) return;
    clearDraw();
    const { signal } = pending;
    busy.value = true;
    phase.value = "shuffling";
    try {
      const response = await createTarotDraw(requestBody(), requestOptions(signal));
      if (signal.aborted) return;
      draw.value = response.data;
      drawReady.value = true;
    } catch (e) {
      if (signal.aborted) return;
      if (!e.status || e.status >= 500 || e.status === 408) await reconcile(signal);
      else {
        error.value = readingError(e, "洗牌没有成功，请稍后再试。");
        phase.value = "spread";
      }
    } finally {
      if (!signal.aborted) busy.value = false;
    }
  }

  function finishShuffle() {
    if (draw.value) phase.value = "picking";
  }

  function pick({ index, rect }) {
    const required = spread.value?.cardCount || 0;
    if (busy.value || !draw.value || picks.value.includes(index) || picks.value.length >= required) return;
    error.value = "";
    flyFrom.value = rect;
    picks.value = [...picks.value, index];
    if (picks.value.length === required) return submitPicks();
  }

  async function submitPicks() {
    const { signal } = pending;
    busy.value = true;
    error.value = recovery.value = "";
    try {
      const response = await pickTarotCards(draw.value.drawId, [...picks.value], requestOptions(signal));
      if (!signal.aborted) applyDraw(response.data);
    } catch (e) {
      if (signal.aborted) return;
      if (!e.status || e.status >= 500 || [404, 408, 409].includes(e.status)) await reconcile(signal);
      else {
        error.value = readingError(e, "选牌没有成功，请重新选取最后一张。");
        picks.value = picks.value.slice(0, -1);
      }
    } finally {
      if (!signal.aborted) busy.value = false;
    }
  }

  // If a reply was lost the server may already have committed the draw. A read is always safe.
  // The same positions can only be submitted again after the user confirms an unpicked deck.
  async function reconcile(signal) {
    try {
      const saved = (await getCurrentMatchmakingTarot(requestOptions(signal))).data?.draw;
      if (signal.aborted) return;
      const action = drawRecovery({ ...requestBody(), drawId: draw.value?.drawId, picks: picks.value },
        findSpread(catalogue, saved?.spreadId) ? saved : null);
      if (action === "confirm") {
        recovery.value = "picks";
        error.value = "选牌尚未保存。已保留你选的位置，请再次确认。";
      } else if (action === "expired" || action === "missing") {
        clearDraw();
        phase.value = "spread";
        error.value = action === "expired" ? "上次牌阵已失效，问题已保留。请重新洗牌。" : "未找到这次洗好的牌，问题已保留。请检查后再洗牌。";
      } else {
        applyDraw(saved);
        if (action === "replaced") error.value = "牌阵已在别处更新，已载入最新进度。";
        if (action === "conflict") error.value = "这副牌已在别处选定，已按最先保存的位置恢复。";
      }
    } catch (e) {
      if (signal.aborted) return;
      recovery.value = "check";
      error.value = readingError(e, "暂时无法核对牌阵。请在网络恢复后继续，当前选择会保留。");
    }
  }

  async function recover() {
    if (busy.value || !recovery.value) return;
    if (recovery.value === "picks") return submitPicks();
    const { signal } = pending;
    busy.value = true;
    await reconcile(signal);
    if (!signal.aborted) busy.value = false;
  }

  function reveal(order) {
    if (!boardCards.value[order] || revealed.value[order]) return;
    error.value = "";
    const next = [...revealed.value];
    next[order] = true;
    revealed.value = next;
    lastRevealedIndex.value = order;
    if (next.every(Boolean)) phase.value = "reading";
  }

  function revealNext() {
    const order = revealed.value.findIndex(value => !value);
    if (order >= 0) reveal(order);
  }

  function revealAll() {
    error.value = "";
    revealed.value = revealed.value.map(() => true);
    lastRevealedIndex.value = revealed.value.length - 1;
    phase.value = "reading";
  }

  /** Starts over; a new question is expected, so the old wording and options are cleared. */
  function restart(resetPreferences = false) {
    clearDraw();
    if (resetPreferences) Object.assign(form, { topicId: "general", spreadId: "triangle" });
    Object.assign(form, { question: "", optionA: "", optionB: "" });
    phase.value = "question";
  }

  /** Resumes an unfinished draw after a refresh or on another device. */
  async function restore() {
    const { signal } = pending;
    const response = await getCurrentMatchmakingTarot(requestOptions(signal));
    if (signal.aborted) return;
    const saved = response.data?.draw;
    if (saved?.drawId && findSpread(catalogue, saved.spreadId)) applyDraw(saved);
  }

  function applyDraw(saved) {
    releaseArt?.();
    lastRevealedIndex.value = -1;
    recovery.value = error.value = "";
    flyFrom.value = null;
    draw.value = saved;
    Object.assign(form, {
      topicId: saved.topicId || form.topicId,
      question: saved.question || "",
      spreadId: saved.spreadId,
      optionA: saved.options?.optionA || "",
      optionB: saved.options?.optionB || "",
    });
    picks.value = saved.picks || (saved.cards || []).map(card => card.fanIndex);
    if (saved.state === "shuffled") {
      revealed.value = [];
      phase.value = "picking";
    } else {
      if (saved.state === "picked") {
        releaseArt = preloadThemes(boardCards.value.map(card => card?.theme), { animate: !reducedMotion.value });
      }
      revealed.value = spread.value.positions.map(() => saved.state !== "picked");
      if (saved.state !== "picked") lastRevealedIndex.value = revealed.value.length - 1;
      phase.value = saved.state === "picked" ? "revealing" : "reading";
    }
  }

  function markConsumed() {
    if (draw.value) draw.value = { ...draw.value, state: "consumed" };
  }

  return {
    catalogue, phase, form, draw, picks, revealed, flyFrom, problem, error, drawReady, busy, recovery, recover,
    spread, topic, question, boardCards, reading, aura, stepIndex,
    toSpread, backToQuestion, beginShuffle, finishShuffle, pick, reveal, revealNext, revealAll, restart, restore, markConsumed,
  };
}
