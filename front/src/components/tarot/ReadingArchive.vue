<template>
  <section class="reading-archive" aria-labelledby="reading-archive-title" :aria-busy="busy">
    <header class="archive-header">
      <div>
        <p class="tarot-eyebrow">READING ARCHIVE</p>
        <h2 id="reading-archive-title">{{ isRoot ? "全站占卜记录" : "占卜记录" }}</h2>
        <small v-if="!error" role="status">{{ busy ? "正在读取记录…" : `共 ${archive.total} 份报告` }}</small>
      </div>
      <div class="archive-actions">
        <button v-if="canDeleteAll" type="button" class="tarot-text-button danger" :disabled="busy" @click="$emit('delete-all')">删除我的占卜数据</button>
      </div>
    </header>

    <form v-if="isRoot" class="archive-filter" @submit.prevent="$emit('filter', ownerDraft)">
      <label>按用户名筛选<input v-model.trim="ownerDraft" maxlength="80" placeholder="输入完整或部分用户名" /></label>
      <button type="submit" class="tarot-button quiet" :disabled="busy">筛选</button>
      <button v-if="ownerDraft || archive.owner" :disabled="busy" type="button" class="tarot-button quiet" @click="ownerDraft = ''; $emit('filter', '')">清除</button>
    </form>

    <div v-if="error" class="tarot-notice error archive-error" role="alert">
      <span>{{ error }}</span>
      <button type="button" class="tarot-text-button" :disabled="busy" @click="$emit('retry')">重新读取记录</button>
    </div>
    <div v-else-if="!busy && !archive.total" class="empty-copy">
      <AstrolabeSigil />
      <h3>{{ archive.owner ? "没有匹配的记录" : "还没有占卜报告" }}</h3>
      <p v-if="archive.owner">可以清除筛选再查看。</p>
      <p v-else>完成 AI 深度解读后，报告会在这里保留 {{ retentionDays }} 天。即时牌义不会单独存档。</p>
      <button type="button" class="tarot-button quiet" @click="$emit('back')">返回占卜</button>
    </div>
    <ul v-else class="archive-rows">
      <li v-for="item in archive.items" :key="item.id">
        <router-link class="archive-row" :to="reportLink(item)">
          <span v-if="isRoot" class="row-owner">{{ item.ownerLabel || "未知用户" }}</span>
          <span class="row-title">{{ isTarot(item) ? (item.title || "占卜报告") : "旧版报告（只读）" }}</span>
          <span class="row-type">{{ isTarot(item) ? (item.subtitle || item.personalityLabel || "月下占卜") : "保存期内可查看" }}</span>
          <span class="row-date">{{ formatDate(item.createdAt) }}</span>
          <span aria-hidden="true">→</span>
        </router-link>
      </li>
    </ul>

    <nav v-if="!error && archive.totalPages > 1" class="archive-pagination" aria-label="占卜记录分页">
      <button type="button" class="tarot-button quiet" :disabled="busy || archive.page <= 1" @click="$emit('page', archive.page - 1)">上一页</button>
      <span>第 {{ archive.page }} / {{ archive.totalPages }} 页</span>
      <button type="button" class="tarot-button quiet" :disabled="busy || archive.page >= archive.totalPages" @click="$emit('page', archive.page + 1)">下一页</button>
    </nav>
  </section>
</template>

<script setup>
import { ref } from "vue";
import AstrolabeSigil from "./AstrolabeSigil.vue";
import { TAROT_READING_VERSION } from "@/utils/tarotReading";

const props = defineProps({
  archive: { type: Object, required: true },
  busy: Boolean,
  error: { type: String, default: "" },
  retentionDays: { type: Number, default: 30 },
  isRoot: { type: Boolean, default: false },
  canDeleteAll: { type: Boolean, default: false },
});
defineEmits(["back", "filter", "page", "delete-all", "retry"]);

const ownerDraft = ref(props.archive.owner || "");
// Legacy rows may carry no report_version at all, so anything that is not a tarot reading is legacy.
const isTarot = item => item.reportVersion === TAROT_READING_VERSION;
const reportLink = item => (isTarot(item) ? `/tarot-reading/report/${item.id}` : `/tarot-reading/legacy/${item.id}`);
const formatDate = value => (value ? new Intl.DateTimeFormat("zh-CN", { dateStyle: "medium", timeStyle: "short" }).format(new Date(value)) : "—");
</script>

