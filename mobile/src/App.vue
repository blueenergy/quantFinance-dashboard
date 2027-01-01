<template>
  <div v-if="authed" class="app-shell" :class="{ 'app-shell-expired': sessionExpired }">
    <main class="app-main">
      <KeepAlive :key="sessionEpoch">
        <component :is="activeView" :key="tab" />
      </KeepAlive>
    </main>
    <nav class="tabbar" role="tablist" aria-label="主导航">
      <button
        v-for="item in visibleTabs"
        :key="item.id"
        type="button"
        class="tabbtn"
        role="tab"
        :aria-selected="tab === item.id"
        :class="{ active: tab === item.id }"
        :disabled="sessionExpired"
        @click="switchTab(item.id)"
      >
        <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
          <path :d="item.icon" fill="currentColor" />
        </svg>
        <span>{{ item.label }}</span>
        <span v-if="item.id === 'me' && unreadCount > 0" class="tab-badge">
          {{ unreadCount > 99 ? '99+' : unreadCount }}
        </span>
      </button>
    </nav>
    <AssistantSheet :hidden="tab === 'assistant' || sessionExpired" />
  </div>
  <LoginView
    v-if="!authed || sessionExpired"
    :session-expired="sessionExpired"
    :initial-username="expiredUsername"
    @login-success="handleLoginSuccess"
  />
</template>

<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, provide, ref } from 'vue'
import {
  mdiAccountCircleOutline,
  mdiBankOutline,
  mdiBriefcaseOutline,
  mdiChartLine,
  mdiChatOutline,
  mdiStarOutline,
} from '@mdi/js'
import LoginView from './views/LoginView.vue'
import MarketView from './views/MarketView.vue'
import NationalTeamView from './views/NationalTeamView.vue'
import WatchlistView from './views/WatchlistView.vue'
import PortfolioView from './views/PortfolioView.vue'
import AssistantView from './views/AssistantView.vue'
import MeView from './views/MeView.vue'
import AssistantSheet from './features/assistant/AssistantSheet.vue'
import {
  fetchNavigationTabs,
  getStoredUser,
  getToken,
  maybeRefreshSession,
  readStorage,
  writeStorage,
} from './api.js'
import { filterVisibleTabs, resolveActiveTabId } from './utils/navigation.js'
import { refreshUnreadCount, setUnreadCount, unreadCount } from './utils/notificationsStore.js'
import {
  SECONDARY_VIEW_TABS,
  parseRouteQuery,
  setPendingSecondary,
} from './utils/route.js'

const TAB_KEY = 'mobile_active_tab_v1'
const UNREAD_POLL_MS = 60000

function routeTab(route) {
  if (route?.view && SECONDARY_VIEW_TABS[route.view]) return SECONDARY_VIEW_TABS[route.view]
  return route?.tab || ''
}

// `modules`: entitlement keys from /api/user/navigation-tabs (any one wins).
// Tabs without `modules`: 问答 is gated by DSH status inside the view;
// 我的 holds logout / install actions and must always stay reachable.
const TABS = [
  {
    id: 'market',
    label: '市场',
    icon: mdiChartLine,
    component: MarketView,
    modules: ['market-analysis', 'market-regime'],
  },
  {
    id: 'national-team',
    label: '国家队',
    icon: mdiBankOutline,
    component: NationalTeamView,
    modules: ['national-team'],
  },
  {
    id: 'watchlist',
    label: '自选',
    icon: mdiStarOutline,
    component: WatchlistView,
    modules: ['watchlist'],
  },
  {
    id: 'portfolio',
    label: '持仓',
    icon: mdiBriefcaseOutline,
    component: PortfolioView,
    modules: ['securities'],
  },
  { id: 'assistant', label: '问答', icon: mdiChatOutline, component: AssistantView },
  { id: 'me', label: '我的', icon: mdiAccountCircleOutline, component: MeView },
]

const authed = ref(Boolean(getToken()))
const sessionExpired = ref(false)
const expiredUsername = ref('')
const sessionEpoch = ref(0)
const visibleTabIds = ref(null)
provide('visibleModuleKeys', computed(() => visibleTabIds.value))
const storedTab = readStorage(TAB_KEY)
const initialRoute = parseRouteQuery(window.location.search)
const initialTab = routeTab(initialRoute)
const preferredTab = ref(
  TABS.some((item) => item.id === initialTab)
    ? initialTab
    : TABS.some((item) => item.id === storedTab)
      ? storedTab
      : 'market',
)
let pendingNotifications = initialRoute.view === 'notifications'
if (initialRoute.view === 'notifications') {
  preferredTab.value = 'me'
  writeStorage(TAB_KEY, 'me')
} else if (initialRoute.view) {
  setPendingSecondary(initialRoute)
  if (preferredTab.value === routeTab(initialRoute)) writeStorage(TAB_KEY, preferredTab.value)
}
let unreadTimer = null
const visibleTabs = computed(() => filterVisibleTabs(TABS, visibleTabIds.value))
const tab = computed(() => resolveActiveTabId(visibleTabs.value, preferredTab.value))
const activeView = computed(
  () => TABS.find((item) => item.id === tab.value)?.component || MarketView,
)

