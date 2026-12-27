<template>
  <div class="tarot-page oracle">
    <CelestialBackdrop :aura="flow.aura.value" />
    <div ref="shell" class="tarot-shell">
      <TrialGate v-if="!auth.isLoggedIn && section === 'ritual'"
        :redeeming="redeeming" :error="gateError"
        @login="auth.requestLogin('/tarot-reading')" @redeem="redeemTrial"
        @gallery="openSection('gallery')" @inspect="card => openSection('gallery', card)" />

      <template v-else>
        <header class="oracle-head">
          <h1 tabindex="-1" ref="pageTitle">月下占卜</h1>
          <ol v-if="section === 'ritual' && !trialFinished" class="ritual-steps" aria-label="占卜步骤">
            <li v-for="(step,index) in RITUAL_STEPS" :key="step.key"
              :class="{ done: index < flow.stepIndex.value, current: index === flow.stepIndex.value }"
              :aria-current="index === flow.stepIndex.value ? 'step' : undefined">
              <span class="step-star" aria-hidden="true"></span><span class="step-label">{{ step.label }}</span>
            </li>
          </ol>
          <nav class="oracle-tools" aria-label="占卜工具">
            <button v-if="section !== 'ritual'" type="button" class="tool-entry" :disabled="deletingAll" @click="openSection('ritual')">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m11 5-7 7 7 7M4 12h16"/></svg>返回占卜
            </button>
            <button v-if="section !== 'gallery'" type="button" class="tool-entry" :disabled="deletingAll" @click="openSection('gallery')">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 6v15C9 18 7 17 2 17V3c4 0 7 1 10 3 3-2 6-3 10-3v14c-5 0-7 1-10 4Z"/></svg>牌义图鉴
            </button>
            <button v-if="auth.isLoggedIn && section !== 'archive'" type="button" class="tool-entry" :disabled="deletingAll" @click="openSection('archive')">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3.5 6.5a10 10 0 1 1-1 9M3 2v6h6M12 7v6l4 2"/></svg>占卜记录
            </button>
          </nav>
        </header>
        <p v-if="tarotApiMode === 'mock'" class="tarot-notice">开发模拟模式，当前使用浏览器内的演示数据。</p>
        <div v-if="section === 'ritual' && !loading && !workspaceError && accountError" class="tarot-notice error retry-notice" role="alert">
          <span>{{ accountError }}</span>
          <button type="button" class="tarot-text-button" :disabled="checking" @click="loadAccount">重新连接</button>
        </div>
        <div v-if="pageError && section === 'ritual'" class="tarot-notice error retry-notice" role="alert">
          <span>{{ pageError }}</span>
          <button v-if="unconfirmed" type="button" class="tarot-text-button" @click="loadWorkspace">核对提交结果</button>
        </div>
        <ReadingProgress v-if="activeTask" :task="activeTask" :poll-error="pollError" />

        <TarotDeckGallery v-if="section === 'gallery'" :catalogue="catalogue" :initial-card="initialCard" />
        <ReadingArchive v-else-if="section === 'archive' && auth.isLoggedIn"
          :archive="archive" :is-root="auth.isRoot" :busy="archiveBusy || deletingAll" :error="archiveError" :retention-days="status.retentionDays || 30"
          :can-delete-all="!auth.isMatchmakingTrial && archive.total > 0 && !archiveError && !creating && !loading"
          @filter="owner => loadArchive(1, owner)" @retry="retryArchive" @page="changeArchivePage" @delete-all="deleteAllData" @back="openSection('ritual')" />

        <section v-else-if="trialFinished" class="tarot-panel trial-finished">
          <h2>你的内测解读已经完成</h2>
          <p>这枚邀请码的免费解读已使用，报告在保存期内可查看。</p>
          <router-link class="tarot-button primary" :to="'/tarot-reading/report/' + auth.user?.trialAccess?.reportId">打开占卜报告</router-link>
        </section>

        <div v-else-if="workspaceError" class="tarot-notice error retry-notice workspace-error" role="alert">
          <span>{{ workspaceError }}</span>
          <button type="button" class="tarot-text-button" @click="loadWorkspace">重新读取牌阵</button>
        </div>
        <section v-else class="ritual" :class="'phase-' + flow.phase.value" aria-labelledby="ritual-title">
          <header class="ritual-heading" :class="{ 'sr-only': ['question','reading'].includes(flow.phase.value) }">
            <h2 id="ritual-title" ref="ritualTitle" tabindex="-1">{{ currentStep.title }}</h2>
            <p v-if="currentStep.hint && !flow.recovery.value">{{ currentStep.hint }}</p>
          </header>
          <div v-if="flow.error.value" class="tarot-notice error ritual-error retry-notice" role="alert">
            <span>{{ flow.error.value }}</span>
            <button v-if="flow.recovery.value" ref="retryDraw" type="button" class="tarot-text-button" :disabled="flow.busy.value" @click="flow.recover">
              {{ flow.recovery.value === 'picks' ? '确认选牌' : '重新核对牌阵' }}
            </button>
          </div>
          <p v-if="loading" class="ritual-loading" role="status">正在点亮星盘…</p>
          <p v-else-if="flow.recovery.value && flow.phase.value === 'shuffling'" role="status" class="ritual-loading">
            {{ flow.busy.value ? "正在核对进度…" : "网络恢复后，可继续洗好的牌阵" }}
          </p>
          <QuestionOrb v-else-if="flow.phase.value === 'question'"
            v-model:question="flow.form.question" v-model:topic-id="flow.form.topicId" :catalogue="catalogue"
            :problem="flow.problem.value" @next="flow.toSpread" />
          <SpreadPicker v-else-if="flow.phase.value === 'spread'"
            v-model:spread-id="flow.form.spreadId" v-model:option-a="flow.form.optionA" v-model:option-b="flow.form.optionB"
            :catalogue="catalogue" :question="flow.question.value" :problem="flow.problem.value" :busy="flow.busy.value"
            @back="flow.backToQuestion" @next="flow.beginShuffle" />
          <ShuffleRitual v-else-if="flow.phase.value === 'shuffling'" :ready="flow.drawReady.value" @done="flow.finishShuffle" />
          <div v-else-if="flow.spread.value" class="ritual-table">
            <SpreadBoard v-if="flow.phase.value !== 'reading' || showBoard"
              ref="spreadBoard" :spread="flow.spread.value" :cards="flow.boardCards.value"
              :filled="flow.picks.value.length" :revealed="flow.revealed.value" :interactive="flow.phase.value !== 'picking'"
              :fly-from="flow.flyFrom.value" :complete="flow.phase.value === 'reading'"
              @reveal="flow.reveal" />
            <p v-if="flow.recovery.value" role="status" class="ritual-loading">
              {{ flow.busy.value ? "正在核对进度…" : "已选 " + flow.picks.value.length + " 张牌" }}
            </p>
            <CardFan v-else-if="flow.phase.value === 'picking'"
              :picks-required="flow.spread.value.cardCount" :picked="flow.picks.value"
              :next-label="flow.spread.value.positions[flow.picks.value.length]?.label || ''"
              :disabled="flow.busy.value" @pick="flow.pick" />
            <div v-if="flow.phase.value === 'revealing'" class="stage-actions centered">
              <button class="tarot-button primary" type="button" @click="spreadBoard?.revealAll()">逐张翻开</button>
              <button v-if="flow.spread.value.cardCount > 1" class="tarot-button quiet" type="button" @click="flow.revealAll">一次翻开全部</button>
            </div>
            <InstantReading v-if="flow.phase.value === 'reading' && flow.reading.value"
              :reading="flow.reading.value" :status="status" :disclaimer="catalogue.disclaimer"
              :trial="auth.isMatchmakingTrial" :busy="creating" :unconfirmed="unconfirmed" :unavailable="!!accountError || checking" :locked="aiLocked" :show-board="showBoard"
              @request-ai="requestAiReading" @restart="flow.restart" @toggle-board="toggleBoard" />
            <details v-else class="ritual-question">
              <summary>{{ flow.spread.value.name }} · 查看问题</summary>
              <p>{{ flow.question.value }}</p>
            </details>
          </div>
        </section>
      </template>
    </div>
    <NModal v-model:show="confirmOpen" preset="dialog" class="tarot-confirm-modal" title="确认生成 AI 深度解读">
      <p>本次将扣除 {{ status.creditCost }} 积分，当前余额 {{ auth.credits }}。生成失败后可在任务中查看返还状态。</p>
      <template #action>
        <button class="tarot-confirm-button quiet" type="button" @click="confirmOpen = false">再想想</button>
        <button class="tarot-confirm-button" type="button" :disabled="creating" @click="submitAiReading">确认生成</button>
      </template>
    </NModal>
  </div>
