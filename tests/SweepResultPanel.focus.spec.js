import { flushPromises, mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import SweepResultPanel from '../src/components/portfolio/SweepResultPanel.vue'
import { num, pct } from '../src/utils/portfolioResearchView'

function makeRow(index) {
  return {
    combo_key: `combo-${index}`,
    score_variant: 'model_score',
    variant: 'growth_cycle_neutral',
    top_n: index % 2 ? 20 : 10,
    trailing_stop_pct: null,
    cumulative_return: index / 100,
    annualized_return: index / 200,
    max_drawdown: -0.1,
    sharpe: 0.5,
    risk_adjusted_score: index / 100,
    average_exposure: 1,
  }
}

describe('SweepResultPanel focus selected row', () => {
  it('switches to the full table and jumps to the selected row page', async () => {
    const rows = Array.from({ length: 60 }, (_, index) => makeRow(index))
    const selectedRow = rows[55]
    const wrapper = mount(SweepResultPanel, {
      props: {
        resultDetail: { rows, row_count_total: rows.length },
        job: {},
        selectedRow,
        focusSelectedToken: 0,
        pct,
        num,
      },
    })

    await wrapper.setProps({ focusSelectedToken: 1 })
    await flushPromises()

    expect(wrapper.vm.activeTab).toBe('grid')
    expect(wrapper.vm.page).toBe(2)
    expect(wrapper.find('.selected-result-row').exists()).toBe(true)
    wrapper.unmount()
  })
})
