<template>
  <section v-show="panel === 'users-panel'" id="users-panel" class="admin-panel">
    <header class="panel-title">
      <h2>用户管理</h2>
      <span class="muted" role="status">显示 {{ filteredUsers.length }} / {{ users.length }} 人</span>
    </header>
    <div class="filters">
      <input v-model="person" type="search" placeholder="查找用户名" aria-label="查找用户名" autocomplete="off" />
      <select v-model="state" aria-label="账号状态">
        <option value="all">全部状态</option>
        <option value="active">正常</option>
        <option value="disabled">已停用</option>
      </select>
    </div>
    <p class="panel-desc">调整积分时，正数增加，负数扣减。每次调整都会记入积分流水。</p>
    <p v-if="!filteredUsers.length" class="empty">没有匹配的用户</p>
    <div v-else class="account-table">
      <table>
        <thead><tr><th>用户</th><th>余额</th><th>调整积分</th><th>账户操作</th></tr></thead>
        <tbody>
          <tr v-for="user in visibleUsers" :key="user.id">
            <th scope="row">
              <strong>{{ user.username }}</strong>
              <span class="account-state" :class="{ disabled: !user.enabled }">
                {{ user.role === 'ROOT' ? '管理员' : '普通用户' }} · {{ user.enabled ? '正常' : '已停用' }}
              </span>
            </th>
            <td class="balance">{{ user.credits }} <small>积分</small></td>
            <td>
              <div class="adjust">
                <input v-model.trim="adjustForms[user.id]" :disabled="pending" autocomplete="off" maxlength="11"
                  :aria-label="'调整 ' + user.username + ' 的积分'" type="text" placeholder="± 积分" />
                <button type="button" class="small" :disabled="!canApply(user) || pending" @click="adjust(user)">应用</button>
              </div>
              <small v-if="adjustForms[user.id] && !canApply(user)" class="debit">请填非零整数，余额不能为负或超限。</small>
            </td>
            <td>
              <div class="user-actions">
                <button type="button" class="small" @click="viewHistory(user)">流水</button>
                <button type="button" class="small" :disabled="pending" @click="$emit('reset', user)">重置密码</button>
                <button v-if="user.role !== 'ROOT'" type="button" class="small" :disabled="pending" :class="{ danger: user.enabled }"
                  @click="toggle(user)">{{ user.enabled ? '停用' : '启用' }}</button>
              </div>
            </td>
          </tr>
        </tbody>
      </table>
      <div v-if="pages > 1" class="pagination-controls">
        <button class="small" :disabled="page <= 1" @click="page--">上一页</button>
        <span aria-live="polite">{{ page }} / {{ pages }}</span>
        <button class="small" :disabled="page >= pages" @click="page++">下一页</button>
      </div>
    </div>
  </section>
  <section v-show="panel === 'transactions-panel'" id="transactions-panel" class="admin-panel">
    <header class="panel-title">
      <h2>积分流水</h2>
      <span class="muted" role="status">最近 {{ transactions.length }} 条中匹配 {{ filteredEntries.length }} 条</span>
    </header>
    <div class="filters">
      <input v-model="owner" type="search" placeholder="按用户名查找" aria-label="按用户名查找流水" autocomplete="off" />
      <select v-model="kind" aria-label="流水类型">
        <option value="">全部类型</option>
        <option value="incoming">全部入账</option>
        <option v-for="item in kinds" :key="item" :value="item">{{ typeLabel(item) }}</option>
      </select>
    </div>
    <button v-if="exactOwner" type="button" class="small" @click="owner = ''">仅看 {{ exactOwner }}　×</button>
    <p v-if="!filteredEntries.length" class="empty">{{ transactions.length ? '没有匹配的流水' : '暂无积分流水' }}</p>
    <ul v-else class="entries">
      <li v-for="entry in filteredEntries" :key="entry.id">
        <div><strong>{{ entry.username }}</strong><time>{{ formatDate(entry.created_at) }}</time></div>
        <span class="entry-kind">{{ typeLabel(entry.kind) }}</span>
        <div class="change">
          <strong :class="entry.amount > 0 ? 'credit' : 'debit'">{{ entry.amount > 0 ? '+' : '' }}{{ entry.amount }}</strong>
          <small>余额 {{ entry.balance_after }}</small>
        </div>
      </li>
    </ul>
  </section>
