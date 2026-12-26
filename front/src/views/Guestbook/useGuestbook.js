import { nextTick, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useMessage } from 'naive-ui'
import {
  createGuestbookMessage, createGuestbookReply, deleteGuestbookEntry, getGuestbookContext,
  getGuestbookMessages, getGuestbookReplies, likeGuestbookEntry, unlikeGuestbookEntry,
} from '@/api'
import { useConfirmation } from '@/composables/useConfirmation'
import { useAuthStore } from '@/stores/auth'
import { requestChannel } from '@/utils/requestChannel'

export function useGuestbook() {
  const auth = useAuthStore()
  const route = useRoute()
  const toast = useMessage()
  const confirmAction = useConfirmation()
  const lifetime = new AbortController()
  const { signal } = lifetime
  const feed = requestChannel(signal)
  const thread = requestChannel(signal)
  const destination = requestChannel(signal)
  const messages = ref([])
  const page = ref(1)
  const totalPages = ref(1)
  const total = ref(null)
  const loading = ref(false)
  const posting = ref(false)
  const sent = ref(0)
  const messageDraft = ref('')
  const errorMessage = ref('')
  const expandedId = ref(null)
  const highlightedId = ref(null)
  const replies = ref(null)
  const replyDrafts = reactive({})
  const loadingReplies = ref(false)
  const postingReplies = reactive(new Set())
  const busy = reactive(new Set())
  let highlightTimer

  onMounted(async () => {
    if (await loadMessages()) focusRequestedEntry()
  })
  watch(() => route.query.entry, () => {
    if (!loading.value) focusRequestedEntry()
  })
  onBeforeUnmount(() => {
    lifetime.abort()
    clearTimeout(highlightTimer)
  })

  function requestLogin() { auth.requestLogin(route.fullPath) }
  function failure(error, fallback) {
    return error.name === 'AbortError' ? '请求超时，请刷新确认后再试。' : error.message || fallback
  }

  function collapseThread() {
    thread.cancel()
    expandedId.value = null
    loadingReplies.value = false
    replies.value = null
  }

  async function loadMessages(nextPage = 1) {
    const read = feed.begin()
    destination.cancel()
    loading.value = true
    errorMessage.value = ''
    try {
      const data = (await getGuestbookMessages(nextPage, read)).data
      if (read.aborted) return
      if (nextPage > data.totalPages) return loadMessages(data.totalPages)
      messages.value = data.items
      page.value = data.page
      totalPages.value = data.totalPages
      total.value = data.total
      collapseThread()
      return true
    } catch (error) {
      if (!read.aborted) errorMessage.value = failure(error, '留言加载失败')
    } finally {
      if (!read.aborted) loading.value = false
    }
  }

  async function submitMessage() {
    if (posting.value || signal.aborted) return
    if (!auth.isLoggedIn) return requestLogin()
    const content = messageDraft.value.trim()
    if (!content) return toast.warning('请先写下留言内容')
    posting.value = true
    try {
      const created = (await createGuestbookMessage(content, signal)).data
      if (signal.aborted) return
      sent.value++
      messageDraft.value = ''
      toast.success('留言已发布')
      if (await loadMessages()) highlight(created.id)
    } catch (error) {
      if (!signal.aborted) toast.error(failure(error, '发布失败'))
    } finally { posting.value = false }
  }

  function toggleReplies(entry) {
    const id = entry.id
    if (expandedId.value === id) return collapseThread()
    return loadReplies(id)
  }

  // A notification can point to a reply beyond the first page. Render it once
  // while earlier pages load, merging by ID when its own page becomes visible.
  async function loadReplies(id, nextPage = 1, target) {
    const read = thread.begin()
    if (expandedId.value !== id) replies.value = null
    expandedId.value = id
    loadingReplies.value = true
    try {
      const data = (await getGuestbookReplies(id, nextPage, read)).data
      if (read.aborted) return
      const previous = nextPage > 1 ? replies.value?.items || [] : []
      const unique = new Map(previous.map(item => [item.id, item]))
      if (target) unique.set(target.id, target)
      for (const item of data.items) unique.set(item.id, item)
      replies.value = { ...data, items: [...unique.values()].sort((a, b) => a.id - b.id) }
      const parent = messages.value.find(item => item.id === id)
      if (parent) parent.replyCount = data.total
    } catch (error) {
      if (!read.aborted) toast.error(failure(error, '回复加载失败'))
    } finally {
      if (!read.aborted) loadingReplies.value = false
    }
  }

  async function submitReply(parent) {
    const { id } = parent
    if (postingReplies.has(id) || signal.aborted || loadingReplies.value) return
    if (!auth.isLoggedIn) return requestLogin()
    const content = replyDrafts[id]?.trim()
    if (!content) return toast.warning('请先写下回复内容')
    postingReplies.add(id)
    try {
      const created = (await createGuestbookReply(id, content, signal)).data
      if (signal.aborted) return
      replyDrafts[id] = ''
      const current = messages.value.find(item => item.id === id)
      if (current) current.replyCount = (current.replyCount || 0) + 1
      sent.value++
      toast.success('回复已发布')
      if (expandedId.value === id) {
        if (!replies.value) await loadReplies(id, 1, created)
        else if (!replies.value.items.some(item => item.id === created.id)) replies.value.items.push(created)
        highlight(created.id)
      }
    } catch (error) {
      if (!signal.aborted) toast.error(failure(error, '回复发布失败'))
    } finally { postingReplies.delete(id) }
  }

  async function toggleLike(entry) {
    if (!auth.isLoggedIn) return requestLogin()
    if (busy.has(entry.id) || signal.aborted || entry.authorId === auth.user?.id) return
    busy.add(entry.id)
    try {
      const change = entry.likedByMe ? unlikeGuestbookEntry : likeGuestbookEntry
      const { data } = await change(entry.id, signal)
      if (signal.aborted) return
      const list = entry.parentId ? replies.value?.items : messages.value
      const current = list?.find(item => item.id === entry.id)
      if (current) Object.assign(current, { likedByMe: data.likedByMe, likeCount: data.likeCount })
    } catch (error) {
      if (!signal.aborted) toast.error(failure(error, '操作失败'))
    } finally { busy.delete(entry.id) }
  }

  async function removeEntry(entry) {
    if (!entry.canDelete || busy.has(entry.id) || signal.aborted) return
    const type = entry.parentId ? '回复' : '留言'
    const detail = entry.parentId ? '删除后无法恢复。' : '关联回复也会被删除，无法恢复。'
    if (!await confirmAction(`删除这条${type}？`, detail, '确认删除') || signal.aborted) return
    busy.add(entry.id)
    try {
      await deleteGuestbookEntry(entry.id, signal)
      if (signal.aborted) return
      toast.success(type + '已删除')
      if (entry.parentId) {
        const parent = messages.value.find(item => item.id === entry.parentId)
        if (parent) parent.replyCount = Math.max(0, parent.replyCount - 1)
        if (expandedId.value === entry.parentId) {
          if (replies.value) replies.value.items = replies.value.items.filter(item => item.id !== entry.id)
          await loadReplies(entry.parentId)
        }
      } else {
        delete replyDrafts[entry.id]
        messages.value = messages.value.filter(item => item.id !== entry.id)
        await loadMessages(page.value)
      }
    } catch (error) {
      if (!signal.aborted) toast.error(failure(error, '删除失败'))
    } finally { busy.delete(entry.id) }
  }

  async function highlight(id, scroll = false) {
    if (signal.aborted) return
    clearTimeout(highlightTimer)
    highlightedId.value = id
    highlightTimer = setTimeout(() => { highlightedId.value = null }, 2400)
    if (!scroll) return
    await nextTick()
    if (signal.aborted || highlightedId.value !== id) return
    const behavior = matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth'
    document.getElementById(`entry-${id}`)?.scrollIntoView({ behavior, block: 'center' })
  }

  async function focusRequestedEntry() {
    const read = destination.begin()
    const entryId = Number(route.query.entry)
    if (entryId <= 0 || !Number.isSafeInteger(entryId) || read.aborted) return
    try {
      const { rootEntry, entry } = (await getGuestbookContext(entryId, read)).data
      if (read.aborted) return
      const index = messages.value.findIndex(item => item.id === rootEntry.id)
      if (index === -1) messages.value.unshift(rootEntry)
      else messages.value[index] = rootEntry
      if (entry.parentId) await loadReplies(rootEntry.id, 1, entry)
      if (!read.aborted) highlight(entryId, true)
    } catch (error) {
      if (!read.aborted) errorMessage.value = failure(error, '目标留言已不可用')
    }
  }

  return {
    messages, page, totalPages, total, loading, posting, sent, messageDraft, errorMessage,
    expandedId, highlightedId, replies, replyDrafts, loadingReplies, postingReplies, busy,
    loadMessages, requestLogin, submitMessage, toggleReplies, loadReplies, submitReply, toggleLike, removeEntry,
  }
}
