<template>
  <LoginView v-if="!authed" @login-success="handleLoginSuccess" />
  <div v-else class="app-shell">
    <main class="app-main">
      <KeepAlive>
        <component :is="activeView" />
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
        @click="switchTab(item.id)"
      >
        <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
          <path :d="item.icon" fill="currentColor" />
        </svg>
        <span>{{ item.label }}</span>
      </button>
    </nav>
  </div>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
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
import {
  fetchNavigationTabs,
  getToken,
  readStorage,
  writeStorage,
} from './api.js'
import { filterVisibleTabs, resolveActiveTabId } from './utils/navigation.js'

const TAB_KEY = 'mobile_active_tab_v1'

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
const visibleTabIds = ref(null)
const storedTab = readStorage(TAB_KEY)
const preferredTab = ref(TABS.some((item) => item.id === storedTab) ? storedTab : 'market')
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

function handleLoginSuccess() {
  authed.value = true
  refreshNavigation()
}

function handleUnauthorized() {
  authed.value = false
  visibleTabIds.value = null
}

onMounted(() => {
  window.addEventListener('mobile:unauthorized', handleUnauthorized)
  if (authed.value) refreshNavigation()
})
onBeforeUnmount(() => window.removeEventListener('mobile:unauthorized', handleUnauthorized))
</script>
