<template>
  <section class="reading-progress" :class="task.status" aria-labelledby="reading-progress-title">
    <div class="orbits" aria-hidden="true">
      <span class="orbit"><i /></span><span class="orbit"><i /></span><span class="orbit-core" />
    </div>
    <div class="progress-copy">
      <p class="tarot-eyebrow">AI 深度解读</p>
      <h2 id="reading-progress-title" aria-live="polite">{{ stageText }}</h2>
      <ol v-if="!finished" class="steps" aria-label="生成进度">
        <li v-for="(stage,i) in stages" :key="stage.id" :class="{ reached: i <= current }"
          :aria-current="i === current ? 'step' : undefined">{{ stage.label }}</li>
      </ol>
      <p aria-live="polite">{{ message }}</p>
      <p v-if="pollError" class="poll-error" role="status">{{ pollError }}</p>
    </div>
    <router-link v-if="task.status === 'done' && task.reportId" class="tarot-button primary"
      :to="`/tarot-reading/report/${task.reportId}`">打开占卜报告 <span aria-hidden="true">→</span></router-link>
  </section>
</template>

<script setup>
import { computed } from "vue";

const props = defineProps({
  task: { type: Object, required: true },
  pollError: { type: String, default: "" },
});

const stages = [
  { id: "queued", label: "排队", title: "正在等待解读" },
  { id: "preparing", label: "准备", title: "正在整理牌阵与问题" },
  { id: "writing", label: "解读", title: "正在解读各牌位的含义" },
  { id: "saving", label: "保存", title: "正在保存占卜报告" },
];
const current = computed(() => stages.findIndex(stage => stage.id === props.task.stage));
const finished = computed(() => ["error", "done"].includes(props.task.status));
const stageText = computed(() => {
  if (props.task.status === "done") return "解读已经完成";
  if (props.task.status === "error") return "这次解读没有完成";
  return stages[current.value]?.title || "正在准备…";
});
const message = computed(() => {
  if (props.task.status === "error") {
    if (props.task.compensationPending) return "正在处理失败补偿，请稍后再查看。";
    return props.task.error || "请稍后查看任务状态。";
  }
  if (props.task.status === "done") return "报告已保存，可在有效期内从占卜记录打开。";
  return "关掉页面后解读会继续，下次回来可查看进度。";
});
</script>

<style scoped>
.reading-progress {
  display: grid; grid-template-columns: 68px minmax(0,1fr) auto; gap: 22px;
  align-items: center; padding: 18px clamp(16px,3vw,32px);
  border: 1px solid var(--tarot-line); border-radius: 14px; background: var(--tarot-glass);
}
.orbits { position: relative; width: 100%; aspect-ratio: 1; }
.orbit { position: absolute; inset: 0; border: 1px solid #e0be7855; border-radius: 50%; animation: orbit-spin 7s linear infinite; }
.orbit i { position: absolute; top: -3px; left: calc(50% - 3px); width: 6px; height: 6px; border-radius: 50%; background: #f6dc9c; box-shadow: 0 0 10px #f6dc9c; }
.orbit:nth-child(2) { inset: 18%; animation: orbit-spin 4.2s linear infinite reverse; }
.orbit:nth-child(2) i { background: #c8bcff; box-shadow: 0 0 10px #c8bcff; }
.orbit-core { position: absolute; inset: 34%; border-radius: 50%; background: radial-gradient(circle at 40% 35%, #fff6d8, #e0be78 60%, #8f6a2f); }
.done .orbit, .error .orbit { animation-play-state: paused; }
.error .orbit-core { background: radial-gradient(circle at 40% 35%, #ffe2d8, #c97a6c 60%, #6d3530); }
@keyframes orbit-spin { to { transform: rotate(360deg); } }
.progress-copy h2 { margin: 0; font: 500 20px/1.35 var(--tarot-type); }
.progress-copy p:not(.tarot-eyebrow) { margin: 7px 0 0; color: var(--tarot-muted); font-size: 13px; }
.steps { display: flex; flex-wrap: wrap; gap: 8px; margin: 10px 0 0; padding: 0; list-style: none; font-size: 12px; color: #a8bad2; }
.steps li { display: flex; align-items: center; gap: 8px; }
.steps li:not(:first-child)::before { content: ""; width: clamp(8px,2vw,26px); height: 1px; background: currentColor; }
.steps li.reached { color: #f0d199; }
.steps li[aria-current] { color: white; font-weight: 600; }
.progress-copy .poll-error { color: #f2c9a8 !important; }
@media(max-width: 640px) {
  .reading-progress { grid-template-columns: 42px minmax(0,1fr); gap: 12px; padding: 14px 12px; }
  .reading-progress .tarot-button { grid-column: 1/-1; }
  .progress-copy h2 { font-size: 17px; }
}
</style>
