<template>
  <div class="guestbook-page tool-page">
    <div class="station-width book-wrap">
      <header class="book-intro">
        <div>
          <h1>小站留言簿</h1>
          <p>聊聊最近的发现，或给小站捎个建议。</p>
        </div>
        <StationMail :sent="sent" />
      </header>

      <div class="book-layout">
        <section class="composer" aria-labelledby="composer-title">
          <div class="paper-edge"></div>
          <header class="section-head">
            <h2 id="composer-title">写一条留言</h2>
            <span v-if="auth.isLoggedIn" class="signature">{{ auth.user?.username }}</span>
          </header>
          <template v-if="auth.isLoggedIn">
            <n-input ref="editor" v-model:value="messageDraft" type="textarea" :input-props="{ 'aria-label': '公开留言' }"
              maxlength="1000" show-count :disabled="posting" :autosize="{ minRows: 4, maxRows: 9 }"
              placeholder="想对大家说些什么？" @keydown="shortcut($event, submitMessage)" />
            <div class="topics" aria-label="留言起句">
              <button v-for="topic in topics" :key="topic.label" type="button" :disabled="posting" @click="startWith(topic)">{{ topic.label }}</button>
            </div>
            <small>留言公开可见，请勿填写个人联系方式。</small>
            <div class="send-row">
              <span>⌘ / Ctrl + Enter</span>
              <n-button type="primary" :loading="posting" :disabled="!messageDraft.trim()" @click="submitMessage">
                <template #icon><n-icon><PaperPlaneOutline /></n-icon></template>发布留言
              </n-button>
            </div>
          </template>
          <template v-else>
            <p>这里的留言公开可见。登录后可以留言、回复和点赞，也能收到站内通知。</p>
            <n-button type="primary" size="large" block @click="requestLogin">
              <template #icon><n-icon><CreateOutline /></n-icon></template>登录后留言
            </n-button>
          </template>
        </section>

        <section class="thread-section" aria-labelledby="message-list-title" :aria-busy="loading">
          <header class="section-head">
            <h2 id="message-list-title">大家的留言 <span v-if="total != null" class="count">{{ total }}</span></h2>
            <n-button text :loading="loading" :disabled="posting" @click="loadMessages()">
              <template #icon><n-icon><RefreshOutline /></n-icon></template>刷新
            </n-button>
          </header>
          <n-alert v-if="errorMessage" type="error" closable :title="errorMessage" @close="errorMessage = ''" />
          <n-spin :show="loading">
            <div v-if="!messages.length && !errorMessage" class="empty-thread">
              <template v-if="!loading">
                <svg viewBox="0 0 132 90" fill="none" aria-hidden="true" stroke-width="2.3" stroke-linejoin="round" stroke-linecap="round">
                  <g transform="rotate(-9 71 44)" stroke="var(--station-teal)">
                    <rect x="32" y="14" width="83" height="57" rx="4" fill="var(--station-teal-soft)" />
                    <rect x="20" y="22" width="83" height="57" rx="4" fill="var(--desk-surface)"/>
                    <path d="M33 43h28m-28 9h19m-19 9h24m10-28v36" stroke-width="1.6"/>
                    <path d="M77 32h16v19H77z" fill="var(--desk-tint)" stroke="var(--desk-accent)"/>
                    <path d="M85 36q0 5 5 5-5 0-5 5 0-5-5-5 5 0 5-5Z" fill="var(--desk-accent)" stroke="var(--desk-accent)"/>
                  </g>
                  <path d="M11 14h12m-6-6v12m96 39h9m-5-4v9" stroke="var(--desk-accent)"/>
                </svg>
                <h3>第一张明信片，等你落笔</h3>
                <p>发布的留言会出现在这里。</p>
              </template>
            </div>
            <div class="message-list">
              <EntryCard v-for="entry in messages" :key="entry.id" :entry="entry"
                :highlighted="highlightedId === entry.id" :busy="busy.has(entry.id)" :expanded="expandedId === entry.id"
                @toggle="toggleReplies(entry)" @like="toggleLike" @delete="removeEntry">
                <section v-if="expandedId === entry.id" class="replies" aria-label="留言回复">
                  <n-spin :show="loadingReplies">
                    <div class="reply-list">
                      <EntryCard v-for="reply in replies?.items" :key="reply.id" :entry="reply" reply
                        :highlighted="highlightedId === reply.id" :busy="busy.has(reply.id)" @like="toggleLike" @delete="removeEntry" />
                      <n-button v-if="!replies && !loadingReplies" text type="primary" @click="loadReplies(entry.id)">重新加载回复</n-button>
                      <n-button v-else-if="replies?.page < replies?.totalPages" text type="primary"
                        :disabled="loadingReplies || postingReplies.has(entry.id)" @click="loadReplies(entry.id, replies.page + 1)">加载更多回复</n-button>
                    </div>
                  </n-spin>
                  <div v-if="auth.isLoggedIn" class="reply-composer">
                    <n-input v-model:value="replyDrafts[entry.id]" type="textarea" maxlength="500" show-count
                      :input-props="{ 'aria-label': '公开回复' }" :disabled="postingReplies.has(entry.id)"
                      :autosize="{ minRows: 2, maxRows: 5 }" placeholder="写下公开回复…"
                      @keydown="shortcut($event, () => submitReply(entry))" />
                    <n-button type="primary" :loading="postingReplies.has(entry.id)" :disabled="loadingReplies || !replyDrafts[entry.id]?.trim()"
                      @click="submitReply(entry)">发布回复</n-button>
                  </div>
                  <n-button v-else text type="primary" @click="requestLogin">登录后回复</n-button>
                </section>
              </EntryCard>
            </div>
          </n-spin>
          <nav v-if="totalPages > 1" class="pages" aria-label="留言翻页">
            <n-button :disabled="loading || page <= 1" @click="loadMessages(page - 1)">上一页</n-button>
            <span aria-live="polite">{{ page }} / {{ totalPages }}</span>
            <n-button :disabled="loading || page >= totalPages" @click="loadMessages(page + 1)">下一页</n-button>
          </nav>
        </section>
      </div>
    </div>
  </div>
