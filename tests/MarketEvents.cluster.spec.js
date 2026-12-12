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

const T = '2026-11-06T13:30:00Z' // 21:30 北京时间

function ev(overrides) {
  return {
    id: overrides.title,
    identity_key: overrides.title,
    event_time: T,
    region: 'US',
    category: 'macro_data',
    importance: 3,
    ref_period: '2026-10',
    metrics: {},
    sources: [{ name: 'wallstreetcn', url: '' }],
    ...overrides,
  }
}

const EVENTS = [
  ev({ title: '10月失业率', metrics: { forecast: 4.2, previous: 4.2 } }),
  ev({
    title: '10月非农就业人口变动(万人)',
    importance: 4,
    metrics: { forecast: 6.5, previous: 2.9 },
  }),
  ev({ title: '美国10月U6失业率(%)', metrics: { previous: 7.6 } }),
  ev({ title: '美国10月劳动参与率(%)', metrics: { previous: 61.8 } }),
  ev({ title: '美国10月失业率(%)', metrics: { previous: 4.2 } }),
  ev({ title: '美国10月平均每周工时(小时)', metrics: { previous: 34.4 } }),
  // 同一分钟但没有 ref_period —— 不参与折叠
  ev({ title: '无期间事件', ref_period: null }),
  // 公司事件 —— 不参与折叠
  ev({
    title: '南网数字(301638.SZ) 限售解禁',
    category: 'corporate',
    symbol: '301638.SZ',
    ref_period: null,
  }),
]

// 同一指标的分项 —— 折叠键按标题族聚合，这些仍然折叠成一行
const SAME_FAMILY_EVENTS = [
  ev({ title: '美国10月ISM非制造业PMI', importance: 4, metrics: { previous: 52.8 } }),
  ev({ title: '美国10月ISM非制造业PMI:就业指数', metrics: { previous: 50.8 } }),
  ev({ title: '美国10月ISM非制造业PMI:价格指数', metrics: { previous: 60.4 } }),
  ev({ title: '美国10月ISM非制造业PMI:企业活动指数', metrics: { previous: 54.9 } }),
]

function mountEvents(events = EVENTS) {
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

describe('MarketEvents 同批发布折叠', () => {
  beforeEach(() => {
    fetchMarketEvents.mockReset().mockResolvedValue({ events: EVENTS })
    fetchMarketEventsStatus.mockReset().mockResolvedValue({})
    enqueueMarketEventBriefs.mockReset().mockResolvedValue({})
    fetchMarketEventOutcomeAudit.mockReset().mockResolvedValue({})
  })

  it('不同指标的宏观事件各自成行，公司事件与无期间事件不合并', async () => {
    const wrapper = mountEvents()
    await flushPromises()

    // 6 个不同指标不再被折成一行：无期间事件 + 公司事件 + 6 个宏观事件 = 8 张卡
    expect(wrapper.findAll('.event-item')).toHaveLength(8)
    expect(wrapper.find('.day-count').text()).toBe('8 条')
    expect(wrapper.text()).not.toContain('同批发布')
  })

  it('同一指标的分项仍然折叠成一行', async () => {
    fetchMarketEvents.mockResolvedValue({ events: SAME_FAMILY_EVENTS })
    const wrapper = mountEvents()
    await flushPromises()

    expect(wrapper.findAll('.event-item')).toHaveLength(1)
    const cluster = wrapper.findAll('.event-item')[0]
    expect(cluster.text()).toContain('同批发布 4 项')
    expect(cluster.text()).toContain('展开其余 3 项')
    expect(cluster.find('.cluster-members').exists()).toBe(false)
  })

  it('展开后列出组内其余指标（含预期/前值）', async () => {
    fetchMarketEvents.mockResolvedValue({ events: SAME_FAMILY_EVENTS })
    const wrapper = mountEvents()
    await flushPromises()

    await wrapper.find('.cluster-toggle').trigger('click')

    const members = wrapper.find('.cluster-members')
    expect(members.exists()).toBe(true)
    expect(members.findAll('.cluster-member')).toHaveLength(3)
    expect(members.text()).toContain('就业指数')
    expect(members.text()).toContain('前值 50.8')
    expect(members.text()).toContain('价格指数')
  })

  it('再次点击收起', async () => {
    fetchMarketEvents.mockResolvedValue({ events: SAME_FAMILY_EVENTS })
    const wrapper = mountEvents()
    await flushPromises()

    await wrapper.find('.cluster-toggle').trigger('click')
    expect(wrapper.find('.cluster-members').exists()).toBe(true)

    await wrapper.find('.cluster-toggle').trigger('click')
    expect(wrapper.find('.cluster-members').exists()).toBe(false)
  })
})
