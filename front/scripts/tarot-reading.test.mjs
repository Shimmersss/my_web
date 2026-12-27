import assert from "node:assert/strict";
import { access, readFile } from "node:fs/promises";
import test from "node:test";
import {
  buildInstantReading,
  orientationLabel,
  questionProblem,
  readingTone,
  recommendedQuestions,
  spreadProblem,
  validatePicks,
} from "../src/utils/tarotReading.js";
import { drawRecovery } from "../src/views/TarotReading/drawRecovery.js";
import { fanLayout, spreadSlotLayout, verticalNeighbor } from "../src/utils/tarotLayout.js";
import { THEME_FAMILIES, createThemeResolver, fallbackThemeId, themeResonance } from "../src/utils/tarotThemes.js";

const catalogue = JSON.parse(await readFile(new URL("../src/data/tarotReading.json", import.meta.url), "utf8"));
const variants = JSON.parse(await readFile(new URL("../src/data/moonlitVariants.json", import.meta.url), "utf8")).cards;
const resolveTheme = createThemeResolver(variants);
const legacyDeck = JSON.parse(await readFile(new URL("../../backen/src/main/resources/tarot-major-v1.json", import.meta.url), "utf8"));
const BANNED = /婚恋|相亲|伴侣|MBTI|人格|会客厅/;

// Exercise the actual reactive flow in Node. Resolve the Vite paths locally, and control
// only the API replies so a lost selection response can be tested without a browser.
async function readingFlow() {
  const file = path => new URL("../src/" + path, import.meta.url).href;
  const moduleUrl = source => "data:text/javascript;base64," + Buffer.from(source).toString("base64");
  const service = moduleUrl(`
    export const api = {};
    export const createTarotDraw = (...args) => api.start(...args);
    export const pickTarotCards = (...args) => api.pick(...args);
    export const getCurrentMatchmakingTarot = (...args) => api.read(...args);
    export const readingError = (_, fallback) => fallback;
  `);
  const themes = (await readFile(new URL(file("data/tarotThemeLibrary.js")), "utf8"))
    .replace('"./moonlitVariants.json"', '"' + file("data/moonlitVariants.json") + '" with { type: "json" }')
    .replace('"@/utils/tarotThemes"', JSON.stringify(file("utils/tarotThemes.js")));
  const source = (await readFile(new URL(file("views/TarotReading/useReadingFlow.js")), "utf8"))
    .replace('"vue"', JSON.stringify(import.meta.resolve("vue")))
    .replace('"@/data/tarotReading.json"', '"' + file("data/tarotReading.json") + '" with { type: "json" }')
    .replace('"@/composables/useMoonMotion"', JSON.stringify(file("composables/useMoonMotion.js")))
    .replace('"./drawRecovery"', JSON.stringify(file("views/TarotReading/drawRecovery.js")))
    .replace('"@/api/tarotReading"', JSON.stringify(service))
    .replace('"@/utils/tarotReading"', JSON.stringify(file("utils/tarotReading.js")))
    .replace('"@/data/tarotThemeLibrary"', JSON.stringify(moduleUrl(themes)));
  return { ...await import(moduleUrl(source)), ...await import(service) };
}

