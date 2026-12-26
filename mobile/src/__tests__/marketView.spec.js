import { computed, nextTick } from 'vue'
import { mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const api = vi.hoisted(() => ({
  fetchMarketAnalysisSummary: vi.fn(async () => ({
    data: { summary_line: '摘要', analysis_date: '20261226', signals: [] },
  })),
  fetchMarketRegimeAnalysisLatest: vi.fn(async () => ({})),
  fetchMarketRegimeLatest: vi.fn(async () => ({ scan_date: '20261226' })),
}))

vi.mock('../api.js', () => api)
vi.mock('../features/market-brief/MarketBriefView.vue', () => ({
  default: {
    name: 'MarketBriefView',
    emits: ['back'],
    template: '<div data-test="market-brief" />',
  },
}))

import MarketView from '../views/MarketView.vue'

describe('MarketView default screen', () => {
  beforeEach(() => {
    window.history.replaceState(null, '', '/m/')
    vi.clearAllMocks()
  })

  it('opens on the briefing and lazy-loads the overview on back', async () => {
    const wrapper = mount(MarketView, {
      global: {
        provide: {
          visibleModuleKeys: computed(() => ['market-analysis', 'market-events']),
        },
      },
    })
    await nextTick()

    expect(wrapper.find('[data-test="market-brief"]').exists()).toBe(true)
    expect(wrapper.text()).not.toContain('AI 大盘分析')
    expect(api.fetchMarketAnalysisSummary).not.toHaveBeenCalled()
    expect(api.fetchMarketRegimeLatest).not.toHaveBeenCalled()
    expect(api.fetchMarketRegimeAnalysisLatest).not.toHaveBeenCalled()

    wrapper.findComponent({ name: 'MarketBriefView' }).vm.$emit('back')
    await nextTick()
    await Promise.resolve()
    await nextTick()

    expect(wrapper.find('[data-test="market-brief"]').exists()).toBe(false)
    expect(api.fetchMarketAnalysisSummary).toHaveBeenCalledTimes(1)
    expect(api.fetchMarketRegimeLatest).toHaveBeenCalledTimes(1)
    expect(api.fetchMarketRegimeAnalysisLatest).toHaveBeenCalledTimes(1)
    expect(wrapper.text()).toContain('AI 大盘分析')

    await wrapper.find('.mb-link-card').trigger('click')
    await nextTick()
    expect(wrapper.find('[data-test="market-brief"]').exists()).toBe(true)
  })
})