</template>

<script setup>
import { computed, onBeforeUnmount, reactive, ref, watch } from 'vue'
import { useMessage } from 'naive-ui'
import { adjustUserCredits, updateAdminUserStatus } from '@/api'
import { useAuthStore } from '@/stores/auth'
import { useConfirmation } from '@/composables/useConfirmation'

const props = defineProps({
  panel: { type: String, required: true },
  users: { type: Array, required: true },
  transactions: { type: Array, required: true },
})
const emit = defineEmits(['reload', 'reset', 'history'])
const auth = useAuthStore()
const message = useMessage()
const confirmAction = useConfirmation()
const adjustForms = reactive({})
const person = ref('')
const state = ref('all')
const page = ref(1)
const perPage = 12
const owner = ref('')
const exactOwner = ref('')
const kind = ref('')
const pending = ref(false)
const lifetime = new AbortController()
const signal = lifetime.signal
onBeforeUnmount(() => lifetime.abort())

function matches(name, query) {
  return name?.toLowerCase().includes(query.trim().toLowerCase())
}
const filteredUsers = computed(() => props.users.filter(user =>
  (state.value === 'all' || Boolean(user.enabled) === (state.value === 'active')) && matches(user.username, person.value)
))
const pages = computed(() => Math.max(1, Math.ceil(filteredUsers.value.length / perPage)))
const visibleUsers = computed(() => filteredUsers.value.slice((page.value - 1) * perPage, page.value * perPage))
watch([person, state], () => { page.value = 1 })
watch(pages, count => { page.value = Math.min(page.value, count) })

const kinds = computed(() => [...new Set(['SPEND', ...props.transactions.map(tx => tx.kind)])])
const filteredEntries = computed(() => props.transactions.filter(tx =>
  (!kind.value || (kind.value === 'incoming' ? tx.amount > 0 : tx.kind === kind.value)) &&
  (exactOwner.value ? tx.username === exactOwner.value : matches(tx.username, owner.value))
))
watch(kinds, values => { if (kind.value !== 'incoming' && !values.includes(kind.value)) kind.value = '' })
watch(owner, text => { if (text !== exactOwner.value) exactOwner.value = '' })
function openOverview(section, filter = '') {
  if (section === 'users-panel') {
    person.value = ''
    state.value = 'all'
    page.value = 1
  } else if (section === 'transactions-panel') {
    exactOwner.value = owner.value = ''
    kind.value = filter
  }
}
defineExpose({ openOverview })
function viewHistory(user) {
  exactOwner.value = owner.value = user.username
  kind.value = ''
  emit('history')
}
const labels = {
  ADMIN_ADJUST: '管理员调整', INVITE_GRANT: '注册赠送', SPEND: '任务扣费',
  REFUND: '任务退款', DAILY_CHECKIN: '每日签到',
}
function typeLabel(key) { return labels[key] || key }
const display = new Intl.DateTimeFormat('zh-CN', { timeZone: 'Asia/Shanghai', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })
function formatDate(value) {
  return value && Number.isFinite(Date.parse(value)) ? display.format(new Date(value)) : '—'
}

