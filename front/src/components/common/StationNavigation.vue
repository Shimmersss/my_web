<template>
  <div class="station-nav station-width" @keydown.esc="dismiss" @focusout="handleBlur">
    <router-link to="/" class="identity" aria-label="闪闪小站首页"><StationMark />闪闪小站</router-link>
    <nav class="links" aria-label="主要导航">
      <router-link to="/">首页</router-link>
      <div v-for="group in groups" :key="group.name" class="disclosure">
        <button type="button" :aria-expanded="panel === group.name" :class="{ current: group.active }"
          @click="expand($event, group.name)">{{ group.name }}
          <n-icon size="14"><ChevronDownOutline /></n-icon>
        </button>
        <div v-if="panel === group.name" class="pop-links">
          <router-link v-for="item in group.items" :key="item.key" :to="item.path" @click="panel = ''">
            <ToolSymbol :name="item.key" />{{ item.title }}
            <n-icon v-if="item.needsLogin" size="14" aria-label="需登录"><LockClosedOutline /></n-icon>
          </router-link>
        </div>
      </div>
      <router-link v-for="item in community" :key="item.key" :to="item.path">{{ item.key === 'News' ? 'GitHub' : item.title }}</router-link>
    </nav>

    <div class="utilities">
      <router-link v-if="showTimer" to="/focus" class="timer-link" :aria-label="'专注列车 ' + focus.label">
        <n-icon size="18"><TrainOutline /></n-icon>{{ focus.clock.phase === 'arrived' ? '已到站' : focus.label }}
      </router-link>
      <button v-if="route.name !== 'Home'" class="nav-icon" :class="{ 'compact-hide': showTimer }" aria-label="查找工具" title="查找工具（Ctrl / ⌘ K）" @click="desk.searchOpen = true">
        <n-icon size="21"><SearchOutline /></n-icon>
      </button>
      <button class="nav-icon" :aria-label="theme.isDark ? '切换到浅色模式' : '切换到深色模式'" :aria-pressed="theme.isDark" @click="theme.toggleTheme">
        <n-icon size="21"><SunnyOutline v-if="theme.isDark" /><MoonOutline v-else /></n-icon>
      </button>
      <div v-if="member" class="wide-only"><NotificationPanel :key="auth.user?.id" /></div>
      <button v-if="!auth.isLoggedIn" type="button" class="login wide-only" @click="emit('login')">登录</button>
      <template v-else>
        <button v-if="member" class="check wide-only" type="button" :disabled="busy || !(daily?.enabled || daily?.claimed)" @click="emit('checkin')">
          <n-icon size="17"><CalendarClearOutline /></n-icon>{{ daily?.claimed ? '今日牌' : '签到' }}
        </button>
        <div class="disclosure wide-only">
          <button class="profile" type="button" :aria-expanded="panel === 'account'" :aria-label="'账号菜单 ' + username" @click="expand($event, 'account')">
            <span class="avatar">{{ Array.from(username)[0] }}</span><span v-if="member">{{ auth.credits }} 积分</span><n-icon size="14"><ChevronDownOutline /></n-icon>
          </button>
          <div v-if="panel === 'account'" class="pop-links profile-panel">
            <strong>{{ username }}</strong>
            <router-link v-for="item in personal" :key="item.key" :to="item.path" @click="panel = ''"><ToolSymbol :name="item.key" />{{ item.title }}</router-link>
            <button v-if="member" @click="act('password')">修改密码</button>
            <button @click="act('logout')">退出登录</button>
          </div>
        </div>
      </template>
      <button type="button" class="nav-icon menu" aria-label="打开导航菜单" :aria-expanded="drawer" @click="drawer = true">
        <n-icon size="24"><MenuOutline /></n-icon>
      </button>
    </div>
    <n-drawer v-model:show="drawer" placement="right" width="min(94vw, 354px)">
      <n-drawer-content title="闪闪小站" closable>
        <div class="account-line">
          <template v-if="auth.isLoggedIn">
            <div><strong>{{ username }}</strong><span v-if="member">{{ auth.credits }} 积分</span></div>
            <NotificationPanel v-if="member" :key="auth.user?.id" compact @visit="drawer = false" />
            <button v-if="member" class="check" :disabled="busy || !(daily?.enabled || daily?.claimed)" @click="act('checkin')">{{ daily?.claimed ? '今日牌' : '签到' }}</button>
          </template>
          <button v-else class="login" type="button" @click="act('login')">登录 / 注册</button>
        </div>
        <nav class="small-nav" aria-label="移动导航">
          <router-link to="/" @click="drawer = false"><n-icon size="18"><HomeOutline /></n-icon> 首页</router-link>
          <button @click="openSearch"><n-icon size="18"><SearchOutline /></n-icon>查找工具</button>
          <template v-for="block in mobileGroups" :key="block.name">
            <p>{{ block.name }}</p>
            <router-link v-for="item in block.items" :key="item.key" :to="item.path" @click="drawer = false">
              <ToolSymbol :name="item.key" :size="18" />{{ item.title }}
              <span v-if="item.key === 'DownloadApp'" class="android-label">Android</span>
            </router-link>
          </template>
          <button v-if="member" @click="act('password')">修改密码</button>
          <button v-if="auth.isLoggedIn" @click="act('logout')">退出登录</button>
        </nav>
      </n-drawer-content>
    </n-drawer>
  </div>
