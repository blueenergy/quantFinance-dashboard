<template>
  <v-app id="app">
    <!-- 注册后邮件内「开通」链接：/activate?token=... -->
    <AccountActivate
      v-if="isAccountActivateMode"
      :token="accountActivateToken"
    />
    <!-- 重置密码页面 -->
    <ResetPassword
      v-else-if="isResetPasswordMode"
      :token="resetToken"
      @done="handleResetDone"
    />
    
    <!-- 未登录时显示访客首页（产品叙事 + 内嵌登录入口） -->
    <LandingPage
      v-else-if="!isAuthenticated"
      @login-success="handleLoginSuccess"
    />
    
    <!-- 已登录时显示主应用 -->
    <div v-else class="container" data-testid="app-shell">
      <header class="header" data-testid="app-header">
        <div class="header-left">
          <button
            v-if="isAuthenticated"
            type="button"
            class="menu-toggle"
            data-testid="nav-menu-toggle"
            aria-label="打开主导航"
            aria-controls="main-nav"
            :aria-expanded="sidebarOpen"
            @click="toggleSidebar"
          >☰</button>
          <div v-if="isAuthenticated" class="header-brand" data-testid="app-title">
            <span class="header-brand__mark" aria-hidden="true">🔥</span>
            <span class="header-brand__text">
              <strong>悟空量化</strong>
              <em>AI 量化投研平台</em>
            </span>
          </div>
        </div>
        <div class="header-right">
          <NotificationCenter />
          <UserAvatar :user="user" @logout="handleLogout" />
        </div>
      </header>

      <div v-if="sidebarOpen" class="nav-backdrop" @click="closeSidebar" />
      <NavSidebar
        v-if="tabsShellReady"
        :tabs="adminTabs"
        :active-tab="activeTab"
        :chart-symbol="chartSymbol"
        :drawer-open="sidebarOpen"
        @select="handleSidebarSelect"
      />
      <aside v-else class="nav-placeholder" data-testid="nav-sidebar-loading">
        主导航加载中…
      </aside>

      <div class="main-content">
        <!-- 普通用户显示：AI公告栏和搜索功能 -->
        <template v-if="!user?.is_admin">
          <section v-if="!activeTab" class="home-welcome">
            <header class="home-hero">
              <div class="home-hero__copy">
                <span class="home-hero__eyebrow">{{ homeGreeting }}，{{ homeUserName }}</span>
                <h2 class="home-hero__title">今天，先看清楚再下判断</h2>
                <p class="home-hero__lead">
                  主控室每天整理三份摘要：外面发生了什么、数据可不可信、盘面怎么走。
                  从这里进入任何一个模块，用的都是同一套数据与口径。
                </p>
              </div>
              <div class="home-hero__side">
                <span class="home-hero__date">{{ homeTodayLabel }}</span>
                <span class="home-hero__badge">{{ adminTabs.length }} 个模块可用</span>
              </div>
            </header>

            <div class="home-entry-grid">
              <button
                v-for="card in visibleHomeEntryCards"
                :key="card.id"
                type="button"
                class="home-entry-card"
                :class="{
                  active: activeTab === card.targetTabId,
                  'is-loading': card.loading,
                  'is-error': card.loadFailed,
                }"
                @click="switchTab(card.targetTabId)"
              >
                <div class="home-entry-card__top">
                  <span class="home-entry-card__icon">{{ card.loading ? '⏳' : card.icon }}</span>
                  <span class="home-entry-card__badge">{{ card.loading ? '摘要加载中' : card.status }}</span>
                </div>
                <div class="home-entry-card__body">
                  <h3>{{ card.title }}</h3>
                  <p>{{ card.summaryLine }}</p>
                </div>
                <div class="home-entry-card__meta">
                  <span>{{ card.updatedAt }}</span>
                  <span>{{ card.signals.join(' · ') }}</span>
                </div>
                <span class="home-entry-card__action">
                  {{ card.loadFailed ? '摘要读取失败，仍可进入' : activeTab === card.targetTabId ? '当前模块' : '点击进入' }}
                </span>
              </button>
            </div>

            <section v-if="quickEntryGroups.length" class="home-quick">
              <div class="home-quick__head">
                <h3>按分组进入</h3>
                <span>点任意模块直达</span>
              </div>
              <div class="home-quick__grid">
                <div v-for="group in quickEntryGroups" :key="group.id" class="home-quick__group">
                  <h4>{{ group.label }}</h4>
                  <div class="home-quick__links">
                    <button
                      v-for="tab in group.tabs"
                      :key="tab.id"
                      type="button"
                      class="home-quick__link"
                      @click="switchTab(tab.id)"
                    >{{ tab.name }}</button>
                  </div>
                </div>
              </div>
            </section>

            <!-- 运行状态：与访客首页「平台此刻在做什么」同一份取数 -->
            <section class="home-status">
              <div class="home-status__head">
                <h3>运行状态</h3>
                <span>数据管道实时</span>
              </div>
              <dl class="home-status__grid">
                <div class="home-status__item">
                  <dt>今天</dt>
                  <dd>{{ homeLive.todayText || '—' }}</dd>
                </div>
                <div class="home-status__item">
                  <dt>评分基准日</dt>
                  <dd>{{ homeLive.baselineText || '—' }}<small>T-1 口径</small></dd>
                </div>
                <div class="home-status__item">
                  <dt>数据管道</dt>
                  <dd>
                    {{ homeLive.pipelineText || '—' }}
                    <small v-if="homeLive.pipelinePct !== null">健康度 {{ homeLive.pipelinePct }}%</small>
                  </dd>
                  <div v-if="homeLive.pipelinePct !== null" class="home-status__bar">
                    <i :style="{ width: `${homeLive.pipelinePct}%` }"></i>
                  </div>
                </div>
                <div class="home-status__item">
                  <dt>外部要闻</dt>
                  <dd>{{ homeLive.newsMeta || '—' }}</dd>
                </div>
              </dl>
            </section>

            <!-- 与访客首页「我们的主张」呼应：把口径承诺带进工作台 -->
            <footer class="home-notes">
              <div class="home-notes__copy">
                <h3>你在这里看到的，和回测、实盘是同一份真相</h3>
                <p>口径在数据层统一，不在结论层凑合——这是我们最费劲、也最不肯让步的一条。</p>
              </div>
              <ul class="home-notes__points">
                <li>评分基准日固定 T-1</li>
                <li>复权口径全站一致</li>
                <li>回测与实盘同源数据</li>
              </ul>
            </footer>
          </section>
          
          <div class="search-section" v-if="false">
            <!-- Legacy search section removed -->
          </div>
        </template>

        <!-- 管理员显示：极简管理仪表板说明 -->
        <div v-if="isAuthenticated && user?.is_admin && activeTab === 'admin'" class="admin-welcome">
          <div class="welcome-card">
            <h2>系统管理控制台</h2>
            <p>悟空量化金融智能助手管理后台</p>
            <div class="admin-features">
              <span class="feature-tag">数据采集监控</span>
              <span class="feature-tag">数据脉搏</span>
              <span class="feature-tag">模块与权限</span>
              <span class="feature-tag">登录与管理员日志</span>
            </div>
          </div>
        </div>

        <template v-if="tabsShellReady">
        <p v-if="!(user?.is_admin || adminTabs.length)" class="nav-policy-loading">无法加载主导航列表，请刷新页面重试。</p>
        <div v-else-if="activeTab" class="tab-content">
          <!-- 每个 Tab 首次被点击时才 mount，之后仅用 v-show 切换，避免反复加载 -->
            <template v-for="tabView in renderableTabViews" :key="tabView.id">
              <template v-if="shouldMountTabView(tabView.id) && (!tabView.adminOnly || user?.is_admin)">
                <div
                  v-show="activeTab === tabView.id"
                  :class="['tab-page', tabView.wrapperClass || undefined, { 'tab-page--dark': tabView.darkSurface }]"
                >
                  <Suspense>
                    <template #default>
                      <component
                        :is="tabView.component"
                        v-bind="getTabProps(tabView.id)"
                        v-on="getTabListeners(tabView.id)"
                      />
                    </template>
                    <template #fallback>
                      <div :class="['skeleton', tabView.fallbackClass]">{{ tabView.fallbackText }}</div>
                    </template>
                  </Suspense>
                </div>
              </template>
            </template>
        </div>
        </template>
        <p v-else class="nav-policy-loading">主导航策略加载中…</p>
      </div>
    </div>

    <!-- ICP 备案号：全站底部悬挂，链至工信部 -->
    <SiteIcpFooter />

    <!-- 停止实盘策略的持仓确认（配置页/运行页共用） -->
    <StrategyPositionGuardDialog />

    <!-- 站内 AI 助手浮窗（已登录可见） -->
    <AssistantDrawer v-if="isAuthenticated" :context="assistantContext" />
  </v-app>