test("selection recovery keeps the viewer, and the sky follows reveal order until a final resonance", async () => {
  const { api, useReadingFlow } = await readingFlow();
  const flow = useReadingFlow(signal => ({ signal, owner: 37 }));
  const shuffled = { drawId: "same-deck", state: "shuffled", spreadId: "triangle", topicId: "general", question: "下一步可以先做什么？" };
  const cards = ["past", "present", "future"].map((position, index) => ({
    position, cardId: "major-0" + index, themeId: "theme-0" + (index + 1), orientation: "upright",
  }));
  const picked = { ...shuffled, state: "picked", cards, picks: [2, 0, 1] };
  const calls = [];
  let saved = shuffled, attempts = 0;
  api.start = (_, options) => { calls.push(options); return { data: shuffled }; };
  api.read = options => { calls.push(options); return { data: { draw: saved } }; };
  api.pick = (id, positions, options) => {
    assert.equal(id, shuffled.drawId);
    assert.deepEqual(positions, picked.picks);
    calls.push(options);
    if (++attempts === 1) throw new Error("Reply interrupted");
    return { data: picked };
  };
  flow.form.question = shuffled.question;
  await flow.beginShuffle();
  flow.finishShuffle();
  for (const index of picked.picks) await flow.pick({ index });
  assert.equal(flow.recovery.value, "picks");
  assert.equal(attempts, 1);
  await flow.recover();
  assert.equal(flow.phase.value, "revealing");
  flow.reveal(2);
  assert.equal(flow.aura.value, THEME_FAMILIES[2].aura);
  flow.reveal(0);
  assert.equal(flow.aura.value, THEME_FAMILIES[0].aura);
  flow.reveal(2);
  assert.equal(flow.aura.value, THEME_FAMILIES[0].aura);
  flow.reveal(1);
  assert.equal(flow.aura.value, THEME_FAMILIES[1].aura);
  flow.restart();
  assert.equal(flow.aura.value, "");
  assert.ok(calls.every(({ signal }) => signal.aborted));
  saved = { ...picked, cards: [{ ...cards[0], themeId: "theme-02" }, cards[1], cards[2]] };
  await flow.restore();
  assert.equal(flow.aura.value, "");
  flow.revealAll();
  assert.equal(flow.aura.value, THEME_FAMILIES[1].aura);
  assert.equal(calls.length, 5);
  assert.ok(calls.every(({ owner }) => owner === 37));
});

test("catalogue covers the 22 major arcana with both orientations", () => {
  assert.equal(catalogue.version, "tarot-reading-v1");
  assert.equal(catalogue.deckVersion, legacyDeck.version);
  assert.equal(catalogue.cards.length, 22);
  catalogue.cards.forEach((card, index) => {
    const legacy = legacyDeck.cards[index];
    assert.equal(card.cardId, legacy.id);
    assert.equal(card.name, legacy.name);
    assert.equal(card.sourceId, legacy.sourceId);
    for (const orientation of ["upright", "reversed"]) {
      const face = card[orientation];
      assert.ok(face.keywords.length >= 3 && face.keywords.length <= 4, `${card.name} ${orientation} keywords`);
      assert.ok([...face.meaning].length >= 40 && [...face.meaning].length <= 120, `${card.name} ${orientation} meaning length`);
      assert.ok([...face.advice].length >= 10 && [...face.advice].length <= 40, `${card.name} ${orientation} advice length`);
    }
    assert.notEqual(card.upright.meaning, card.reversed.meaning);
  });
  assert.doesNotMatch(JSON.stringify(catalogue), BANNED);
});

test("spreads match the agreed positions", () => {
  assert.deepEqual(catalogue.spreads.map(spread => [spread.id, spread.cardCount]), [["single", 1], ["triangle", 3], ["choice", 5]]);
  assert.deepEqual(catalogue.spreads[1].positions.map(position => position.id), ["past", "present", "future"]);
  assert.deepEqual(catalogue.spreads[2].positions.map(position => position.id),
    ["now", "optionA-now", "optionB-now", "optionA-future", "optionB-future"]);
  for (const spread of catalogue.spreads) {
    assert.equal(spread.positions.length, spread.cardCount);
    const ids = new Set(spread.positions.map(position => position.id));
    spread.links.flat().forEach(id => assert.ok(ids.has(id), `${spread.id} link ${id}`));
  }
  assert.deepEqual(catalogue.topics.map(topic => topic.id), ["general", "career", "wealth", "relations", "romance", "growth"]);
});