async function refreshNavigation() {
  if (!getToken()) {
    visibleTabIds.value = null
    return
  }
  try {
    visibleTabIds.value = await fetchNavigationTabs()
  } catch {
    // Fail open: show all curated tabs; backend still enforces module access.
    visibleTabIds.value = null
  }
}

function switchTab(id) {
  if (!visibleTabs.value.some((item) => item.id === id)) return
  preferredTab.value = id
  writeStorage(TAB_KEY, id)
}

function flushPendingNotifications() {
  if (!authed.value || sessionExpired.value || !pendingNotifications) return
  pendingNotifications = false
  window.dispatchEvent(new Event('mobile:open-notifications'))
}

function applyDeepLink(rawUrl) {
  try {
    const url = new URL(rawUrl, window.location.origin)
    const route = parseRouteQuery(url.search)
    if (route.view === 'notifications') {
      preferredTab.value = 'me'
      writeStorage(TAB_KEY, 'me')
      pendingNotifications = true
      nextTick(() => setTimeout(flushPendingNotifications, 0))
      return
    }
    if (route.view) {
      const targetTab = routeTab(route)
      if (TABS.some((item) => item.id === targetTab)) {
        preferredTab.value = targetTab
        writeStorage(TAB_KEY, targetTab)
      }
      setPendingSecondary(route)
      return
    }
    if (route.tab && TABS.some((item) => item.id === route.tab)) {
      preferredTab.value = route.tab
      writeStorage(TAB_KEY, route.tab)
    }
  } catch {
    // Ignore malformed deep links.
  }
}

function cleanUrlQuery() {
  try {
    if (!window.location.search) return
    window.history.replaceState(null, '', `${window.location.pathname}${window.location.hash}`)
  } catch {
    // ignore
  }
}

function handleNavigateTab(event) {
  const id = event?.detail?.tab
  if (id) switchTab(id)
}

function handleSwMessage(event) {
  if (event?.data?.type === 'push-open' && event.data.url) applyDeepLink(event.data.url)
  if (event?.data?.type === 'sw-updated') {
    // A new service worker has activated and old caches were purged. Reload
    // once so a standalone PWA does not stay on an old JS bundle for hours.
    window.location.reload()
  }
}

function pollUnread() {
  if (!authed.value || sessionExpired.value) return
  refreshUnreadCount()
}

function handleVisibilityChange() {
  if (document.visibilityState === 'visible' && authed.value && !sessionExpired.value) {
    maybeRefreshSession()
    refreshUnreadCount()
  }
}

function handleLoginSuccess() {
  const wasExpired = sessionExpired.value
  authed.value = true
  sessionExpired.value = false
  expiredUsername.value = ''
  if (wasExpired) {
    // The current tab/route was kept under the login overlay; restore a
    // secondary page from the URL after the view remounts.
    const route = parseRouteQuery(window.location.search)
    if (route.view === 'notifications') {
      preferredTab.value = 'me'
      pendingNotifications = true
    } else if (route.view) {
      setPendingSecondary(route)
      const targetTab = routeTab(route)
      if (TABS.some((item) => item.id === targetTab)) preferredTab.value = targetTab
    }
    sessionEpoch.value += 1
  }
  refreshNavigation()
  refreshUnreadCount()
  nextTick(() => setTimeout(flushPendingNotifications, 0))
}

// Session expired (401 after silent refresh failed): keep the shell mounted so
// the current tab/page is preserved underneath the login overlay.
function handleUnauthorized() {
  if (!authed.value) return
  const user = getStoredUser()
  expiredUsername.value = user?.username || ''
  sessionExpired.value = true
  visibleTabIds.value = null
  setUnreadCount(0)
}

function handleLoggedOut() {
  authed.value = false
  sessionExpired.value = false
  expiredUsername.value = ''
  visibleTabIds.value = null
  pendingNotifications = false
  setPendingSecondary(null)
  setUnreadCount(0)
}

onMounted(() => {
  window.addEventListener('mobile:unauthorized', handleUnauthorized)
  window.addEventListener('mobile:logged-out', handleLoggedOut)
  window.addEventListener('mobile:navigate-tab', handleNavigateTab)
  window.addEventListener('mobile:notifications-changed', pollUnread)
  document.addEventListener('visibilitychange', handleVisibilityChange)
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.addEventListener('message', handleSwMessage)
  }
  if (initialRoute.tab || initialRoute.view || initialRoute.symbol || initialRoute.id) {
    cleanUrlQuery()
  }
  if (authed.value) {
    maybeRefreshSession()
    refreshNavigation()
    refreshUnreadCount()
    nextTick(() => setTimeout(flushPendingNotifications, 0))
  }
  unreadTimer = setInterval(pollUnread, UNREAD_POLL_MS)
})
onBeforeUnmount(() => {
  window.removeEventListener('mobile:unauthorized', handleUnauthorized)
  window.removeEventListener('mobile:logged-out', handleLoggedOut)
  window.removeEventListener('mobile:navigate-tab', handleNavigateTab)
  window.removeEventListener('mobile:notifications-changed', pollUnread)
  document.removeEventListener('visibilitychange', handleVisibilityChange)
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.removeEventListener('message', handleSwMessage)
  }
  if (unreadTimer) clearInterval(unreadTimer)
})
</script>
