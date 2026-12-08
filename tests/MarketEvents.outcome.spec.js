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

const PAST = '2026-12-08T02:30:00Z' // 10:30 北京时间

function ev(overrides) {
  return {
    id: overrides.title,
    identity_key: overrides.title,
    event_time: PAST,
    region: 'US',
    category: 'macro_data',
    importance: 4,
    status: 'happened',
    metrics: {},
    sources: [{ name: 'wallstreetcn', url: '' }],
    ...overrides,
  }
}

function mountEvents(events) {
  fetchMarketEvents.mockResolvedValue({ events })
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

describe('MarketEvents 事后动态展示', () => {
  beforeEach(() => {
    fetchMarketEvents.mockReset()
    fetchMarketEventsStatus.mockReset().mockResolvedValue({})
    enqueueMarketEventBriefs.mockReset().mockResolvedValue({})
    fetchMarketEventOutcomeAudit.mockReset().mockResolvedValue({})
  })

  it('宏观数据已有 actual 时不显示“未匹配事后报道”', async () => {
    const wrapper = mountEvents([
      ev({
        title: '美国6月CPI年率',
        metrics: { actual: 3.1, forecast: 3.0, previous: 3.2 },
        outcome_news: [],
        outcome_match_status: 'result_available',
      }),
    ])
    await flushPromises()

    expect(wrapper.find('.outcome-box').exists()).toBe(false)
    expect(wrapper.text()).toContain('公布 3.1')
    expect(wrapper.text()).not.toContain('暂未检索到事后报道')
  })

  it('解禁事件没有事后新闻时不显示通用提示', async () => {
    const wrapper = mountEvents([
      ev({
        title: '南网数字(301638.SZ) 限售解禁',
        category: 'corporate',
        event_subtype: 'restricted_release',
        symbol: '301638.SZ',
        metrics: { release_mktcap: 5e9 },
        outcome_news: [],
      }),
    ])
    await flushPromises()

    expect(wrapper.find('.outcome-box').exists()).toBe(false)
    expect(wrapper.text()).not.toContain('暂未检索到事后报道')
  })

  it('需要新闻的事件显示尝试次数', async () => {
    const wrapper = mountEvents([
      ev({
        title: '美联储议息会议',
        category: 'central_bank',
        outcome_news: [],
        outcome_match_status: 'no_match',
        outcome_attempt_count: 3,
      }),
    ])
    await flushPromises()

    const outcome = wrapper.find('.outcome-box')
    expect(outcome.exists()).toBe(true)
    expect(outcome.text()).toContain('已尝试 3 次')
  })

  it('已有事后新闻时优先展示新闻', async () => {
    const wrapper = mountEvents([
      ev({
        title: '美联储议息会议',
        category: 'central_bank',
        outcome_news: [{ title: '美联储维持利率不变', url: 'https://example.com/fomc' }],
      }),
    ])
    await flushPromises()

    const outcome = wrapper.find('.outcome-box')
    expect(outcome.exists()).toBe(true)
    expect(outcome.text()).toContain('美联储维持利率不变')
    expect(outcome.text()).not.toContain('暂未检索到事后报道')
  })
})