</template>

<script setup>
import { computed, onMounted, onBeforeUnmount, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { NDrawer, NDrawerContent, NIcon } from 'naive-ui'
import { ChevronDownOutline, LockClosedOutline, SearchOutline, SunnyOutline, MoonOutline, CalendarClearOutline, MenuOutline, TrainOutline, HomeOutline } from '@vicons/ionicons5'
import { useAuthStore } from '@/stores/auth'
import { useWorkbench } from '@/stores/workbench'
import { useFocus } from '@/stores/focus'
import { useThemeStore } from '@/stores/theme'
import NotificationPanel from './NotificationPanel.vue'
import StationMark from './StationMark.vue'
import ToolSymbol from './ToolSymbol.vue'

defineProps({ busy: Boolean })
const emit = defineEmits(['login', 'logout', 'password', 'checkin'])
const route = useRoute()
const auth = useAuthStore()
const desk = useWorkbench()
const focus = useFocus()
const theme = useThemeStore()
const member = computed(() => auth.isLoggedIn && !auth.isMatchmakingTrial)
const username = computed(() => auth.isMatchmakingTrial ? '占卜内测' : auth.user?.username || '用户')
const daily = computed(() => auth.dailyCheckin)
const showTimer = computed(() => desk.byKey.has('Focus') && route.name !== 'Focus' && focus.clock.phase !== 'idle')
const community = computed(() => desk.entries.filter(t => t.group === '社区'))
const personal = computed(() => auth.isLoggedIn ? desk.entries.filter(t => t.group === '个人') : [])
const groups = computed(() => [
  { name: '研究与创作', items: desk.entries.filter(t => ['研究', '创作'].includes(t.group)) },
  { name: '休闲', items: desk.entries.filter(t => t.group === '休闲') },
  { name: '月下', items: desk.entries.filter(t => t.group === '月下') }
].filter(g => g.items.length).map(g => ({ ...g, active: g.items.some(t => route.path.startsWith(t.path)) })))
const mobileGroups = computed(() => [
  { name: '个人', items: personal.value }, ...groups.value, { name: '社区', items: community.value }
].filter(g => g.items.length))

const drawer = ref(false)
const panel = ref('')
let trigger
function expand(event, key) {
  trigger = event.currentTarget
  panel.value = panel.value === key ? '' : key
}
function dismiss() {
  if (!panel.value) return
  panel.value = ''
  trigger?.focus()
}
function handleBlur(event) {
  if (event.relatedTarget && !trigger?.parentElement?.contains(event.relatedTarget)) panel.value = ''
}
function outside(event) {
  if (!trigger?.parentElement?.contains(event.target)) panel.value = ''
}
function act(event) {
  panel.value = ''
  drawer.value = false
  emit(event)
}
function openSearch() {
  drawer.value = false
  desk.searchOpen = true
}
watch(() => [route.path, auth.user?.id, desk.searchOpen], () => { panel.value = ''; drawer.value = false })
onMounted(() => document.addEventListener('pointerdown', outside))
onBeforeUnmount(() => document.removeEventListener('pointerdown', outside))
</script>

<style scoped lang="scss">
.station-nav, .links, .utilities, .identity, .profile, .timer-link, .check, .account-line {
  display: flex; align-items: center;
}
.station-nav { height: 76px; gap: clamp(24px, 4vw, 60px); color: var(--desk-text); }
.station-nav a, .small-nav a { color: inherit; text-decoration: none; }
.station-nav button, .small-nav button, .account-line button {
  background: none; border: none; color: inherit; font: inherit; cursor: pointer;
  display: inline-flex; align-items: center; justify-content: center; gap: 5px;
  min-height: 40px; border-radius: 10px;
}
.station-nav button:disabled { cursor: default; opacity: .54; }
.identity { flex: none; gap: 9px; font-size: 22px; font-weight: 700; letter-spacing: .025em; }
.links { gap: clamp(18px, 2.2vw, 34px); font-weight: 500; font-size: 15px; }
.links > a, .links > .disclosure > button { position: relative; line-height: 42px; white-space: nowrap; }
.profile { white-space: nowrap; }
.links .current, .links .router-link-exact-active, .station-nav button:hover, .links a:hover, .pop-links a:hover, .small-nav .router-link-active {
  color: var(--desk-accent);
}
.links > .router-link-exact-active::after, .links .current::after {
  content: ''; position: absolute; height: 3px; background: currentColor; border-radius: 4px;
  left: 20%; right: 20%; bottom: -3px;
}
.disclosure { position: relative; }
.disclosure button[aria-expanded=true] > .n-icon:last-child { transform: rotate(180deg); }
.pop-links {
  max-height: calc(100dvh - 90px); overflow-y: auto; overscroll-behavior: contain;
  position: absolute; z-index: 110; top: calc(100% + 8px); left: -14px; width: 200px;
  padding: 8px; box-shadow: 0 12px 44px #1733371c; border-radius: 16px;
  border: 1px solid var(--desk-border); background: var(--desk-surface);
  display: grid; font-weight: 500; gap: 2px;
}
.pop-links > :is(a, button, strong), .small-nav :is(a, button) {
  min-height: 44px; display: flex; justify-content: flex-start; align-items: center; gap: 10px;
  padding: 8px 11px; border-radius: 9px; overflow-wrap: anywhere; min-width: 0;
}
.pop-links .n-icon:nth-child(2) { margin-left: auto; color: var(--desk-muted); }
.pop-links :is(button,a):hover, .small-nav a:hover, .small-nav .router-link-active { background: var(--desk-tint); }
.profile-panel { left: auto; right: 0; }
.utilities { gap: 9px; margin-left: auto; font-size: 14px; }
.nav-icon { width: 40px; }
.station-nav .nav-icon:hover { background: var(--desk-soft); }
.station-nav .login, .account-line .login {
  background: var(--desk-accent); color: var(--station-on-accent); padding: 0 24px;
  min-height: 39px; border-radius: 999px; font-weight: 600;
}
.station-nav .login:hover { background: var(--desk-accent-hover); color: var(--station-on-accent); }
.station-nav .check, .account-line .check, .timer-link {
  font-weight: 500; color: var(--desk-accent); padding: 0 12px; min-height: 35px; border-radius: 18px;
  background: var(--desk-tint); white-space: nowrap;
}
.timer-link { gap: 6px; font-variant-numeric: tabular-nums; }
.avatar { display: grid; place-items: center; color: var(--desk-text); background: var(--desk-soft); width: 33px; height: 33px; border-radius: 50%; font-weight: 700; }
.station-nav .menu { display: none; }
.account-line { gap: 12px; margin-bottom: 18px; padding-bottom: 16px; border-bottom: 1px solid var(--desk-border); }
.account-line > div:first-child { flex: 1; min-width: 0; overflow-wrap: anywhere; }
.account-line strong { display: block; }
.account-line span { font-size: 13px; color: var(--desk-muted); }
.small-nav { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 4px; color: var(--desk-text); }
.small-nav a:has(.android-label) { background: var(--station-teal-soft); color: var(--station-teal); }
.android-label { margin-left: auto; font-size: 11px; }
@media (max-width: 368px) { .android-label { display: none; } }
.small-nav p { grid-column: 1/-1; margin: 13px 0 2px; font-size: 12px; color: var(--desk-muted); }
.small-nav :is(a, button) { padding: 7px 5px; gap: 7px; font-size: 14px; }
@media (min-width: 1121px) and (max-width: 1320px) {
  .station-nav { gap: 19px; }
  .links { gap: clamp(13px, 1.35vw, 18px); }
  .utilities { gap: 5px; }
  .station-nav .check, .timer-link { padding-inline: 8px; }
}
@media (max-width: 1120px) {
  .station-nav { height: 66px; gap: 14px; }
  .links, .station-nav .wide-only { display: none; }
  .station-nav .menu { display: inline-flex; }
  .utilities { gap: 3px; }
}
@media (max-width: 560px) {
  .identity { font-size: 18px; gap: 5px; }
  .station-mark { width: 27px; height: 27px; }
  .station-nav { height: 60px; gap: 3px; }
  .station-nav .compact-hide { display: none; }
  .timer-link { font-size: 12px; padding: 0 7px; gap: 3px; }
}
@media (max-width: 360px) {
  .timer-link .n-icon { display: none; }
  .utilities { gap: 0; }
}
</style>