</template>

<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, watch } from "vue";
import { NModal } from "naive-ui";
import { useRouter } from "vue-router";
import { useAuthStore } from "@/stores/auth";
import { requestChannel } from "@/utils/requestChannel";
import { createTaskPoller } from "@/utils/taskPoller";
import { trialWorkspaceState } from "@/utils/matchmakingTrial";
import {
  createTarotReadingReport, deleteMatchmakingData, getMatchmakingReportArchive, getMatchmakingStatus,
  getMatchmakingTask, getMatchmakingTasks, readingError, readingSession, tarotApiMode,
} from "@/api/tarotReading";
import { moonCue } from "@/composables/useMoonSound";
import { RITUAL_STEPS, useReadingFlow } from "./useReadingFlow";
import CelestialBackdrop from "@/components/tarot/CelestialBackdrop.vue";
import QuestionOrb from "@/components/tarot/QuestionOrb.vue";
import SpreadPicker from "@/components/tarot/SpreadPicker.vue";
import ShuffleRitual from "@/components/tarot/ShuffleRitual.vue";
import SpreadBoard from "@/components/tarot/SpreadBoard.vue";
import CardFan from "@/components/tarot/CardFan.vue";
import InstantReading from "@/components/tarot/InstantReading.vue";
import ReadingProgress from "@/components/tarot/ReadingProgress.vue";
import ReadingArchive from "@/components/tarot/ReadingArchive.vue";
import TarotDeckGallery from "@/components/tarot/TarotDeckGallery.vue";
import TrialGate from "@/components/tarot/TrialGate.vue";
import "@/styles/tarot-reading.scss";