</template>

<script setup>
import { nextTick, ref } from 'vue'
import { NAlert, NButton, NIcon, NInput, NSpin } from 'naive-ui'
import { CreateOutline, PaperPlaneOutline, RefreshOutline } from '@vicons/ionicons5'
import { useAuthStore } from '@/stores/auth'
import EntryCard from './EntryCard.vue'
import StationMail from './StationMail.vue'
import { useGuestbook } from './useGuestbook'

const auth = useAuthStore()
const {
  messages, page, totalPages, total, loading, posting, sent, messageDraft, errorMessage,
  expandedId, highlightedId, replies, replyDrafts, loadingReplies, postingReplies, busy,
  loadMessages, requestLogin, submitMessage, toggleReplies, loadReplies, submitReply, toggleLike, removeEntry,
} = useGuestbook()

const editor = ref(null)
const topics = [
  { label: '打个招呼', text: '你好，闪闪小站！' },
  { label: '分享发现', text: '最近发现了' },
  { label: '提个建议', text: '希望小站可以' },
]
async function startWith(topic) {
  const draft = messageDraft.value.trimEnd()
  const previous = topics.some(item => item.text === draft)
  const next = draft && !previous ? draft + '\n' + topic.text : topic.text
  if (next.length <= 1000) messageDraft.value = next
  await nextTick()
  editor.value?.focus()
}
function shortcut(event, submit) {
  if (!event.isComposing && !event.repeat && (event.metaKey || event.ctrlKey) && event.key === 'Enter') {
    event.preventDefault()
    submit()
  }
}
</script>