test("form validation", () => {
  assert.match(questionProblem(catalogue, { question: "我该如何", topicId: "nope" }), /方向/);
  assert.match(questionProblem(catalogue, { question: "嗯", topicId: "general" }), /具体/);
  assert.equal(questionProblem(catalogue, { question: "这个项目下一步该怎么推进？", topicId: "career" }), "");
  assert.match(spreadProblem(catalogue, { spreadId: "choice", optionA: "留下", optionB: "" }), /两个选项/);
  assert.match(spreadProblem(catalogue, { spreadId: "choice", optionA: "留下", optionB: "留下" }), /不同/);
  assert.equal(spreadProblem(catalogue, { spreadId: "choice", optionA: "留下", optionB: "换个城市" }), "");
  assert.equal(spreadProblem(catalogue, { spreadId: "triangle" }), "");
  assert.ok(validatePicks([0, 7, 21], 3));
  assert.ok(!validatePicks([0, 0, 21], 3));
  assert.ok(!validatePicks([0, 22, 1], 3));
  assert.ok(!validatePicks([0, 1], 3));
});

test("instant reading uses reversed text and builds the choice comparison", () => {
  const draw = {
    spreadId: "choice", topicId: "career", question: "留在现在的团队还是换方向？",
    options: { optionA: "留下", optionB: "换方向" },
    cards: [
      { position: "now", cardId: "major-09", orientation: "upright" },
      { position: "optionA-now", cardId: "major-04", orientation: "reversed" },
      { position: "optionB-now", cardId: "major-00", orientation: "upright" },
      { position: "optionA-future", cardId: "major-10", orientation: "reversed" },
      { position: "optionB-future", cardId: "major-17", orientation: "upright" },
    ],
  };
  const reading = buildInstantReading({ catalogue, draw });
  assert.equal(reading.cards.length, 5);
  assert.equal(reading.cards[1].meaning, catalogue.cards[4].reversed.meaning);
  assert.equal(reading.cards[1].orientationLabel, "逆位");
  assert.equal(reading.comparison.optionA.label, "留下");
  assert.equal(reading.comparison.optionB.future.card.name, "星星");
  assert.equal(reading.tone.key, "mixed");
  assert.equal(reading.focus.position.id, "now");
  assert.equal(orientationLabel("upright"), "正位");
  assert.equal(readingTone([{ orientation: "reversed" }]).key, "inward");
  const triangle = buildInstantReading({ catalogue, draw: { spreadId: "triangle", topicId: "growth", question: "如何安顿情绪", cards: [
    { position: "past", cardId: "major-13", orientation: "upright" },
    { position: "present", cardId: "major-18", orientation: "reversed" },
    { position: "future", cardId: "major-19", orientation: "reversed" },
  ] } });
  assert.equal(triangle.tone.key, "tangled");
  assert.equal(triangle.comparison, null);
  assert.equal(buildInstantReading({ catalogue, draw: { spreadId: "single", cards: [] } }), null);
});

test("fan keeps every card reachable at desktop, 390px and 320px", () => {
  // Content widths after the page gutters and panel padding at each viewport.
  for (const width of [1124, 760, 759, 420, 419, 334, 276]) {
    const layout = fanLayout(22, width);
    assert.equal(layout.items.length, 22);
    assert.ok(layout.exposed >= 30, `width ${width} exposes ${layout.exposed}px`);
    layout.items.forEach(item => {
      assert.ok(item.x - layout.cardWidth / 2 >= 0 && item.x + layout.cardWidth / 2 <= width, `card ${item.index} fits ${width}`);
    });
  }
  assert.equal(fanLayout(22, 1124).rows, 1);
  assert.equal(fanLayout(22, 334).rows, 4);
});

test("a keyboard user can reach the nearest unpicked card in the next fan row", () => {
  for (const width of [1040, 759, 420, 419, 354, 296]) {
    const layout = fanLayout(22, width);
    for (const item of layout.items) {
      for (const direction of [1, -1]) {
        const candidates = layout.items.filter(other => other.row === item.row + direction);
        const index = verticalNeighbor(layout, item.index, direction, new Set());
        if (!candidates.length) {
          assert.equal(index, null);
          continue;
        }
        assert.ok(candidates.some(other => other.index === index));
        assert.equal(Math.abs(layout.items[index].x - item.x), Math.min(...candidates.map(other => Math.abs(other.x - item.x))));
        assert.notEqual(verticalNeighbor(layout, item.index, direction, new Set([index])), index);
      }
    }
  }
  const narrow = fanLayout(22, 296);
  assert.equal(verticalNeighbor(narrow, 0, 1, new Set([6, 7, 8, 9, 10, 11])), 12);
  assert.equal(verticalNeighbor(narrow, 0, 0, new Set()), null);
});