</template>

<script setup>
import LandingPage from './views/LandingPage.vue'
import UserAvatar from './components/UserAvatar.vue'
import NotificationCenter from './components/NotificationCenter.vue'
import AccountActivate from './components/AccountActivate.vue'
import ResetPassword from './components/ResetPassword.vue'
import SiteIcpFooter from './components/common/SiteIcpFooter.vue'
import StrategyPositionGuardDialog from './components/StrategyPositionGuardDialog.vue'
import NavSidebar from './components/NavSidebar.vue'
import AssistantDrawer from './components/AssistantDrawer.vue'
import { computed, ref, watch, onMounted, onUnmounted, nextTick, provide } from 'vue'
import { buildNavGroups } from './utils/navCatalog.js'
import {
  resolveAssistantContext,
  setAssistantActiveTab,
  setAssistantTabSymbol,
} from './utils/assistantContext.js'
import { useLiveSignals } from './composables/useLiveSignals.js'
import { getRenderableTabViews, getTabProps as buildTabProps, getTabListeners as buildTabListeners } from './utils/tabViews.js'
import { parseDeepLinkFromUrl } from './utils/appDeepLinks.js'
import { nextRankingTabMountedState } from './utils/rankingTabMountGate.js'
import { useAppStartupFlow } from './composables/useAppStartupFlow.js'
import { useHomeSummaries } from './composables/useHomeSummaries.js'
import { useChartWorkspace } from './composables/useChartWorkspace.js'
import { useNavigationShell } from './composables/useNavigationShell.js'
import { useAuth, authService } from './services/auth.js'

const { user, isAuthenticated, validateToken, logout } = useAuth()