<style scoped>
.reading-archive { width: min(100%,976px); margin: 24px auto 60px; }
.archive-header { display: flex; justify-content: space-between; align-items: flex-end; gap: 16px; }
.archive-header h2 { margin: 0 0 6px; color: #fff4dc; font: 500 clamp(26px,3vw,36px)/1.3 var(--tarot-type); }
.archive-header small { color: var(--tarot-muted); }
.archive-actions { display: flex; gap: 12px; align-items: center; }
.archive-filter { display: flex; gap: 9px; align-items: end; margin-top: 18px; padding: 14px; border-radius: 12px; background: #102038ad; }
.archive-filter label { display: grid; flex: 1; gap: 6px; color: var(--tarot-muted); font-size: 12px; }
.archive-filter input { min-width: 0; padding: 10px 12px; border: 1px solid #b8975c88; border-radius: 9px; background: #0b1124cc; color: #fff8e8; font: inherit; font-size: 16px; height: 46px; }
.reading-archive .archive-error { display: flex; gap: 8px 24px; align-items: center; flex-wrap: wrap; margin-top: 20px; }
.empty-copy { display: grid; gap: 16px; text-align: center; justify-items: center; padding: clamp(36px,7vw,96px) 0; }
.empty-copy .astrolabe { width: min(48%,184px); margin-bottom: 10px; }
.empty-copy h3 { margin: 0; font: 500 clamp(22px,2vw,28px)/1.4 var(--tarot-type); }
.empty-copy p { margin: 0 0 8px; color: #d8e5f4; font-size: 14px; text-shadow: 0 1px 6px #041125; }
.archive-rows { display: grid; gap: 8px; margin: 18px 0 0; padding: 0; list-style: none; }
.archive-row {
  display: grid;
  grid-template-columns: minmax(0, 1.4fr) minmax(0, 1fr) auto auto;
  gap: 12px;
  align-items: center;
  padding: 14px 16px;
  border: 1px solid #8d7a5855;
  border-radius: 12px;
  background: #101f37d9;
  color: #f4ead4;
  text-decoration: none;
  transition: border-color .2s ease, transform .2s ease;
}
.archive-row:hover { border-color: #e0be78; transform: translateX(3px); }
.archive-row:focus-visible { outline: 2px solid #f1d18b; outline-offset: 2px; }
.row-owner, .row-type, .row-date { color: var(--tarot-muted); font-size: 12px; }
.row-title { font-weight: 700; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.row-date { white-space: nowrap; }
.archive-row:has(.row-owner) { grid-template-columns: minmax(80px, .7fr) minmax(0, 1.4fr) minmax(0, 1fr) auto auto; }
.archive-pagination { display: flex; justify-content: center; align-items: center; gap: 14px; margin-top: 20px; color: var(--tarot-muted); font-size: 13px; }

@media (max-width: 760px) {
  .reading-archive { margin: 6px auto 20px; }
  .archive-header { align-items: center; flex-wrap: wrap; gap: 6px; }
  .empty-copy { gap: 12px; padding: 18px 0; }
  .empty-copy .astrolabe { width: min(30%,120px); margin-bottom: 0; }
  .archive-filter label { min-width: 0; }
  .archive-filter input { max-width: 100%; height: 44px; }
  .archive-pagination { flex-wrap: wrap; gap: 8px; }
  .archive-row, .archive-row:has(.row-owner) { grid-template-columns: minmax(0, 1fr) auto; gap: 4px 10px; }
  .archive-row > span:not(:last-child) { grid-column: 1; }
  .archive-row > span:last-child { grid-column: 2; grid-row: 1 / span 4; }
  .archive-filter { flex-wrap: wrap; }
  .archive-filter label { flex-basis: 135px; }
  .archive-filter input { width: 100%; font-size: 16px; }
  .archive-filter input::placeholder { font-size: 13px; }
}
@media (prefers-reduced-motion: reduce) { .archive-row { transition: none; } }
</style>