test("selection slots stay in pick order, then expand without overlap or changing identity", () => {
  for (const spread of catalogue.spreads) {
    for (const width of [900, 640, 397, 354, 296, 276, 240]) {
      const hand = spreadSlotLayout(spread, width, true);
      const table = spreadSlotLayout(spread, width);
      assert.deepEqual(hand.slots.map(slot => slot.id), spread.positions.map(position => position.id));
      assert.deepEqual(table.slots.map(slot => slot.id), hand.slots.map(slot => slot.id));
      assert.ok(hand.cardHeight <= table.cardHeight);
      for (const slot of hand.slots) {
        assert.ok(slot.left >= 0 && slot.left + hand.cardWidth <= width);
        assert.equal(slot.top, hand.slots[0].top);
        if (slot.order > 0) assert.ok(slot.left >= hand.slots[slot.order - 1].left + hand.cardWidth);
      }
      for (const slot of table.slots) {
        for (const other of table.slots.slice(slot.order + 1)) {
          assert.ok(Math.abs(slot.left - other.left) >= table.cardWidth + 8
            || Math.abs(slot.top - other.top) >= table.cardHeight + 38, `${spread.id} keeps labels clear at ${width} px`);
        }
      }
    }
  }
});

test("spread boards keep slots inside the board", () => {
  for (const spread of catalogue.spreads) {
    for (const width of [640, 334, 276]) {
      const board = spreadSlotLayout(spread, width);
      board.slots.forEach(slot => {
        assert.ok(slot.left >= 0 && slot.left + board.cardWidth <= width, `${spread.id} ${slot.id} x at ${width}`);
        assert.ok(slot.top >= 0 && slot.top + board.cardHeight <= board.height, `${spread.id} ${slot.id} y at ${width}`);
      });
    }
  }
});

test("every drawn card can manifest in each of its five moonlit themes", async () => {
  assert.deepEqual(THEME_FAMILIES.map(family => family.themeId), ["theme-01", "theme-02", "theme-03", "theme-04", "theme-05"]);
  const flashcards = new URL("../public/tarot/flashcards/", import.meta.url);
  const hasFlashcards = await access(flashcards).then(() => true, () => false);
  for (const card of catalogue.cards) {
    for (const family of THEME_FAMILIES) {
      const theme = resolveTheme({ cardId: card.cardId, themeId: family.themeId });
      assert.equal(theme.variantId, `${card.cardId}-${family.themeId}`);
      assert.match(theme.cover, /^\/tarot\/flashcards\/covers\/major-\d{2}-theme-0[1-5]\.jpg$/);
      assert.match(theme.lineart, /^\/tarot\/flashcards\/v20261009\/major-\d{2}\/theme-0[1-5]\/assets\/lineart\.png$/);
      assert.ok(theme.themeName && theme.meaning, `${theme.variantId} has a name and meaning`);
      if (hasFlashcards) {
        await access(new URL(`..${theme.lineart.replace("/tarot/", "/public/tarot/")}`, flashcards.href.replace("public/tarot/flashcards/", "x/")));
      }
    }
  }
});