const {
  activeTab,
  mountedTabs,
  serverVisibleTabIds,
  navPolicyResolved,
  tabsShellReady,
  adminTabs,
  loadNavigationTabs,
  activateTab,
  switchTab,
  applyResolvedNavigationTabs,
  resetNavigationShell,
  readSavedActiveTab,
} = useNavigationShell({
  user,
  isAuthenticated,
})

provide('shellActiveTab', activeTab)
// Cross-tab links must go through activateTab: it also registers the tab in
// mountedTabs, which is what decides whether the view is rendered at all.
provide('shellSwitchTab', activateTab)

const {
  watchlist,
  chartRecords,
  moneyFlowRecords,
  stockName,
  chartSymbol,
  signalDates,
  currentStrategy,
  currentPreset,
  tradeMarkers,
  chartLoading,
  hasPrev,
  hasNext,
  loadAppChartWatchlist,
  handleLoadMore,
  goBackToStrategyPool,
  prevStock,
  nextStock,
  selectStockForChart,
  priceAdjust,
  setPriceAdjust,
} = useChartWorkspace({
  activeTab,
  isAuthenticated,
  switchTab,
})

const assistantContext = computed(() => resolveAssistantContext())
watch(
  activeTab,
  (tab) => {
    setAssistantActiveTab(tab || '')
  },
  { immediate: true },
)
watch(
  [activeTab, chartSymbol, stockName],
  ([tab, symbol, name]) => {
    if (tab === 'chart' && symbol) {
      setAssistantTabSymbol('chart', symbol, name || '')
    }
  },
  { immediate: true },
)

const {
  visibleHomeEntryCards,
  refreshVisibleHomeSummaries,
  resetHomeCardSummaries,
} = useHomeSummaries({
  isAuthenticated,
  user,
  tabsShellReady,
  adminTabs,
})

/* 登录后首页：问候语 / 日期 / 分组快捷入口（均来自已有的 user 与 adminTabs，不新增请求） */
const homeUserName = computed(() => user.value?.full_name || user.value?.username || '')

const homeGreeting = computed(() => {
  const hour = new Date().getHours()
  if (hour < 6) return '夜深了'
  if (hour < 9) return '早上好'
  if (hour < 12) return '上午好'
  if (hour < 14) return '中午好'
  if (hour < 18) return '下午好'
  return '晚上好'
})

const homeTodayLabel = computed(() => {
  const d = new Date()
  const weekday = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'][d.getDay()]
  const ymd = [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, '0'),
    String(d.getDate()).padStart(2, '0'),
  ].join('-')
  return `${ymd} ${weekday}`
})

const quickEntryGroups = computed(() => buildNavGroups(adminTabs.value))

/* 运行信号与访客首页共用一份取数（useLiveSignals），避免两处口径漂移 */
const { live: homeLive, load: loadHomeLiveSignals } = useLiveSignals()
watch(
  () => [isAuthenticated.value, activeTab.value],
  ([authed, tab]) => {
    if (authed && !tab) void loadHomeLiveSignals()
  },
  { immediate: true },
)

const pendingEtfNavigation = ref(null)
const pendingStockWorkbenchNavigation = ref(null)
const pendingPortfolioOverviewNavigation = ref(null)
const pendingPortfolioResearchNavigation = ref(null)
const sidebarOpen = ref(false)

/**
 * @param {{ tab: string, params?: Record<string, string> }} payload
 * @returns {boolean}
 */
function applyDeepLink({ tab, params = {} }) {
  if (!tab) return false

  const visibleIds = adminTabs.value.map((t) => t.id)
  if (!visibleIds.includes(tab) && tab !== 'chart') return false

  if (tab === 'chart') {
    const symbol = params.symbol
    if (!symbol) return false
    void selectStockForChart(symbol)
    return true
  }

  if (tab === 'stock-workbench') {
    const symbol = params.symbol
    if (symbol) {
      pendingStockWorkbenchNavigation.value = {
        ...params,
        symbol,
        requestId: Date.now(),
      }
    } else {
      // The workbench renders an empty state with a stock search box, so a
      // symbol-less deep link (e.g. its nav link opened in a new tab) should
      // still activate the page instead of falling back to the last tab.
      pendingStockWorkbenchNavigation.value = null
    }
  }

  if (tab === 'portfolio-overview') {
    pendingPortfolioOverviewNavigation.value = {
      ...params,
      requestId: Date.now(),
    }
  }

  if (tab === 'portfolio-research' && params.job_id) {
    pendingPortfolioResearchNavigation.value = {
      ...params,
      requestId: Date.now(),
    }
  }

  if (activeTab.value !== tab) {
    activateTab(tab)
  } else {
    mountedTabs.value.add(tab)
  }
  return true
}

function toggleSidebar() {
  sidebarOpen.value = !sidebarOpen.value
}

function closeSidebar() {
  sidebarOpen.value = false
}

function handleSidebarSelect(tabId) {
  // Preserve existing toggle behavior on plain left click.
  switchTab(tabId, { toggle: true })
  sidebarOpen.value = false
}

