import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { ref } from 'vue'

const REALTIME_ROWS = [
  {
    symbol: '600114.SH',
    name: '方正科技',
    asset_type: 'stock',
    price: 30.25,
    open: 30.0,
    high: 30.5,
    low: 29.9,
    change: 0.1,
    change_pct: 0.33,
    volume: 1000,
    update_time: '2026-11-30 10:00:00',
  },
  {
    symbol: '159766.SZ',
    name: '游戏ETF',
    asset_type: 'etf',
    price: 1.234,
    open: 1.2,
    high: 1.25,
    low: 1.19,
    change: 0.034,
    change_pct: 2.83,
    volume: 100,
    update_time: '2026-11-30 10:00:00',
  },
]

const { getUserWatchlistRealtime } = vi.hoisted(() => ({
  getUserWatchlistRealtime: vi.fn(),
}))

vi.mock('../../utils/request', () => ({
  default: {
    get: vi.fn(async () => ({ success: true, data: [] })),
    post: vi.fn(async () => ({ success: true, data: {} })),
  },
}))

vi.mock('../../services/auth.js', () => ({
  useAuth: () => ({
    isAuthenticated: ref(true),
    user: ref({ username: 'tester' }),
  }),
}))

vi.mock('../../services/watchlist.js', async (importOriginal) => {
  const actual = await importOriginal()
  return {
    ...actual,
    watchlistService: {
      getUserWatchlistRealtime,
      getUserWatchlistStocks: vi.fn(async () => []),
      getUserWatchlist: vi.fn(async () => []),
      migrateFromLocalStorage: vi.fn(async () => false),
      getSessionSnapshot: vi.fn(() => null),
      setSessionSnapshot: vi.fn(),
      clearSessionSnapshot: vi.fn(),
      getLocalWatchlist: vi.fn(() => []),
      setLocalWatchlist: vi.fn(),
      addToWatchlist: vi.fn(async () => ({ success: true })),
      removeFromWatchlist: vi.fn(async () => ({ success: true })),
      updateWatchlist: vi.fn(async () => ({ success: true })),
      getAuthHeaders: vi.fn(() => ({})),
      invalidateRealtimeCache: vi.fn(),
    },
  }
})

vi.mock('../../composables/useAnalysisHistory', () => ({
  useAnalysisHistory: () => ({ analysisHistory: ref({}), loadHistory: vi.fn() }),
}))

vi.mock('../../api/stock', () => ({ searchStocks: vi.fn(async () => []) }))

vi.mock('../HistoryAnalysis.vue', () => ({
  default: { name: 'HistoryAnalysis', template: '<div />' },
}))

vi.mock('../StockSearchInput.vue', () => ({
  default: { name: 'StockSearchInput', template: '<input />' },
}))

import WatchListData from '../WatchListData.vue'

function mountWatchlist() {
  return mount(WatchListData, {
    global: {
      stubs: { 'v-snackbar': true },
    },
  })
}

describe('WatchListData 自动刷新', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    getUserWatchlistRealtime.mockClear()
    getUserWatchlistRealtime.mockImplementation(async () => REALTIME_ROWS)
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('挂载时只拉一次，不因为轮询再打一遍', async () => {
    mountWatchlist()
    await flushPromises()

    expect(getUserWatchlistRealtime).toHaveBeenCalledTimes(1)
  })

  it('每 60 秒自动拉一次，且不把 loading 态翻出来', async () => {
    const wrapper = mountWatchlist()
    await flushPromises()

    await vi.advanceTimersByTimeAsync(60_000)
    await flushPromises()

    expect(getUserWatchlistRealtime).toHaveBeenCalledTimes(2)
    // 静默刷新：按钮不能闪「刷新中...」
    expect(wrapper.find('.refresh-btn').text()).toContain('刷新全部')
  })

  it('切到别的 Shell Tab 后停止轮询，切回来立刻补一次', async () => {
    const activeTab = ref('watchlist')
    const wrapper = mount(WatchListData, {
      global: {
        stubs: { 'v-snackbar': true },
        provide: { shellActiveTab: activeTab },
      },
    })
    await flushPromises()
    expect(getUserWatchlistRealtime).toHaveBeenCalledTimes(1)

    activeTab.value = 'chart'
    await flushPromises()
    await vi.advanceTimersByTimeAsync(60_000)
    await flushPromises()
    expect(getUserWatchlistRealtime).toHaveBeenCalledTimes(1)

    activeTab.value = 'watchlist'
    await flushPromises()
    expect(getUserWatchlistRealtime).toHaveBeenCalledTimes(2)
  })
})