test("themes fall back deterministically and resonate when a series repeats", () => {
  assert.equal(fallbackThemeId("draw-1", "past"), fallbackThemeId("draw-1", "past"));
  const spread = new Set(Array.from({ length: 40 }, (_, index) => fallbackThemeId(`draw-${index}`, "past")));
  assert.ok(spread.size >= 4, "fallback uses most of the five themes");
  assert.equal(resolveTheme({ cardId: "major-18", position: "past" }, "draw-1").themeId, fallbackThemeId("draw-1", "past"));
  assert.equal(resolveTheme({ cardId: "major-18", themeId: "theme-99" }, "seed").variantId.startsWith("major-18-theme-0"), true);

  const draw = { drawId: "d1", spreadId: "triangle", topicId: "growth", question: "如何安顿情绪", cards: [
    { position: "past", cardId: "major-13", orientation: "upright", themeId: "theme-02" },
    { position: "present", cardId: "major-18", orientation: "reversed", themeId: "theme-02" },
    { position: "future", cardId: "major-19", orientation: "upright", themeId: "theme-05" },
  ] };
  const reading = buildInstantReading({ catalogue, draw, resolveTheme });
  assert.equal(reading.cards[0].theme.variantId, "major-13-theme-02");
  assert.equal(reading.cards[0].image, reading.cards[0].theme.cover);
  assert.equal(reading.resonance.family.label, "潮汐");
  assert.equal(reading.resonance.count, 2);
  assert.equal(themeResonance([reading.cards[0].theme, reading.cards[2].theme]), null);
  assert.equal(buildInstantReading({ catalogue, draw }).cards[0].theme, null);
});


test("report theme snapshots survive catalogue wording updates", () => {
  const saved = resolveTheme({ cardId: "major-09", themeId: "theme-05", themeName: "保存时的主题名", themeMeaning: "保存时的主题寓意" }, "saved-report");
  assert.equal(saved.themeName, "保存时的主题名");
  assert.equal(saved.meaning, "保存时的主题寓意");
  assert.equal(saved.variantId, "major-09-theme-05");
});


test("recommendations are valid, specific to each topic, varied and refreshable", () => {
  const all = new Set();
  for (const topic of catalogue.topics) {
    assert.equal(topic.examples.length, 5);
    topic.examples.forEach(example => { assert.equal(questionProblem(catalogue, { question: example, topicId: topic.id }), ""); assert.ok(!all.has(example)); all.add(example); });
    const first = recommendedQuestions(catalogue, topic.id, [], 3, () => 0);
    const second = recommendedQuestions(catalogue, topic.id, first, 3, () => 0.9);
    assert.equal(new Set(first).size, 3);
    assert.ok([...first, ...second].every(example => topic.examples.includes(example)));
    assert.ok(second.some(example => !first.includes(example)));
    assert.notDeepEqual(first, recommendedQuestions(catalogue, topic.id, [], 3, () => 0.9));
  }
  assert.ok(catalogue.topics.find(topic => topic.id === "romance").examples.every(example => /恋爱|关系|亲密/.test(example)));
});

test("a lost shuffle reply can resume only the same unanswered question and ordered alternatives", () => {
  const question = { question: "我该如何安排周末？", topicId: "general", spreadId: "choice" };
  const options = { optionA: "爬山", optionB: "游泳" };
  const draft = { ...question, ...options };
  const saved = { ...question, drawId: "first", state: "shuffled", options };
  assert.equal(drawRecovery(draft, saved), "resume");
  assert.equal(drawRecovery(draft, null), "missing");
  assert.equal(drawRecovery(draft, { ...saved, question: "一个旧问题" }), "missing");
  assert.equal(drawRecovery(draft, { ...saved, state: "picked" }), "missing");
  assert.equal(drawRecovery(draft, { ...saved, options: { optionA: "游泳", optionB: "爬山" } }), "missing");
});

test("recovering picks differentiates committed, unsaved, expired and concurrent selections", () => {
  const draft = { drawId: "first", picks: [2, 19, 0] };
  assert.equal(drawRecovery(draft, null), "expired");
  assert.equal(drawRecovery(draft, { ...draft, state: "shuffled", picks: null }), "confirm");
  assert.equal(drawRecovery(draft, { ...draft, state: "picked" }), "resume");
  assert.equal(drawRecovery(draft, { ...draft, state: "consumed" }), "resume");
  assert.equal(drawRecovery(draft, { ...draft, state: "picked", picks: [19, 2, 0] }), "conflict");
  assert.equal(drawRecovery(draft, { drawId: "second", state: "shuffled" }), "replaced");
});
