import { mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const api = vi.hoisted(() => ({
  fetchSecuritiesAccounts: vi.fn(async () => [
    {
      id: 'acc-1',
      broker: '国金证券',
      account_id: '62129066',
      live_trading_enabled: true,
      trading_ready: true,
    },
  ]),
  fetchStockInfo: vi.fn(async () => ({ name: '上海机电', industry: '汽车零部件' })),
  fetchStockIntradayLine: vi.fn(async () => ({
    pre_close: 9.8,
    summary: { last: 10, avg: 9.9, high: 10.2, low: 9.7, volume: 1000, amount: 10000 },
    bars: [],
  })),
  fetchStockDailyKline: vi.fn(async () => []),
  fetchWatchlistSymbols: vi.fn(async () => ['600114.SH']),
  addToWatchlist: vi.fn(),
  removeFromWatchlist: vi.fn(),
  fetchTraderPositions: vi.fn(async () => [
    {
      symbol: '600114.SH',
      stock_name: '上海机电',
      quantity: 1000,
      available_qty: 1000,
      current_price: 10,
    },
  ]),
  fetchTradeHistoryBySymbol: vi.fn(async () => [
    {
      order_id: 'o1',
      side: 'BUY',
      status: 'filled',
      filled_size: 200,
      filled_price: 9.8,
      execution_time: '2026-12-25 10:30:00',
      strategy: 'manual',
    },
  ]),
  createManualSignal: vi.fn(async () => ({ success: true, order_id: 'manual_2' })),
  readStorage: vi.fn(() => 'acc-1'),
}))

vi.mock('../api.js', () => api)
vi.mock('../features/stock/api.js', () => ({
  fetchStockInfo: api.fetchStockInfo,
  fetchStockIntradayLine: api.fetchStockIntradayLine,
  fetchStockDailyKline: api.fetchStockDailyKline,
  fetchWatchlistSymbols: api.fetchWatchlistSymbols,
  addToWatchlist: api.addToWatchlist,
  removeFromWatchlist: api.removeFromWatchlist,
  searchStocks: vi.fn(async () => []),
}))

import StockDetailView from '../features/stock/StockDetailView.vue'

describe('StockDetailView trade history and stock action chooser', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('shows the stock action sheet and history for the selected symbol', async () => {
    const wrapper = mount(StockDetailView, {
      props: { symbol: '600114.SH' },
    })
    await new Promise((resolve) => setTimeout(resolve, 0))
    await wrapper.vm.$nextTick()
    await wrapper.vm.$nextTick()

    expect(wrapper.find('[data-test="stock-trade-history"]').text()).toContain('历史交易')
    expect(wrapper.find('[data-test="stock-trade-history"]').text()).toContain('买入')
    expect(api.fetchTradeHistoryBySymbol).toHaveBeenCalledWith('600114.SH', { limit: 50 })

    await wrapper.find('[data-test="stock-buy-sell"]').trigger('click')
    expect(wrapper.find('[data-test="stock-action-sheet"]').exists()).toBe(true)

    await wrapper.find('[data-test="stock-action-buy"]').trigger('click')
    expect(wrapper.find('[data-test="stock-action-sheet"]').exists()).toBe(false)
    expect(wrapper.find('[data-test="trade-sheet"]').exists()).toBe(true)

    await wrapper.find('[data-test="trade-review"]').trigger('click')
    await wrapper.find('[data-test="trade-submit"]').trigger('click')
    await Promise.resolve()
    await wrapper.vm.$nextTick()

    expect(api.createManualSignal).toHaveBeenCalledWith({
      securities_account_id: 'acc-1',
      symbol: '600114.SH',
      action: 'buy',
      size: 100,
      price: null,
    })
  })
})

describe('StockDetailView sell compact flow', () => {
  beforeEach(() => vi.clearAllMocks())

  it('shows a compact selected-position summary instead of the full holdings selector', async () => {
    const wrapper = mount(StockDetailView, { props: { symbol: '600114.SH' } })
    await new Promise((resolve) => setTimeout(resolve, 0))
    await wrapper.vm.$nextTick()
    await wrapper.vm.$nextTick()

    await wrapper.find('[data-test="stock-buy-sell"]').trigger('click')
    await wrapper.find('[data-test="stock-action-sell"]').trigger('click')

    expect(wrapper.find('[data-test="trade-selected-position"]').text()).toContain('上海机电')
    expect(wrapper.find('[data-test="trade-selected-position"]').text()).toContain('可卖 1000 股')
    expect(wrapper.find('[data-test="trade-positions"]').exists()).toBe(false)
    expect(wrapper.find('[data-test="trade-size"]').element.value).toBe('1000')
  })
})