function canApply(user) {
  const raw = adjustForms[user.id] || ''
  const result = Number(user.credits) + Number(raw)
  return /^[+-]?\d+$/.test(raw) && Number(raw) !== 0 && result >= 0 && result <= 2147483647
}
async function adjust(user) {
  const amount = Number(adjustForms[user.id])
  if (!canApply(user) || pending.value || !auth.isRoot) return
  if (amount < 0 && !await confirmAction('扣减积分？', `从 ${user.username} 扣减 ${-amount} 积分，操作会记入流水。`, '确认扣减', '返回')) return
  if (signal.aborted || !auth.isRoot || pending.value) return
  pending.value = true
  try {
    await adjustUserCredits({ userId: user.id, amount, note: 'root 后台调整' }, signal)
    if (signal.aborted) return
    adjustForms[user.id] = ''
    message.success('积分已调整')
    emit('reload')
    if (user.id === auth.user?.id) auth.refresh().catch(() => {})
  } catch (e) {
    if (!signal.aborted) message.error(e.name === 'AbortError' ? '操作结果待确认，请先刷新流水。' : e.message || '调整失败')
  } finally { pending.value = false }
}
async function toggle(user) {
  if (user.role === 'ROOT' || pending.value || !auth.isRoot) return
  if (user.enabled && !await confirmAction('停用账号？', `停用后，${user.username} 将无法登录。`, '确认停用', '返回')) return
  if (signal.aborted || !auth.isRoot || pending.value) return
  pending.value = true
  try {
    await updateAdminUserStatus(user.id, !user.enabled, signal)
    if (signal.aborted) return
    message.success(user.enabled ? '账号已停用' : '账号已启用')
    emit('reload')
  } catch (e) {
    if (!signal.aborted) message.error(e.message || '更新账号状态失败')
  } finally { pending.value = false }
}
</script>

<style scoped>
.filters, .user-actions, .adjust { display: flex; align-items: center; gap: 8px; }
.filters { margin: 18px 0; flex-wrap: wrap; }
.filters input, .filters select { background: var(--desk-bg); border-radius: 10px; border: 1px solid var(--desk-border); padding: 0 12px; color: var(--desk-text); min-height: 42px; font-size: 14px; }
.filters input { min-width: 0; flex: 1 1 145px; }
.filters select { flex: 0 1 auto; max-width: 100%; }
.empty { text-align: center; padding: 34px 0; color: var(--desk-muted); }
table { width: 100%; border-collapse: collapse; font-size: 14px; text-align: left; }
thead th { white-space: nowrap; color: var(--desk-muted); font-weight: 500; }
th, td { padding: 14px 8px; border-bottom: 1px solid var(--desk-border); }
th strong, .entries strong { display: block; overflow-wrap: anywhere; font-weight: 600; }
.account-state { display: block; margin-top: 4px; color: var(--station-teal); font-size: 12px; font-weight: 500; }
.disabled, .debit { color: var(--desk-accent); }
.credit { color: var(--station-teal); }
.balance { white-space: nowrap; font-size: 16px; font-variant-numeric: tabular-nums; }
.balance small { color: var(--desk-muted); }
.adjust input {
  flex: 1; min-width: 0; width: 92px; max-width: 152px; height: 38px; padding: 0 10px;
  background: var(--desk-bg); border: 1px solid var(--desk-border); border-radius: 9px; font-size: 15px; color: var(--desk-text);
}
.user-actions { flex-wrap: wrap; }
.entries { list-style: none; margin: 0; padding: 0; }
.entries li { display: grid; grid-template-columns: minmax(0,1fr) auto minmax(76px,25%); align-items: center; gap: 12px; border-bottom: 1px solid var(--desk-border); padding: 13px 0; }
.entry-kind { background: var(--desk-soft); border-radius: 8px; padding: 4px 8px; font-size: 13px; }
.entries time, .entries small { color: var(--desk-muted); font-size: 12px; }
.change { text-align: right; font-variant-numeric: tabular-nums; }
.change strong { font-size: 18px; }
@media (max-width: 1160px) {
  table, tbody { display: block; }
  thead { position: absolute; clip-path: inset(100%); width: 1px; overflow: hidden; }
  tbody tr { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 14px; border-top: 1px solid var(--desk-border); padding-block: 16px; }
  tbody td, tbody th { padding: 0; border: 0; }
  td.balance { align-self: center; }
  .user-actions { justify-content: flex-end; }
}
@media (max-width: 590px) {
  tbody td:not(.balance) { grid-column: 1 / -1; }
  .adjust input { max-width: none; font-size: 16px; }
  .user-actions { justify-content: start; }
  .filters input, .filters select { flex: 1 1 auto; max-width: 100%; font-size: 16px; }
  .filters input { width: 100%; }
  .entries li { grid-template-columns: minmax(0,1fr) 90px; gap: 6px; }
  .entry-kind { justify-self: start; }
  .change { grid-area: 1 / 2 / 3; }
}
</style>
