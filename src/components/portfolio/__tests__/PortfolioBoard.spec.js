import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import PortfolioBoard from '../PortfolioBoard.vue'
import PortfolioCard from '../PortfolioCard.vue'

function makeCard(overrides = {}) {
  return {
    strategy_template_id: 'st-demo',
    params_hash: 'hash-demo',
    params_hash_short: 'hash-dem',
    strategy_name: '演示组合',
    param_summary: 'csi1000 · Top20 · 20d',
    execution_venue: 'paper',
    paused: false,
    latest_plan_status: 'needs_review',
    plan_count: 3,
    initial_capital: 1000000,
    first_base_date: '20250101',
    last_base_date: '20250110',
    as_of_date: '20250110',
    equity: 1100000,
    market_value: 900000,
    holding_count: 20,
    equity_rows: [
      { date: '20250108', equity: 1000000 },
      { date: '20250109', equity: 1050000 },
      { date: '20250110', equity: 1100000 },
    ],
    ...overrides,
  }
}

describe('PortfolioCard', () => {
  it('renders headline metrics, attention badge and sparkline', () => {
    const wrapper = mount(PortfolioCard, { props: { card: makeCard() } })
    expect(wrapper.text()).toContain('演示组合')
    expect(wrapper.text()).toContain('纸面')
    expect(wrapper.text()).toContain('待审批')
    expect(wrapper.text()).toContain('1,100,000')
    expect(wrapper.text()).toContain('+10.00%')
    expect(wrapper.text()).toContain('持股')
    expect(wrapper.text()).toContain('20')
    expect(wrapper.find('polyline.spark-line').exists()).toBe(true)
  })

  it('emits select when clicked or activated by keyboard', async () => {
    const wrapper = mount(PortfolioCard, { props: { card: makeCard() } })
    await wrapper.get('.portfolio-card').trigger('click')
    expect(wrapper.emitted('select')).toHaveLength(1)
    await wrapper.get('.portfolio-card').trigger('keydown.enter')
    expect(wrapper.emitted('select')).toHaveLength(2)
  })

  it('shows the legacy snapshot badge when the equity source is stale', () => {
    const wrapper = mount(PortfolioCard, {
      props: {
        card: makeCard({
          execution_venue: 'live',
          equity_source: 'portfolio_live_equity_legacy',
        }),
      },
    })
    expect(wrapper.text()).toContain('实盘')
    expect(wrapper.text()).toContain('旧快照')
  })

  it('shows the research provenance badge when the preset links a research job', () => {
    const wrapper = mount(PortfolioCard, {
      props: {
        card: makeCard({
          research: { job_id: 'job-1', job_name: 'csi1000 model research' },
        }),
      },
    })
    expect(wrapper.text()).toContain('研究')
  })

  it('marks invalid research provenance', () => {
    const wrapper = mount(PortfolioCard, {
      props: {
        card: makeCard({
          research: {
            job_id: 'job-1',
            data_quality: { status: 'invalid', label: 'invalid-hfq' },
          },
        }),
      },
    })
    expect(wrapper.text()).toContain('研究无效')
  })

  it('renders friendly card titles and colliding lineage hashes', () => {
    const cards = [
      makeCard({
        strategy_name: 'CSI1000 模型评分 Top20 20日',
        params_hash: 'hash-raw5',
        params_hash_short: 'hash-raw',
        model_id: 'research-csi1000-clean-raw5',
        narrative: { title: 'raw5 实盘主策略（Top20 · 20日）' },
      }),
      makeCard({
        strategy_name: 'CSI1000 模型评分 Top20 20日',
        params_hash: 'hash-same',
        params_hash_short: 'hash-sam',
        model_id: 'sleeve-quality-lowrisk-v2',
        top_n: 20,
        rebalance_days: 20,
        holding_buffer_n: 40,
      }),
      makeCard({
        strategy_name: 'CSI1000 模型评分 Top20 20日',
        params_hash: 'hash-same-a',
        params_hash_short: 'hash-saa',
        model_id: 'sleeve-quality-lowrisk-v2',
        top_n: 20,
        rebalance_days: 20,
      }),
      makeCard({
        strategy_name: 'CSI1000 模型评分 Top20 20日',
        params_hash: 'hash-same-b',
        params_hash_short: 'hash-sab',
        model_id: 'sleeve-quality-lowrisk-v2',
        top_n: 20,
        rebalance_days: 20,
      }),
    ]
    const wrapper = mount(PortfolioBoard, { props: { cards } })
    const titles = wrapper.findAll('.strategy-name').map((node) => node.text())
    expect(titles).toContain('raw5 实盘主策略（Top20 · 20日）')
    expect(titles).toContain('quality-lowrisk-v2 · Top20 · 20日 · 缓冲40')
    expect(titles).toContain('quality-lowrisk-v2 · Top20 · 20日 #hash-saa')
    expect(titles).toContain('quality-lowrisk-v2 · Top20 · 20日 #hash-sab')
  })

  it('shows rebalance countdown and hides it for paused cards', () => {
    const wrapper = mount(PortfolioCard, {
      props: {
        card: makeCard({
          remaining_trading_days: 12,
          next_rebalance_date: '20270105',
        }),
      },
    })
    expect(wrapper.text()).toContain('距调仓')
    expect(wrapper.text()).toContain('还剩 12 个交易日 · 01-05')

    const paused = mount(PortfolioCard, {
      props: {
        card: makeCard({
          paused: true,
          remaining_trading_days: 2,
          next_rebalance_date: '20261221',
        }),
      },
    })
    expect(paused.text()).toContain('距调仓 已暂停')
    expect(paused.text()).not.toContain('还剩 2 个交易日')
  })
})

describe('PortfolioBoard', () => {
  const paper = makeCard()
  const live = makeCard({
    strategy_template_id: 'st-live',
    params_hash: 'hash-live',
    params_hash_short: 'hash-liv',
    strategy_name: '实盘组合',
    execution_venue: 'live',
    latest_plan_status: 'approved',
    paused: true,
  })

  it('sorts live portfolios first and filters by venue and paused state', async () => {
    const wrapper = mount(PortfolioBoard, { props: { cards: [paper, live] } })
    const names = () => wrapper.findAllComponents(PortfolioCard)
      .map((card) => card.props('card').strategy_name)
    // 默认只看活跃（未暂停）：live 是 paused，默认不显示
    expect(names()).toEqual(['演示组合'])

    await wrapper.findAll('button').find((button) => button.text().includes('全部')).trigger('click')
    expect(names()).toEqual(['实盘组合', '演示组合'])

    await wrapper.findAll('button').find((button) => button.text().includes('纸面')).trigger('click')
    expect(names()).toEqual(['演示组合'])

    await wrapper.findAll('button').find((button) => button.text().includes('实盘')).trigger('click')
    expect(names()).toEqual(['实盘组合'])

    await wrapper.findAll('button').find((button) => button.text().includes('已暂停')).trigger('click')
    expect(names()).toEqual(['实盘组合'])
  })

  it('forwards card selection and refresh events', async () => {
    const wrapper = mount(PortfolioBoard, { props: { cards: [paper] } })
    await wrapper.get('.portfolio-card').trigger('click')
    expect(wrapper.emitted('select')?.[0]?.[0]?.strategy_template_id).toBe('st-demo')

    await wrapper.get('.refresh-btn').trigger('click')
    expect(wrapper.emitted('refresh')).toHaveLength(1)
  })
})