const {
  isAccountActivateMode,
  accountActivateToken,
  isResetPasswordMode,
  resetToken,
  handleLoginSuccess,
  handleLogout,
  handleResetDone,
} = useAppStartupFlow({
  user,
  adminTabs,
  activeTab,
  watchlist,
  setAuth: (authData) => authService.setAuth(authData),
  validateToken,
  logout,
  loadNavigationTabs,
  activateTab,
  applyResolvedNavigationTabs,
  resetNavigationShell,
  readSavedActiveTab,
  refreshVisibleHomeSummaries,
  loadAppChartWatchlist,
  resetHomeCardSummaries,
  applyDeepLink,
  parseDeepLinkFromUrl,
})

const renderableTabViews = computed(() => {
  return getRenderableTabViews(adminTabs.value)
})

function shouldMountTabView(tabId) {
  const alreadyMounted = mountedTabs.value.has(tabId)
  if (tabId !== 'ranking') return alreadyMounted
  return nextRankingTabMountedState(alreadyMounted, activeTab.value)
}

const DEFAULT_DOCUMENT_TITLE = '悟空量化金融智能助手'

function cleanTabName(name) {
  return String(name || '').replace(/^[^\p{L}\p{N}]+/u, '').trim()
}

function pageTitleForTab(tabId) {
  if (!tabId) return DEFAULT_DOCUMENT_TITLE
  const tab = adminTabs.value.find((item) => item.id === tabId)
  const tabName = cleanTabName(tab?.name) || tabId
  if (tabId === 'stock-workbench') {
    const symbol = pendingStockWorkbenchNavigation.value?.symbol
    return symbol ? `${tabName} ${symbol}` : tabName
  }
  return tabName
}

watch(
  [activeTab, adminTabs, pendingStockWorkbenchNavigation],
  () => {
    document.title = pageTitleForTab(activeTab.value)
  },
  { immediate: true, deep: true }
)

function getTabProps(tabId) {
  return buildTabProps(tabId, {
    chartSymbol: chartSymbol.value,
    stockName: stockName.value,
    chartRecords: chartRecords.value,
    moneyFlowRecords: moneyFlowRecords.value,
    signalDates: signalDates.value,
    tradeMarkers: tradeMarkers.value,
    chartLoading: chartLoading.value,
    prevStock,
    nextStock,
    hasPrev: hasPrev.value,
    hasNext: hasNext.value,
    currentStrategy: currentStrategy.value,
    currentPreset: currentPreset.value,
    priceAdjust: priceAdjust.value,
    user: user.value,
    pendingEtfNavigation: pendingEtfNavigation.value,
    pendingStockWorkbenchNavigation: pendingStockWorkbenchNavigation.value,
    pendingPortfolioOverviewNavigation: pendingPortfolioOverviewNavigation.value,
    pendingPortfolioResearchNavigation: pendingPortfolioResearchNavigation.value,
  })
}

function getTabListeners(tabId) {
  return buildTabListeners(tabId, {
    selectStockForChart,
    openEtfAnalysis,
    goBackToStrategyPool,
    handleLoadMore,
    setPriceAdjust,
  })
}

async function openEtfAnalysis (payload) {
  pendingEtfNavigation.value = {
    ...(payload || {}),
    requestId: Date.now(),
  }
  if (activeTab.value !== 'etf') {
    switchTab('etf')
  }
}

// 角色降级保护：一旦当前用户不是管理员，不允许停留在 admin 标签页
watch(
  () => user.value?.is_admin,
  (isAdmin) => {
    if (isAdmin || activeTab.value !== 'admin') {
      return
    }

    mountedTabs.value.delete('admin')
    activeTab.value = ''
    console.log('检测到非管理员用户处于管理后台，已退出管理页面并等待用户重新选择标签页')
  }
)

// 申万行业研究 → 个股深度分析 跨 Tab 跳转
async function onShenwanOpenDeepAnalysis (e) {
  switchTab('history')
  // history tab may not be mounted yet; wait for nextTick + a frame so
  // AIAnalysisHistory.vue has time to mount and register its listener
  await nextTick()
  await new Promise(r => requestAnimationFrame(r))
  window.dispatchEvent(new CustomEvent('deep-analysis:set-symbol', { detail: e.detail }))
}

async function onShenwanSelectIndustry (e) {
  switchTab('shenwan-index')
  // wait for ShenwanIndustryIndex to mount before forwarding (same pattern as deep-analysis)
  await nextTick()
  await new Promise(r => requestAnimationFrame(r))
  window.dispatchEvent(new CustomEvent('shenwan:navigate-to-industry', { detail: e.detail }))
}

async function onOpenStockWorkbench (e) {
  const detail = e?.detail || {}
  const symbol = typeof detail === 'string' ? detail : detail.symbol
  if (!symbol) return
  applyDeepLink({
    tab: 'stock-workbench',
    params: {
      ...(typeof detail === 'object' ? detail : {}),
      symbol,
    },
  })
}

function onAppNavigate (e) {
  const detail = e?.detail || {}
  applyDeepLink(detail)
}

function onDocumentVisibilityChange() {
  if (document.hidden) return
  // Background tabs can initialize charts with a 0-size container. Charts
  // that only listen for window resize need a nudge when the tab returns.
  window.dispatchEvent(new Event('resize'))
}

function onNavKeydown(event) {
  if (event.key === 'Escape') closeSidebar()
}

function onNavResize() {
  if (window.innerWidth > 1200) closeSidebar()
}

let layoutResizeObserver = null
let layoutResizeFrame = 0

