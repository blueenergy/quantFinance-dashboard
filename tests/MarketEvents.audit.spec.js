import { describe, expect, it, vi, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'

const fetchMarketEvents = vi.fn()
const fetchMarketEventsStatus = vi.fn()
const enqueueMarketEventBriefs = vi.fn()
const fetchMarketEventOutcomeAudit = vi.fn()

vi.mock('../src/api/marketEvents.js', () => ({
  fetchMarketEvents: (...args) => fetchMarketEvents(...args),
  fetchMarketEventsStatus: (...args) => fetchMarketEventsStatus(...args),
  enqueueMarketEventBriefs: (...args) => enqueueMarketEventBriefs(...args),
  fetchMarketEventOutcomeAudit: (...args) => fetchMarketEventOutcomeAudit(...args),
}))

import MarketEvents from '../src/components/MarketEvents.vue'

function mountEvents() {
  return mount(MarketEvents, {
    global: {
      stubs: {
        'v-btn': true,
        'v-chip': true,
        'v-alert': true,
        'v-progress-circular': true,
      },
    },
  })
}

describe('MarketEvents 事后新闻诊断', () => {
  beforeEach(() => {
    fetchMarketEvents.mockReset().mockResolvedValue({ events: [] })
    fetchMarketEventsStatus.mockReset().mockResolvedValue({})
    enqueueMarketEventBriefs.mockReset().mockResolvedValue({})
    fetchMarketEventOutcomeAudit.mockReset().mockResolvedValue({
      news_articles: {
        total: 229,
        recent: 224,
        by_source: { CNBC: { total: 14, recent: 14 } },
      },
      window: { news_days: 1 },
      market_events: {
        by_outcome_status: { matched: 2, no_match: 21, result_available: 3 },
        matched_samples: [
          { identity_key: 'm1', title: 'FOMC', outcome_titles: ['美联储维持利率不变'] },
        ],
        no_match_samples: [
          { identity_key: 'n1', title: '澳洲联储利率决议', outcome_attempt_count: 4 },
        ],
      },
    })
  })

  it('默认收起，展开后显示只读诊断数据', async () => {
    const wrapper = mountEvents()
    await flushPromises()

    expect(wrapper.find('.audit-body').exists()).toBe(false)
    expect(fetchMarketEventOutcomeAudit).not.toHaveBeenCalled()

    await wrapper.find('.audit-toggle').trigger('click')
    await flushPromises()

    const body = wrapper.find('.audit-body')
    expect(body.exists()).toBe(true)
    expect(body.text()).toContain('新闻库 229 条')
    expect(body.text()).toContain('matched 2')
    expect(body.text()).toContain('no_match 21')
    expect(body.text()).toContain('CNBC 14')
    expect(body.text()).toContain('美联储维持利率不变')
    expect(body.text()).toContain('已尝试 4 次')
    expect(fetchMarketEventOutcomeAudit).toHaveBeenCalledWith({
      days: 1,
      event_window_days: 3,
      sample_limit: 3,
    })
  })
})