const auth = useAuthStore();
const router = useRouter();
let workspace = readingSession(auth.user?.id);
const flow = useReadingFlow(signal => workspace.options(signal));
const catalogue = flow.catalogue;

const loading = ref(true), pageError = ref(""), pollError = ref(""), gateError = ref("");
const redeeming = ref(false), creating = ref(false), confirmOpen = ref(false), showBoard = ref(false);
const activeTask = ref(null), ritualTitle = ref(null), spreadBoard = ref(null);
const status = reactive({ creditCost: 2, credits: 0, retentionDays: 30, tarotAiEnabled: false });
const workspaceError = ref(""), accountError = ref(""), archiveError = ref("");
const archiveBusy = ref(false), checking = ref(false), deletingAll = ref(false), unconfirmed = ref(false);
const retryDraw = ref(null);
const lifetime = new AbortController();
const archiveRead = requestChannel(lifetime.signal);
const trialRequest = requestChannel(lifetime.signal);
let archiveAttempt = null;
const archive = reactive({ items: [], page: 1, pageSize: 10, total: 0, totalPages: 0, owner: "" });
let disposed = false;

const shell = ref(null), pageTitle = ref(null), initialCard = ref(null);
const section = ref('ritual');

function alignStage() {
  const node = shell.value;
  if (!node || node.getBoundingClientRect().top >= 0) return;
  node.scrollIntoView({ block: 'start', behavior: 'instant' });
}

async function openSection(next, card = null) {
  if (deletingAll.value) return;
  initialCard.value = card;
  section.value = next;
  if (next === "archive") loadArchive();
  else cancelArchive();
  await nextTick();
  if (disposed || section.value !== next || card) return;
  (pageTitle.value ?? shell.value?.querySelector('.gate-actions button'))?.focus({ preventScroll: true });
  alignStage();
}