function scheduleLayoutResize() {
  if (layoutResizeFrame) return
  layoutResizeFrame = requestAnimationFrame(() => {
    layoutResizeFrame = 0
    // Charts that only listen to window.resize (and not ResizeObserver)
    // would otherwise keep the canvas width captured at mount time.
    window.dispatchEvent(new Event('resize'))
  })
}

onMounted(() => {
  window.addEventListener('shenwan:open-deep-analysis', onShenwanOpenDeepAnalysis)
  window.addEventListener('shenwan:select-industry', onShenwanSelectIndustry)
  window.addEventListener('stock-workbench:open', onOpenStockWorkbench)
  window.addEventListener('app:navigate', onAppNavigate)
  window.addEventListener('resize', onNavResize)
  document.addEventListener('visibilitychange', onDocumentVisibilityChange)
  document.addEventListener('keydown', onNavKeydown)

  const layoutTarget = document.querySelector('.main-content')
  if (layoutTarget && typeof ResizeObserver !== 'undefined') {
    layoutResizeObserver = new ResizeObserver(scheduleLayoutResize)
    layoutResizeObserver.observe(layoutTarget)
  }
})
onUnmounted(() => {
  window.removeEventListener('shenwan:open-deep-analysis', onShenwanOpenDeepAnalysis)
  window.removeEventListener('shenwan:select-industry', onShenwanSelectIndustry)
  window.removeEventListener('stock-workbench:open', onOpenStockWorkbench)
  window.removeEventListener('app:navigate', onAppNavigate)
  window.removeEventListener('resize', onNavResize)
  document.removeEventListener('visibilitychange', onDocumentVisibilityChange)
  document.removeEventListener('keydown', onNavKeydown)
  if (layoutResizeObserver) {
    layoutResizeObserver.disconnect()
    layoutResizeObserver = null
  }
  if (layoutResizeFrame) {
    cancelAnimationFrame(layoutResizeFrame)
    layoutResizeFrame = 0
  }
})
</script>

<style scoped>
#app {
  --app-header-height: 56px;
  min-height: 100vh;
  /* 为固定 ICP 页脚留出空间，避免遮挡内容 */
  padding-bottom: 36px;
  background: linear-gradient(135deg, #0f0f23 0%, #1a1a3e 50%, #2d1b69 100%);
}

.container {
  width: 100%;
  max-width: 1620px;
  margin: 0 auto;
  box-sizing: border-box;
  display: grid;
  grid-template-columns: 220px minmax(0, 1fr);
  grid-template-rows: auto 1fr;
  grid-template-areas:
    "header header"
    "sidebar main";
  /* 画布归口：容器不再叠第二层渐变，让 #app 的同一条品牌渐变透出来，
     避免登录页 Hero 与外壳的紫出现两个色阶。 */
  background: transparent;
  min-height: 100vh;
  border: 1px solid var(--shell-line);
}

/* 顶栏：与访客首页 .landing-nav--solid 同一套「深色毛玻璃 + 细线」，
   不再用全饱和紫渐变条。高度收进 --app-header-height。 */
.header {
  grid-area: header;
  display: flex;
  justify-content: space-between;
  align-items: center;
  min-height: var(--app-header-height, 56px);
  padding: 8px 24px;
  background: var(--shell-bar-bg);
  backdrop-filter: blur(var(--shell-bar-blur));
  -webkit-backdrop-filter: blur(var(--shell-bar-blur));
  color: var(--shell-on-dark);
  border-bottom: 1px solid var(--shell-line);
  position: sticky;
  top: 0;
  z-index: 30;
}

.nav-placeholder {
  grid-area: sidebar;
  box-sizing: border-box;
  min-height: calc(100vh - var(--app-header-height, 68px) - 36px);
  padding: 18px 14px;
  border-right: 1px solid rgba(138, 43, 226, 0.22);
  background: rgba(15, 23, 42, 0.38);
  color: #b19cd9;
  font-size: 13px;
  line-height: 1.5;
}

.nav-backdrop {
  display: none;
}

.header-left {
  display: flex;
  align-items: center;
  gap: 12px;
  min-width: 0;
}

/* 品牌块：与访客首页 .landing-brand 同构（图标 + 两行字） */
.header-brand {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
}

.header-brand__mark {
  font-size: 20px;
  line-height: 1;
  filter: drop-shadow(0 0 10px rgba(147, 112, 219, 0.6));
}

.header-brand__text {
  display: flex;
  flex-direction: column;
  line-height: 1.15;
  min-width: 0;
}

.header-brand__text strong {
  color: #ffffff;
  font-size: 16px;
  font-weight: 700;
  letter-spacing: 0.5px;
  white-space: nowrap;
}

.header-brand__text em {
  font-style: normal;
  color: var(--shell-on-dark-muted);
  font-size: 11px;
  white-space: nowrap;
}

.menu-toggle {
  display: none;
  flex: 0 0 auto;
  align-items: center;
  justify-content: center;
  width: 36px;
  height: 36px;
  border: 1px solid rgba(255, 255, 255, 0.45);
  border-radius: 8px;
  background: rgba(255, 255, 255, 0.14);
  color: #ffffff;
  font-size: 20px;
  line-height: 1;
  cursor: pointer;
}

.menu-toggle:hover {
  background: rgba(255, 255, 255, 0.24);
}

.header-right {
  display: flex;
  align-items: center;
  gap: 16px;
  min-width: 200px;
}

