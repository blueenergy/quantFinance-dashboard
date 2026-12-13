import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import ResearchRecommendationCard from '../ResearchRecommendationCard.vue'

function makeRecommendation(overrides = {}) {
  return {
    status: 'recommended',
    deployable: true,
    score: 87.1,
    verdict_reasons: [],
    warnings: [],
    group: {
      size: 3,
      annualized_excess_median: 0.0674,
      ir_median: 0.4,
      mdd_median: -0.1339,
      positive_ratio: 1,
    },
    row: {
      combo_key: 'combo-1',
      top_n: 10,
      rebalance_interval_days: 40,
      variant: 'growth_cycle_neutral',
      regime_mode: 'bull_g60_else_cash',
      trailing_stop_pct: null,
      max_industry_weight: 0.3,
      index_excess_cumulative_return: 0.443,
    },
    ...overrides,
  }
}

describe('ResearchRecommendationCard', () => {
  it('shows the recommended combo and emits the selected row', async () => {
    const recommendation = makeRecommendation()
    const wrapper = mount(ResearchRecommendationCard, { props: { recommendation } })

    expect(wrapper.text()).toContain('推荐组合')
    expect(wrapper.text()).toContain('Top10')
    expect(wrapper.text()).toContain('40 日调仓')
    expect(wrapper.text()).toContain('bull 满仓')
    expect(wrapper.text()).toContain('可部署候选')
    expect(wrapper.text()).toContain('簇中位年化超额')
    expect(wrapper.text()).toContain('87.1')

    await wrapper.get('.rec-use').trigger('click')
    expect(wrapper.emitted('select')?.[0]?.[0]).toEqual(recommendation.row)
  })

  it('marks a non-deployable recommendation as observation-only', () => {
    const wrapper = mount(ResearchRecommendationCard, {
      props: {
        recommendation: makeRecommendation({
          deployable: false,
          verdict_reasons: ['任务未声明样本外/走查', '簇中位 IR < 0.3'],
          group: { ...makeRecommendation().group, ir_median: 0.15 },
        }),
      },
    })
    expect(wrapper.text()).toContain('仅观察')
    expect(wrapper.text()).toContain('任务未声明样本外/走查')
    expect(wrapper.text()).toContain('簇中位 IR < 0.3')
  })

  it('blocks invalid data', () => {
    const wrapper = mount(ResearchRecommendationCard, {
      props: {
        recommendation: {
          status: 'blocked',
          reason: '数据无效（invalid-hfq），不能推荐',
          row: null,
          group: null,
          warnings: [],
        },
      },
    })
    expect(wrapper.text()).toContain('数据无效')
    expect(wrapper.text()).toContain('不能推荐')
  })

  it('shows loading and error states', () => {
    const loading = mount(ResearchRecommendationCard, { props: { loading: true } })
    expect(loading.text()).toContain('正在计算推荐组合')
    const failed = mount(ResearchRecommendationCard, { props: { error: 'boom' } })
    expect(failed.text()).toContain('boom')
  })
})