async function toggleBoard() {
  showBoard.value = !showBoard.value;
  await nextTick();
  alignStage();
}
const currentStep = computed(() => RITUAL_STEPS[Math.max(0, flow.stepIndex.value)]);
const trialFinished = computed(() => auth.isMatchmakingTrial && trialWorkspaceState(auth.user?.trialAccess || {}) === "report");
const aiLocked = computed(() => flow.draw.value?.state === "consumed" || Boolean(activeTask.value?.compensationPending) || ["queued", "running"].includes(activeTask.value?.status));

const poller = createTaskPoller({
  fetchTask: (id, { signal }) => getMatchmakingTask(id, workspace.options(signal)),
  onError: text => { pollError.value = text; },
  onTask: async task => {
    activeTask.value = task;
    if (task.status === "done") await afterTaskSettled(task);
    else if (task.status === "error" && !task.compensationPending) await afterTaskSettled(task);
  },
});

function disconnect() {
  workspace.abort();
  cancelArchive();
  poller.stop();
  flow.restart(true);
  activeTask.value = null;
  confirmOpen.value = creating.value = deletingAll.value = checking.value = unconfirmed.value = false;
  workspaceError.value = accountError.value = pageError.value = pollError.value = "";
}

async function afterTaskSettled(task) {
  const { signal } = workspace;
  if (auth.isMatchmakingTrial && task.status === "done" && task.reportId) {
    await router.replace(`/tarot-reading/report/${task.reportId}`);
    return;
  }
  // A user may already be writing another question when the previous task settles.
  if (flow.draw.value?.state === "consumed") {
    if (task.status === "error") {
      try { await flow.restore(); }
      catch (e) {
        if (!signal.aborted && flow.draw.value?.state === "consumed") {
          workspaceError.value = readingError(e, "暂时无法恢复上次牌阵，请重新读取。");
        }
      }
    } else flow.restart();
  }
  if (signal.aborted) return;
  if (section.value === "archive") loadArchive(1);
  await loadAccount();
}

async function loadAccount() {
  const { signal } = workspace;
  if (checking.value || signal.aborted) return;
  checking.value = true;
  const initialCredits = auth.credits;
  const [settings, jobs] = await Promise.allSettled([getMatchmakingStatus(workspace.options()), getMatchmakingTasks(workspace.options())]);
  if (signal.aborted) return;
  checking.value = false;
  if (settings.status === "fulfilled") {
    const data = settings.value.data;
    Object.assign(status, data || {});
    if (!auth.isMatchmakingTrial && data?.credits != null && auth.credits === initialCredits) auth.updateCredits(data.credits);
  }
  if (jobs.status === "fulfilled") {
    const running = (jobs.value.data || []).find(task => ["queued", "running"].includes(task.status) || task.compensationPending);
    if (running) {
      activeTask.value = running;
      // Restore the original deck before a terminal task can clear or restart it.
      if (!loading.value) poller.start(running.id);
    }
  }
  const failure = settings.reason || jobs.reason;
  accountError.value = failure ? readingError(failure, "解读服务状态暂时无法确认。请重新连接后再提交。") : "";
}

function cancelArchive() {
  archiveRead.cancel();
  archiveAttempt = null;
  archiveBusy.value = false;
  archiveError.value = "";
}

async function loadArchive(page = archive.page, owner = archive.owner) {
  if (section.value !== "archive" || !auth.isLoggedIn || deletingAll.value) return;
  const signal = archiveRead.begin();
  archiveAttempt = { page, owner };
  archiveBusy.value = true;
  archiveError.value = "";
  try {
    // owner is root's optional username filter. The request is always bound to the viewer.
    const response = await getMatchmakingReportArchive(page, archive.pageSize, owner, workspace.options(signal));
    if (signal.aborted) return;
    Object.assign(archive, response.data || {}, { owner });
    return true;
  } catch (e) {
    if (!signal.aborted) archiveError.value = readingError(e, "暂时无法读取记录。请检查网络后重试。");
  } finally {
    if (!signal.aborted) archiveBusy.value = false;
  }
}

function retryArchive() {
  loadArchive(archiveAttempt?.page, archiveAttempt?.owner);
}