/* 画布归口（L1）：main 只留 padding 作「紫框」，不再叠一层深紫渐变；
   内容由 .tab-page / .home-welcome 这些浅面自己决定，紫框只出现在它们周围的 gutter。 */
.main-content {
  grid-area: main;
  min-width: 0;
  padding: 12px;
}

/* 登录后首页（L3）：整屏浅面，不再让空区露出大片深紫 */
.home-welcome {
  display: flex;
  flex-direction: column;
  gap: 16px;
  min-height: calc(100vh - var(--app-header-height, 56px) - 60px);
  padding: 20px;
  border-radius: var(--shell-card-radius);
  background: var(--surface-bg-muted);
  box-shadow: 0 24px 60px -40px rgba(0, 0, 0, 0.85);
}

/* Hero 带：深紫渐变，与访客首页 Hero 同族，形成「首屏—主控室」的连续感 */
.home-hero {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 24px;
  padding: 26px 28px;
  border-radius: var(--shell-card-radius);
  color: #fff;
  background:
    radial-gradient(760px 260px at 88% -30%, rgba(147, 112, 219, 0.4), transparent 64%),
    radial-gradient(520px 220px at 8% 120%, rgba(56, 189, 248, 0.16), transparent 62%),
    linear-gradient(150deg, #0f0f23 0%, #2d1b69 100%);
  overflow: hidden;
}

.home-hero__eyebrow {
  display: inline-block;
  font-size: 13px;
  letter-spacing: 0.4px;
  color: #c4b5fd;
}

.home-hero__title {
  margin: 8px 0 0;
  font-size: clamp(20px, 2.2vw, 28px);
  font-weight: 800;
  letter-spacing: -0.4px;
  background: linear-gradient(96deg, #ffffff 0%, #e9d5ff 46%, #c4b5fd 100%);
  -webkit-background-clip: text;
  background-clip: text;
  color: transparent;
  -webkit-text-fill-color: transparent;
}

.home-hero__lead {
  margin: 12px 0 0;
  max-width: 640px;
  font-size: 13.5px;
  line-height: 1.8;
  color: #bdb2dd;
}

.home-hero__side {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 8px;
  flex-shrink: 0;
}

.home-hero__date {
  font-size: 13px;
  color: #ddd3f2;
  white-space: nowrap;
}

.home-hero__badge {
  padding: 5px 12px;
  border-radius: 999px;
  font-size: 12px;
  color: #e9d5ff;
  background: rgba(147, 112, 219, 0.18);
  border: 1px solid var(--shell-accent-line);
  white-space: nowrap;
}

.home-entry-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 14px;
}

/* 摘要卡：沿用访客首页 .landing-card 的卡片语言
   （16px 圆角 / 浅紫边框 / hover 上浮 / 顶部渐变条 / 强调色紫） */
.home-entry-card {
  position: relative;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  min-height: 150px;
  padding: 18px 18px 16px;
  border: 1px solid var(--shell-card-border);
  border-radius: var(--shell-card-radius);
  background: #ffffff;
  text-align: left;
  cursor: pointer;
  overflow: hidden;
  transition: transform 0.24s ease, box-shadow 0.24s ease, border-color 0.24s ease;
}

.home-entry-card::before {
  content: '';
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  height: 3px;
  background: linear-gradient(90deg, var(--shell-accent), var(--shell-accent-strong), #38bdf8);
  transform: scaleX(0);
  transform-origin: left;
  transition: transform 0.3s ease;
}

.home-entry-card:hover {
  transform: translateY(-6px);
  border-color: #d5cbee;
  box-shadow: 0 22px 40px -26px rgba(45, 27, 105, 0.45);
}

.home-entry-card:hover::before,
.home-entry-card.active::before {
  transform: scaleX(1);
}

.home-entry-card.active {
  border-color: var(--shell-accent);
  box-shadow: 0 18px 36px -24px rgba(138, 43, 226, 0.4);
}

.home-entry-card.is-loading {
  opacity: 0.88;
}

.home-entry-card.is-error {
  border-color: #f59e0b;
}

.home-entry-card__top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 8px;
}

.home-entry-card__icon {
  font-size: 18px;
}

.home-entry-card__badge {
  padding: 3px 9px;
  border-radius: 999px;
  background: rgba(147, 112, 219, 0.12);
  color: #6d28d9;
  font-size: 11px;
  font-weight: 600;
}

.home-entry-card__body h3 {
  margin: 0 0 4px;
  color: #0f172a;
  font-size: 14px;
}

.home-entry-card__body p {
  margin: 0;
  color: #475569;
  font-size: 12px;
  line-height: 1.4;
}

.home-entry-card__meta {
  display: flex;
  flex-direction: column;
  gap: 4px;
  margin-top: 8px;
  color: #64748b;
  font-size: 11px;
  line-height: 1.4;
}

.home-entry-card__action {
  margin-top: 8px;
  color: #8a2be2;
  font-size: 11px;
  font-weight: 700;
}

/* 分组快捷入口：填满首屏下半部，不再留下大片空白 */
.home-quick {
  display: flex;
  flex-direction: column;
  gap: 14px;
  padding: 20px 22px;
  border: 1px solid var(--shell-card-border);
  border-radius: var(--shell-card-radius);
  background: #ffffff;
}

.home-quick__head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 12px;
}