<style scoped lang="scss">
.book-wrap { max-width: 1060px; color: var(--desk-text); }
.book-intro, .section-head, .send-row, .pages { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
.book-intro { padding-bottom: 15px; margin-bottom: 30px; border-bottom: 1px solid var(--desk-border); }
.book-intro h1 { font: 500 clamp(28px, 3.4vw, 44px)/1.35 var(--station-serif); margin: 0 0 9px; }
.book-intro p, .composer p, .empty-thread p { margin: 0; line-height: 1.8; color: var(--desk-muted); }
.book-intro .station-mail { width: min(36%, 360px); flex: none; }
.book-layout { display: grid; grid-template-columns: minmax(300px, 36%) minmax(0, 1fr); align-items: start; gap: clamp(20px, 4vw, 50px); }
.section-head { min-height: 40px; }
.section-head h2 { display: flex; align-items: center; gap: 12px; font: 500 23px/1.3 var(--station-serif); margin: 0; flex: none; }
.signature { color: var(--station-teal); font-size: 14px; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
.composer {
  position: relative;
  padding: 22px;
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 14px;
  border-radius: var(--desk-radius);
  background: var(--desk-surface);
  border: 1px solid var(--desk-border);
  box-shadow: var(--desk-shadow);
}
@media (min-width: 801px) and (min-height: 700px) { .composer { position: sticky; top: 92px; } }
.paper-edge { position: absolute; inset: 0 14px auto; height: 4px; background: repeating-linear-gradient(120deg, var(--station-teal) 0 12px, transparent 12px 18px, var(--desk-accent) 18px 30px, transparent 30px 36px); opacity: .7; }
.composer small, .send-row span { color: var(--desk-muted); font-size: 13px; }
.composer small { line-height: 1.7; }
.topics { display: flex; flex-wrap: wrap; gap: 6px; }
.topics button { font-size: 13px; color: var(--station-teal); background: var(--station-teal-soft); min-height: 34px; padding: 0 10px; border: 0; border-radius: 10px; cursor: pointer; }
.topics button:enabled:hover { box-shadow: inset 0 0 0 1px currentColor; }
.send-row :deep(.n-button) { min-height: 42px; }
.thread-section, .message-list, .reply-list, .replies, .reply-composer { display: grid; grid-template-columns: minmax(0, 1fr); gap: 14px; min-width: 0; }
.count { padding: 4px 9px; border-radius: 10px; background: var(--desk-soft); color: var(--desk-muted); font: 500 14px/1.2 system-ui, sans-serif; }
.empty-thread { display: grid; justify-items: center; align-content: center; text-align: center; padding: 36px 12px; min-height: 215px; border-radius: 16px; border: 1px dashed var(--desk-border); }
.empty-thread svg { width: 102px; }
.empty-thread h3 { font: 500 20px/1.5 var(--station-serif); margin: 14px 0 6px; }
.empty-thread p { font-size: 14px; }
.replies { margin-top: 8px; padding: 14px 0 4px; border-top: 1px solid var(--desk-border); }
.reply-list, .reply-composer { gap: 10px; }
.reply-composer :deep(.n-button) { justify-self: end; min-height: 40px; }
.pages { justify-content: center; font-size: 14px; }
@media (max-width: 800px) {
  .book-layout { grid-template-columns: minmax(0, 1fr); gap: 24px; }
  .book-intro { margin-bottom: 20px; }
  .book-intro .station-mail { width: 38%; }
  .composer { padding: 16px; gap: 12px; }
  .section-head h2 { font-size: 21px; }
  .book-intro p, .composer p { font-size: 14px; }
}
@media (max-width: 520px) {
  .book-intro { padding-bottom: 0; border: 0; }
  .book-intro h1 { margin-bottom: 4px; }
  .book-intro .station-mail { width: 41%; }
  .book-intro p { line-height: 1.6; }
  .send-row span { display: none; }
  .send-row :deep(.n-button) { width: 100%; }
  .topics button { flex: 1 1 auto; padding-inline: 7px; min-height: 38px; }
  .empty-thread { padding: 20px 8px; min-height: 190px; }
}
</style>
