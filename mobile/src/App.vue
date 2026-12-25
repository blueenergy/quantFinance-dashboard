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
        v-for="item in TABS"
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
import { getToken, readStorage, writeStorage } from './api.js'

const TAB_KEY = 'mobile_active_tab_v1'

const TABS = [
  { id: 'market', label: '市场', icon: mdiChartLine, component: MarketView },
  { id: 'national-team', label: '国家队', icon: mdiBankOutline, component: NationalTeamView },
  { id: 'watchlist', label: '自选', icon: mdiStarOutline, component: WatchlistView },
  { id: 'portfolio', label: '持仓', icon: mdiBriefcaseOutline, component: PortfolioView },
  { id: 'assistant', label: '问答', icon: mdiChatOutline, component: AssistantView },
  { id: 'me', label: '我的', icon: mdiAccountCircleOutline, component: MeView },
]

const authed = ref(Boolean(getToken()))
const storedTab = readStorage(TAB_KEY)
const tab = ref(TABS.some((item) => item.id === storedTab) ? storedTab : 'market')
const activeView = computed(
  () => TABS.find((item) => item.id === tab.value)?.component || MarketView,
)

function switchTab(id) {
  tab.value = id
  writeStorage(TAB_KEY, id)
}

function handleLoginSuccess() {
  authed.value = true
}

function handleUnauthorized() {
  authed.value = false
}

onMounted(() => window.addEventListener('mobile:unauthorized', handleUnauthorized))
onBeforeUnmount(() => window.removeEventListener('mobile:unauthorized', handleUnauthorized))
</script>
