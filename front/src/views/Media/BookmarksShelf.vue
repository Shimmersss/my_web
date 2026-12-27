<template>
  <section aria-labelledby="saved-title">
    <div class="saved-lead">
      <div>
        <h2 id="saved-title" class="cine-h2">我的收藏 <small>{{ bookmarks.length }}</small></h2>
        <p class="cine-caption">保存来源页和备注，或用收藏的资料新建私有剧集。</p>
      </div>
      <div class="cine-actions">
        <button class="cine-icon-button" @click="$emit('refresh')" :disabled="loading" aria-label="刷新收藏夹"><CineIcon name="refresh" /></button>
        <button class="cine-action primary" @click="add = true"><CineIcon name="link" />添加链接</button>
      </div>
    </div>
    <label v-if="bookmarks.length" class="cine-query">
      <CineIcon name="search" />
      <input type="search" aria-label="搜索收藏夹" placeholder="搜索标题、来源或备注" v-model="query" />
    </label>
    <ul v-if="results.length" class="cards">
      <li v-for="item in results" :key="item.id">
        <SourceEntry :item="item" stored :busy="busy.has(externalLink(item.url))"
          @remove="$emit('remove', item)" @build="$emit('build', $event)" />
      </li>
    </ul>
    <div v-else-if="bookmarks.length" class="empty">
      <p>没有找到收藏项。</p><button class="cine-action" @click="query = ''">清除搜索</button>
    </div>
    <div v-else-if="loading" class="cine-note" role="status">正在读取收藏夹…</div>
    <div v-else class="empty">
      <span class="bookmark"><CineIcon name="bookmark" :size="36" /></span>
      <h3>把想看的影片和资料留在这里</h3>
      <p>在检索结果中点「收藏」，也可以直接添加公开的 HTTPS 链接。</p>
      <button class="cine-action" @click="$emit('discover')"><CineIcon name="explore" />查找资源</button>
    </div>
  </section>

  <DialogFrame v-if="add" :busy="submitting" labelledby="add-link-title" @close="close" class="link-dialog">
    <form @submit.prevent="submit">
      <header>
        <h2 class="cine-h2" id="add-link-title">添加链接</h2>
        <button type="button" :disabled="submitting" class="cine-icon-button" aria-label="关闭添加链接" @click="close"><CineIcon name="close" /></button>
      </header>
      <label class="cine-field">标题<input type="text" required autofocus maxlength="200" v-model="title" placeholder="片名或资料名称" /></label>
      <label class="cine-field">来源页网址<input type="url" required maxlength="2048" autocomplete="off" inputmode="url" v-model="url" placeholder="https://" /></label>
      <label class="cine-field">备注<textarea rows="3" maxlength="2000" v-model="note" placeholder="记录授权、作者或观看说明（选填）"></textarea></label>
      <p class="cine-caption">请使用公开网页地址，避免输入带访问令牌或个人信息的链接。</p>
      <p v-if="error" role="alert" class="cine-error">{{ error }}</p>
      <div class="actions">
        <button type="button" :disabled="submitting" class="cine-action" @click="close">取消</button>
        <button class="cine-action primary" :disabled="submitting">{{ submitting ? '保存中…' : '保存链接' }}</button>
      </div>
    </form>
  </DialogFrame>
</template>
<script setup>
import { computed, ref } from 'vue'
import { externalLink } from './catalogue'
import SourceEntry from './SourceEntry.vue'
import CineIcon from './CineIcon.vue'
import DialogFrame from './DialogFrame.vue'
const props = defineProps({ bookmarks: Array, busy: Set, loading: Boolean })
const emit = defineEmits(['save','remove','refresh','discover','build'])
const add = ref(false)
const submitting = ref(false)
const title = ref('')
const url = ref('')
const note = ref('')
const error = ref('')
const query = ref('')
const results = computed(() => {
  const needle = query.value.trim().normalize('NFKC').toLowerCase()
  return props.bookmarks.filter(b => !needle || [b.title,b.url,b.source,b.description,b.license]
    .some(text => String(text || '').normalize('NFKC').toLowerCase().includes(needle)))
})
function close() {
  if (submitting.value) return
  add.value = false
  title.value = url.value = note.value = error.value = ''
}
function submit() {
  if (submitting.value) return
  const link = externalLink(url.value.trim())
  if (!title.value.trim()) { error.value = '请填写标题。'; return }
  if (!link || link.length > 2048) { error.value = '请使用不含账号密码的公开 HTTPS 链接，最多 2048 字。'; return }
  if (props.bookmarks.some(b => externalLink(b.url) === link)) { error.value = '这条链接已在收藏夹中。'; return }
  submitting.value = true
  error.value = ''
  emit('save', {
    title: title.value.trim(), url: link, source: '手动添加', description: note.value.trim()
  }, issue => {
    submitting.value = false
    if (issue) { error.value = issue; return }
    query.value = ''
    close()
  })
}
</script>
<style scoped>
.saved-lead, header, .actions { display: flex; align-items: center; justify-content: space-between; gap: 16px; flex-wrap: wrap; }
.saved-lead { padding: clamp(20px,3.2vw,40px); border-radius: var(--frame-radius); background: var(--desk-soft); margin-bottom: 26px; }
.saved-lead p { margin-top: 9px; font-size: 14px; }
.saved-lead small { color: var(--desk-muted); font: 500 15px/1.5 sans-serif; }
.saved-lead .cine-actions { margin-left: auto; }
section .cine-query { width: min(460px,100%); margin-bottom: 20px; background: var(--desk-surface); }
.empty { display: grid; justify-items: center; gap: 15px; text-align: center; padding: clamp(24px,4vw,56px) 15px; }
.empty p { color: var(--desk-muted); max-width: 38ch; line-height: 1.8; font-size: 14px; }
.empty h3 { font-family: var(--station-serif); font-size: 21px; }
.bookmark { width: 72px; aspect-ratio: 1; border-radius: 18px; color: var(--desk-accent); background: var(--desk-tint); display: grid; place-content: center; transform: rotate(-5deg); }
.link-dialog.cine-dialog { width: min(calc(100vw - 20px), 530px); }
form { padding: clamp(18px,3vw,32px); display: grid; gap: 17px; }
.actions { justify-content: flex-end; gap: 8px; }
</style>