async function changeArchivePage(page) {
  if (!await loadArchive(page)) return;
  await nextTick();
  if (disposed || section.value !== "archive") return;
  pageTitle.value?.focus({ preventScroll: true });
  alignStage();
}

async function loadWorkspace() {
  disconnect();
  workspace = readingSession(auth.user?.id);
  const { signal } = workspace;
  loading.value = true;
  const [, resume] = await Promise.allSettled([loadAccount(), flow.restore()]);
  if (signal.aborted) return;
  if (resume.status === "rejected") workspaceError.value = readingError(resume.reason, "暂时无法读取你的牌阵。请检查网络后重试。");
  loading.value = false;
  if (activeTask.value) poller.start(activeTask.value.id);
}

function requestAiReading() {
  if (auth.isMatchmakingTrial) submitAiReading();
  else confirmOpen.value = true;
}

async function submitAiReading() {
  if (creating.value || !flow.draw.value || aiLocked.value || unconfirmed.value || accountError.value || checking.value) return;
  confirmOpen.value = false;
  creating.value = true;
  pageError.value = "";
  const { signal } = workspace;
  try {
    const response = await createTarotReadingReport(flow.draw.value.drawId, workspace.options());
    if (signal.aborted) return;
    flow.markConsumed();
    activeTask.value = { id: response.data.taskId, status: "queued", stage: "queued", reportVersion: response.data.reportVersion };
    if (!auth.isMatchmakingTrial && response.data?.credits != null) auth.updateCredits(response.data.credits);
    poller.start(response.data.taskId);
    await nextTick();
    if (!signal.aborted && section.value === "ritual") alignStage();
  } catch (e) {
    if (signal.aborted) return;
    // Never automatically repeat a request that may have created a charged task.
    unconfirmed.value = !e.status || e.status >= 500 || [408, 409].includes(e.status);
    pageError.value = readingError(e, unconfirmed.value
      ? "尚未确认解读是否已提交。请先核对任务和牌阵，已完成的报告可在占卜记录里查看。"
      : "解读提交失败，请稍后重试。");
  } finally {
    if (!signal.aborted) creating.value = false;
  }
}

async function deleteAllData() {
  const current = workspace;
  const { signal, owner } = current;
  if (loading.value || deletingAll.value || creating.value || archiveBusy.value || !window.confirm("确定删除自己账号下全部占卜记录、进行中的牌阵与解读吗？此操作不可恢复。")) return;
  if (signal.aborted || current !== workspace || owner !== auth.user?.id) return;
  deletingAll.value = true;
  try {
    await deleteMatchmakingData(current.options());
    if (signal.aborted) return;
    disconnect();
    workspace = readingSession(owner);
    Object.assign(archive, { items: [], total: 0, page: 1, totalPages: 0 });
    await Promise.all([loadAccount(), loadArchive(1)]);
  } catch (e) {
    if (!signal.aborted) archiveError.value = readingError(e, "未能确认删除结果，请重新读取记录。");
  } finally {
    if (!signal.aborted) deletingAll.value = false;
  }
}

async function redeemTrial(code) {
  if (redeeming.value || auth.isLoggedIn) return;
  const signal = trialRequest.begin();
  redeeming.value = true;
  gateError.value = "";
  try {
    const user = await auth.redeemTrial(code, { signal });
    if (signal.aborted || !user || auth.user?.id !== user.id) return;
    const access = user.trialAccess || {};
    if (access.status === "COMPLETED" && access.reportId && access.reportAvailable !== false) {
      await router.replace(`/tarot-reading/report/${access.reportId}`);
    }
  } catch (e) {
    if (!signal.aborted) gateError.value = readingError(e, "尚未确认兑换结果，请先刷新页面核对内测资格与解读记录。");
  } finally {
    if (!signal.aborted) redeeming.value = false;
  }
}

// A shuffle that finishes while browsing the gallery has no mounted animation to advance it.
watch([section, flow.drawReady], ([area, ready]) => {
  if (area !== "ritual" && ready && flow.phase.value === "shuffling") flow.finishShuffle();
});