.home-quick__head h3 {
  margin: 0;
  color: var(--text-primary);
  font-size: 15px;
  font-weight: 700;
}

.home-quick__head span {
  color: var(--text-muted);
  font-size: 12px;
}

.home-quick__grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(230px, 1fr));
  gap: 16px 20px;
}

.home-quick__group h4 {
  margin: 0 0 8px;
  color: var(--shell-accent);
  font-size: 12px;
  font-weight: 700;
  letter-spacing: 1px;
}

.home-quick__links {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.home-quick__link {
  padding: 5px 11px;
  border: 1px solid var(--shell-card-border);
  border-radius: 999px;
  background: #fff;
  color: var(--text-subtle);
  font-size: 12.5px;
  line-height: 1.4;
  cursor: pointer;
  transition: background 0.18s ease, border-color 0.18s ease, color 0.18s ease;
}

.home-quick__link:hover {
  background: rgba(147, 112, 219, 0.1);
  border-color: var(--shell-accent-line);
  color: #6d28d9;
}

/* 运行状态条：与访客首页「平台此刻在做什么」同构，白卡四格 */
.home-status {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 18px 22px 20px;
  border: 1px solid var(--shell-card-border);
  border-radius: var(--shell-card-radius);
  background: #ffffff;
}

.home-status__head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 12px;
}

.home-status__head h3 {
  margin: 0;
  color: var(--text-primary);
  font-size: 15px;
  font-weight: 700;
}

.home-status__head span {
  color: var(--text-muted);
  font-size: 12px;
}

.home-status__grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 14px;
  margin: 0;
}

.home-status__item {
  padding: 12px 14px;
  border-radius: 12px;
  background: var(--surface-bg-muted);
  border: 1px solid var(--shell-card-border);
}

.home-status__item dt {
  margin: 0;
  color: var(--text-muted);
  font-size: 12px;
}

.home-status__item dd {
  margin: 6px 0 0;
  color: var(--text-primary);
  font-size: 14px;
  font-weight: 700;
  line-height: 1.4;
}

.home-status__item dd small {
  display: block;
  margin-top: 2px;
  color: var(--text-muted);
  font-size: 11.5px;
  font-weight: 400;
}

.home-status__bar {
  height: 5px;
  margin-top: 8px;
  border-radius: 999px;
  background: rgba(147, 112, 219, 0.16);
  overflow: hidden;
}

.home-status__bar > i {
  display: block;
  height: 100%;
  border-radius: 999px;
  background: linear-gradient(90deg, var(--shell-accent), var(--shell-accent-strong));
  transition: width 1.1s cubic-bezier(0.22, 1, 0.36, 1);
}

