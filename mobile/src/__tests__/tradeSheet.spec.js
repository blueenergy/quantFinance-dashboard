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
  fetchAccountLineageHoldings: vi.fn(async () => []),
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


describe('PortfolioView strategy-group holdings', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    api.fetchAccountLineageHoldings.mockResolvedValue([
      {
        symbol: '600114.SH',
        stock_name: '上海机电',
        strategy_template_id: 'alpha',
        strategy_name: 'Alpha',
        params_hash: 'a1b2c3d4e5f6',
        params_hash_short: 'a1b2c3d4',
        shares: 800,
        paused: false,
      },
      {
        symbol: '300750.SZ',
        stock_name: '宁德时代',
        strategy_template_id: 'alpha',
        strategy_name: 'Alpha',
        params_hash: 'a1b2c3d4e5f6',
        params_hash_short: 'a1b2c3d4',
        shares: 400,
        paused: false,
      },
      {
        symbol: '600114.SH',
        stock_name: '上海机电',
        strategy_template_id: 'beta',
        strategy_name: 'Beta',
        params_hash: 'b1b2c3d4e5f6',
        params_hash_short: 'b1b2c3d4',
        shares: 200,
        paused: true,
      },
    ])
  })

  it('groups account lineage holdings by strategy and keeps rows clickable', async () => {
    const wrapper = mount(PortfolioView, { attachTo: document.body })
    await new Promise((resolve) => setTimeout(resolve, 0))
    await wrapper.vm.$nextTick()
    await wrapper.vm.$nextTick()

    expect(api.fetchAccountLineageHoldings).not.toHaveBeenCalled()
    await wrapper.find('[data-test="holding-view-strategies"]').trigger('click')
    await new Promise((resolve) => setTimeout(resolve, 0))
    await wrapper.vm.$nextTick()
    await wrapper.vm.$nextTick()

    const section = wrapper.find('[data-test="strategy-holdings"]')
    expect(section.text()).toContain('Alpha')
    expect(section.text()).toContain('Beta')
    expect(section.text()).toContain('已暂停')
    expect(section.findAll('[data-test="strategy-position"]')).toHaveLength(3)
    expect(section.text()).toContain('800 股')
    expect(section.text()).toContain('手工/未归因持仓只在「账户持仓」中显示')

    await wrapper.find('[data-test="holding-view-account"]').trigger('click')
    expect(wrapper.find('[data-test="open-position"]').exists()).toBe(true)
    wrapper.unmount()
  })

  it('shows a retryable error when the strategy holdings endpoint fails', async () => {
    api.fetchAccountLineageHoldings.mockRejectedValueOnce(new Error('策略数据暂不可用'))
    const wrapper = mount(PortfolioView, { attachTo: document.body })
    await new Promise((resolve) => setTimeout(resolve, 0))
    await wrapper.vm.$nextTick()
    await wrapper.vm.$nextTick()

    await wrapper.find('[data-test="holding-view-strategies"]').trigger('click')
    await new Promise((resolve) => setTimeout(resolve, 0))
    await wrapper.vm.$nextTick()
    await wrapper.vm.$nextTick()

    expect(wrapper.find('[data-test="strategy-holdings"]').text()).toContain('策略数据暂不可用')
    expect(wrapper.find('[data-test="strategy-holdings"] button').text()).toContain('重试')
    wrapper.unmount()
  })
})