// Move focus to the new step heading so keyboard and screen-reader users follow the ritual.
watch(() => flow.phase.value, async (now, before) => {
  showBoard.value = false;
  if (now === "question") pageError.value = "";
  if (!before || loading.value || section.value !== "ritual") return;
  // Resume and archive visits never play the sounds of a new shuffle or reveal.
  if (before === "spread" && now === "shuffling") moonCue("shuffle");
  if (before === "revealing" && now === "reading") moonCue("light");
  await nextTick();
  if (now !== flow.phase.value || disposed || section.value !== "ritual") return;
  ritualTitle.value?.focus({ preventScroll: true });
  alignStage();
});

watch(() => auth.user?.id, (now, before) => {
  if (now === before) return;
  if (!auth.isMatchmakingTrial) {
    trialRequest.cancel();
    redeeming.value = false;
    gateError.value = "";
  }
  section.value = "ritual";
  Object.assign(archive, { items: [], total: 0, page: 1, totalPages: 0, owner: "" });
  if (now && !trialFinished.value) loadWorkspace();
  else {
    disconnect();
    // A completed trial can still read its archive even though it cannot open a new deck.
    workspace = readingSession(now);
    loading.value = false;
  }
});

onMounted(() => {
  if (auth.isLoggedIn && !trialFinished.value) loadWorkspace();
  else loading.value = false;
});
watch(() => [flow.form.question, flow.form.spreadId, flow.form.optionA, flow.form.optionB], () => {
  flow.problem.value = "";
});
watch([flow.recovery, flow.busy], async ([action, busy]) => {
  if (!action || busy || section.value !== "ritual") return;
  await nextTick();
  retryDraw.value?.focus();
});
onBeforeUnmount(() => {
  disposed = true;
  lifetime.abort();
  disconnect();
});
</script>

