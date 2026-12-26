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
  fetchTraderAccount: vi.fn(async () => ({
    data: { total_assets: 100000, market_value: 20000, available_cash: 80000, synced_at: '20261226' },
  })),
  fetchTraderPositions: vi.fn(async () => [
    {
      symbol: '600114.SH',
      stock_name: '上海机电',
      quantity: 1000,
      available_qty: 1000,
      current_price: 10,
    },
  ]),
  fetchTraderEquity: vi.fn(async () => []),
  createManualSignal: vi.fn(async () => ({ success: true, order_id: 'manual_1' })),
  readStorage: vi.fn(() => ''),
  writeStorage: vi.fn(),
  onActivated: vi.fn(),
}))

vi.mock('../api.js', () => api)
vi.mock('vue', async (importOriginal) => {
  const actual = await importOriginal()
  return {
    ...actual,
    onActivated: (fn) => fn(),
  }
})
vi.mock('../features/stock/api.js', () => ({
  searchStocks: vi.fn(async () => [{ symbol: '600114.SH', name: '上海机电' }]),
}))

import { onActivated } from 'vue'
import PortfolioView from '../views/PortfolioView.vue'

describe('PortfolioView mobile trading', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('opens sell from a holding and submits a reviewed manual order', async () => {
    const wrapper = mount(PortfolioView, {
      attachTo: document.body,
    })

    await new Promise((resolve) => setTimeout(resolve, 0))
    await wrapper.vm.$nextTick()
    await wrapper.vm.$nextTick()

    expect(wrapper.find('[data-test="open-buy"]').exists()).toBe(true)
    expect(wrapper.find('[data-test="open-sell"]').exists()).toBe(true)

    await wrapper.find('[data-test="open-sell"]').trigger('click')
    await wrapper.vm.$nextTick()

    expect(wrapper.find('[data-test="trade-sheet"]').exists()).toBe(true)
    expect(wrapper.find('[data-test="trade-symbol"]').element.value).toBe('600114.SH')
    expect(wrapper.find('[data-test="trade-size"]').element.value).toBe('1000')

    await wrapper.find('[data-test="trade-review"]').trigger('click')
    expect(wrapper.find('[data-test="trade-confirm"]').exists()).toBe(true)

    await wrapper.find('[data-test="trade-submit"]').trigger('click')
    await Promise.resolve()
    await wrapper.vm.$nextTick()

    expect(api.createManualSignal).toHaveBeenCalledTimes(1)
    expect(api.createManualSignal).toHaveBeenCalledWith({
      securities_account_id: 'acc-1',
      symbol: '600114.SH',
      action: 'sell',
      size: 1000,
      price: null,
    })
    expect(wrapper.text()).toContain('订单已提交：manual_1')
    wrapper.unmount()
  })
})