/* 口径说明：深紫浅块，承接访客首页的主张，同时把首屏下半部收住 */
.home-notes {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 24px;
  margin-top: auto;
  padding: 20px 24px;
  border-radius: var(--shell-card-radius);
  border: 1px solid var(--shell-accent-line);
  background:
    radial-gradient(520px 200px at 92% 0%, rgba(147, 112, 219, 0.22), transparent 66%),
    linear-gradient(150deg, #14142b, #241a4a);
  color: #fff;
}

.home-notes__copy h3 {
  margin: 0;
  font-size: 14.5px;
  font-weight: 700;
  color: #fff;
}

.home-notes__copy p {
  margin: 7px 0 0;
  font-size: 12.5px;
  line-height: 1.7;
  color: #bdb2dd;
}

.home-notes__points {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin: 0;
  padding: 0;
  list-style: none;
  flex-shrink: 0;
}

.home-notes__points li {
  padding: 6px 12px;
  border-radius: 999px;
  font-size: 12px;
  color: #e9d5ff;
  background: rgba(147, 112, 219, 0.16);
  border: 1px solid var(--shell-accent-line);
  white-space: nowrap;
}

.search-section {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 30px;
  gap: 20px;
}

.search-controls {
  display: flex;
  gap: 10px;
}

.search-controls button {
  padding: 12px 24px;
  background: linear-gradient(135deg, #8a2be2 0%, #9370db 100%);
  color: white;
  border: none;
  border-radius: 8px;
  cursor: pointer;
  font-size: 16px;
  transition: all 0.3s;
  text-shadow: 0 1px 2px rgba(0,0,0,0.3);
  box-shadow: 0 4px 15px rgba(138, 43, 226, 0.3);
}

.search-controls button:hover {
  background: linear-gradient(135deg, #9370db 0%, #ba55d3 100%);
  transform: translateY(-2px);
  box-shadow: 0 6px 20px rgba(138, 43, 226, 0.5);
}

/* 管理员欢迎区域样式 - 蓝白专业设计 */
.admin-welcome {
  margin-bottom: 16px;
}

.welcome-card {
  background: #ffffff;
  border: 1px solid var(--shell-card-border);
  border-radius: var(--shell-card-radius);
  padding: 32px;
  text-align: center;
  box-shadow: 0 18px 40px -30px rgba(45, 27, 105, 0.5);
}

.welcome-card h2 {
  color: var(--text-primary);
  margin: 0 0 14px 0;
  font-size: 22px;
  font-weight: 700;
  letter-spacing: -0.3px;
}

.welcome-card p {
  color: var(--text-muted);
  margin: 0 0 26px 0;
  font-size: 14.5px;
  font-weight: 400;
}

.admin-features {
  display: flex;
  justify-content: center;
  gap: 8px;
  flex-wrap: wrap;
}

.feature-tag {
  background: rgba(147, 112, 219, 0.1);
  color: #6d28d9;
  border: 1px solid var(--shell-accent-line);
  border-radius: 999px;
  padding: 8px 16px;
  font-size: 12.5px;
  font-weight: 600;
  min-width: 90px;
  text-align: center;
  transition: all 0.15s ease;
}

.feature-tag:hover {
  background: rgba(147, 112, 219, 0.18);
  border-color: var(--shell-accent);
}

.nav-policy-loading {
  padding: 16px 20px;
  margin-bottom: 24px;
  color: #b19cd9;
  font-size: 15px;
  text-align: center;
  background: rgba(30, 30, 63, 0.45);
  border-radius: 8px;
}

.tab-content {
  min-height: 400px;
  background: rgba(30, 30, 63, 0.3);
  border-radius: 8px;
  padding: 0;
}

/* Stable page frame: keeps the panel at a full viewport height while a lazy
   tab chunk loads, so the content window doesn't start small and jump open.
   The direct page root stretches to fill the frame, giving every tab the same
   content canvas.

   The canvas colour is decided HERE and nowhere else. Pages paint their own
   cards on top of it; a page root must not paint a full-page background. */
.tab-page {
  display: flex;
  flex-direction: column;
  width: 100%;
  min-height: calc(100vh - var(--app-header-height, 68px) - 68px);
  background: var(--surface-bg);
  color: var(--text-primary);
}

/* Transitional escape hatch for tabs still on the dark shell palette.
   Every tab carrying this class is a migration TODO: convert it to the light
   surface, then delete its `darkSurface` flag in `tabViews.js`. */
.tab-page--dark {
  background: var(--canvas-bg-start);
  color: var(--text-primary-on-dark);
}

.tab-page > * {
  flex: 1 0 auto;
  width: 100% !important;
  max-width: none !important;
  min-width: 0;
  margin: 0 !important;
}

.data-table {
  width: 100%;
  border-collapse: collapse;
  margin-top: 20px;
  box-shadow: 0 4px 20px rgba(138, 43, 226, 0.2);
  border-radius: 12px;
  overflow: hidden;
  background: rgba(30, 30, 63, 0.8);
}

.data-table th,
.data-table td {
  border: 1px solid rgba(138, 43, 226, 0.2);
  padding: 12px;
  text-align: left;
  color: #e6e6fa;
}

.data-table th {
  background: linear-gradient(135deg, #8a2be2 0%, #9370db 100%);
  color: #fff;
  font-weight: 600;
  text-shadow: 0 1px 2px rgba(0,0,0,0.3);
}

.data-table tr:nth-child(even) {
  background: rgba(42, 42, 94, 0.5);
}

.data-table tr:hover {
  background: rgba(138, 43, 226, 0.1);
  transform: scale(1.01);
  transition: all 0.2s;
}

.chart-view {
  padding: 20px 0;
  background: rgba(30, 30, 63, 0.3);
  border-radius: 8px;
}

/* Simple skeleton loaders for async components */
.skeleton {
  border: 1px dashed rgba(138, 43, 226, 0.4);
  background: rgba(30, 30, 63, 0.25);
  color: #b19cd9;
  border-radius: 8px;
  display: flex;
  align-items: center;
  justify-content: center;
}
.skeleton-card { height: 140px; }
.skeleton-table { height: 220px; }
.skeleton-chart { height: 300px; }

@media (max-width: 1200px) {
  .container {
    grid-template-columns: minmax(0, 1fr);
    grid-template-areas:
      "header"
      "main";
  }

  .nav-placeholder {
    display: none;
  }

  .nav-backdrop {
    display: block;
    position: fixed;
    top: var(--app-header-height, 56px);
    right: 0;
    bottom: 0;
    left: 0;
    z-index: 35;
    background: rgba(0, 0, 0, 0.45);
  }

  .menu-toggle {
    display: inline-flex;
  }
}

@media (max-width: 1024px) {
  .home-entry-grid {
    grid-template-columns: 1fr;
  }

  .home-hero {
    flex-direction: column;
    gap: 16px;
  }

  .home-hero__side {
    align-items: flex-start;
    flex-direction: row;
    gap: 12px;
  }

  .home-notes {
    flex-direction: column;
    align-items: flex-start;
    gap: 14px;
  }

  .home-status__grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 768px) {
  .home-entry-card__meta {
    gap: 4px;
  }

  .home-welcome {
    padding: 14px;
    gap: 12px;
  }

  .home-hero {
    padding: 20px 18px;
  }

  /* 窄屏只保留主名，避免两行品牌被挤断 */
  .header-brand__text em {
    display: none;
  }

  .header {
    padding: 8px 14px;
  }
}

/* 滚动条样式 */
::-webkit-scrollbar {
  width: 8px;
}

::-webkit-scrollbar-track {
  background: rgba(30, 30, 63, 0.5);
}

::-webkit-scrollbar-thumb {
  background: linear-gradient(135deg, #8a2be2, #9370db);
  border-radius: 4px;
}

::-webkit-scrollbar-thumb:hover {
  background: linear-gradient(135deg, #9370db, #ba55d3);
}
</style>