<style scoped>
.tarot-shell { display: grid; align-content: start; gap: 18px; }
.oracle-head {
  display: flex; position: relative;
  justify-content: space-between; align-items: center;
  min-height: 89px; gap: 14px; padding-block: 16px;
  border-bottom: 1px solid #d8e5fe26;
}
.oracle-head h1 {
  margin: 0; flex-shrink: 0;
  color: #ffedc5; font: 500 clamp(22px, 2vw, 30px)/1.3 var(--tarot-type);
  letter-spacing: .14em;
}
.oracle-head h1:focus, .ritual-heading h2:focus { outline: none; }
.oracle-tools { display: flex; align-items: center; justify-content: end; gap: clamp(10px, 1.4vw, 22px); }
.tool-entry {
  display: inline-flex; align-items: center; gap: 7px; min-height: 40px;
  background: none; border: 0; padding: 0; flex-shrink: 0; color: #e9d3a9; font-size: 14px;
}
.tool-entry:hover { color: #fff6dd; }
.tool-entry svg { width: 17px; height: 17px; flex-shrink: 0; fill: none; stroke: currentColor; stroke-width: 1.45; stroke-linecap: round; stroke-linejoin: round; }
.ritual-steps {
  display: grid;
  grid-template-columns: repeat(6,minmax(0,1fr));
  gap: 0; width: min(45%, 510px); min-width: 0;
  padding: 0; margin: 0; list-style: none;
}
.ritual-steps li {
  position: relative;
  text-align: center; display: grid; justify-items: center;
  align-content: start; gap: 5px; color: #b5c1d5;
  font-size: 12px; letter-spacing: .08em; font-weight: 500;
}
.ritual-steps li:not(:first-child)::before {
  content: ""; position: absolute; top: 8px; left: calc(-50% + 11px);
  width: calc(100% - 22px); height: 1px; background: #c3d4f036;
}
.ritual-steps li.done::before, .ritual-steps li.current::before {
  background: linear-gradient(90deg, #e6bf77, #e7cc9fb3);
}
.step-star {
  display: block; position: relative; width: 16px; height: 16px;
}
.step-star::before {
  position: absolute; content: ""; inset: 5px; border: 1px solid #a1b0cd;
  border-radius: 50%; transition: border-radius .5s, transform .5s;
}
.done .step-star::before {
  background: #e2be78; border-color: transparent; border-radius: 0; transform: rotate(45deg);
}
.done { color: #f9dfa9; }
.current .step-star::before {
  inset: -1px; background: #ffebba; border: 0;
  clip-path: polygon(50% 0%,62% 36%,100% 50%,62% 62%,50% 100%,38% 62%,0 50%,38% 36%);
}
.current .step-star { filter: drop-shadow(0 0 6px #ffbf64); }
.current .step-label { color: #ffdf9d; }
.ritual, .ritual-table { display: grid; gap: 18px; min-width: 0; grid-template-columns: minmax(0,1fr); }
.ritual { padding-block: 12px 46px; align-content: center; min-height: calc(100svh - var(--nav-space) - 110px); }
.ritual-heading { justify-self: center; max-width: 660px; text-align: center; }
.ritual-heading h2 {
  margin: 0; font: 500 clamp(26px, 2.7vw, 38px)/1.45 var(--tarot-type);
  letter-spacing: .1em; text-shadow: 0 4px 10px #09142d;
}
.ritual-heading p { margin: 7px 0 0; color: var(--tarot-muted); font-size: 14px; text-shadow: 0 1px 4px #04091f; }
.retry-notice { display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: 6px 24px; }
.workspace-error { justify-self: center; align-self: center; margin-block: 12vh; }
.ritual-loading { margin: auto; color: #f2d299; font-family: var(--tarot-type); letter-spacing: .18em; }
.ritual-question { text-align: center; margin: auto; max-width: 550px; color: #c9d6e7; font-size: 13px; }
.ritual-question summary { padding: 4px 8px; }
.ritual-question p { margin: 10px 0 0; font: 500 17px/1.75 var(--tarot-type); color: var(--tarot-ink); }
.trial-finished { text-align: center; max-width: 580px; margin: 10vh auto; }
.trial-finished h2 { margin: 0; font: 500 26px/1.45 var(--tarot-type); }
.trial-finished p { margin: 14px 0 22px; color: var(--tarot-muted); }
.question-orb, .reading-archive, .deck-gallery, .ritual-heading:not(.sr-only), .instant-reading { animation: gentle-in .68s var(--tarot-ease) backwards; }
@keyframes gentle-in { from { opacity: .36; transform: translateY(8px); } }
@media (max-width: 860px) {
  .oracle-head { min-height: 64px; flex-wrap: wrap; gap: 8px; padding: 6px 0 12px; }
  .oracle-head h1 { font-size: 22px; }
  .tool-entry { font-size: 13px; gap: 5px; }
  .oracle-tools { gap: 16px; }
  .ritual-steps { order: 2; width: min(100%,540px); margin: auto; }
  .ritual-steps li { gap: 1px; }
  .tarot-shell { gap: 14px; }
  .ritual { padding-block: 4px 36px; gap: 14px; }
  .ritual-heading p { font-size: 13px; }
}
@media (max-width: 440px) {
  .ritual { align-content: start; }
  .ritual-heading h2 { font-size: 24px; }
  .oracle-tools { gap: 14px; }
  .tool-entry { font-size: 12px; }
  .oracle-head h1 { font-size: 20px; letter-spacing: .1em; }
  .ritual-steps li { font-size: 11px; }
}
@media (max-width: 360px) {
  .oracle-head { gap: 4px; }
  .tool-entry svg { display: none; }
  .tarot-shell { gap: 10px; }
}
</style>

<style>
.tarot-confirm-modal.n-dialog { background: #141c31; color: #fff8e8; border: 1px solid #967846; border-radius: 16px; }
.tarot-confirm-modal .n-dialog__title, .tarot-confirm-modal .n-base-close { color: #fff8e8; }
.tarot-confirm-button { padding: 9px 16px; border: 1px solid transparent; border-radius: 99px; background: linear-gradient(120deg, #f6dc9c, #d6a95c); color: #1b1428; font-weight: 700; cursor: pointer; }
.tarot-confirm-button.quiet { border-color: #c7a45d88; background: transparent; color: #f1dfb6; }
.tarot-confirm-button:focus-visible { outline: 2px solid #f1d18b; outline-offset: 2px; }
</style>
