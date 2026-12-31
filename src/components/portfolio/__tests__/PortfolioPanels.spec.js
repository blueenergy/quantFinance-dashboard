import { mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import HoldingsTable from '../HoldingsTable.vue'
import HoldingsTableToolbar from '../HoldingsTableToolbar.vue'
import PortfolioIdentityCard from '../PortfolioIdentityCard.vue'
import PortfolioPlanDetailHeader from '../PortfolioPlanDetailHeader.vue'
import PlanOverviewExecuteLink from '../PlanOverviewExecuteLink.vue'
import PortfolioReconcileBanner from '../PortfolioReconcileBanner.vue'

const copyTextToClipboard = vi.fn(async () => true)

vi.mock('../../../utils/clipboard', () => ({
  copyTextToClipboard: (...args) => copyTextToClipboard(...args),
}))

const tableFunctions = {
  effectiveTarget: () => 100,
  manualDelta: () => 0,
  riskRowClass: () => '',
  formatRiskTime: (value) => value,
  halfTargetShares: () => 0,
  signedMoney: (value) => (value == null ? '-' : `${Number(value) >= 0 ? '+' : ''}${value}`),
}

describe('PortfolioReconcileBanner', () => {
  it('renders negative ledger drift without a manual-entry action', async () => {
    const wrapper = mount(PortfolioReconcileBanner, {
      props: {
        reconcileData: {
          account_synced_at: '2026-07-20T01:02:03Z',
          diffs: [{
            symbol: '000001.SZ',
            name: '平安银行',
            ledger_shares: 200,
            account_shares: 100,
            diff: -100,
          }],
        },
      },
    })

    expect(wrapper.text()).toContain('000001.SZ')
    expect(wrapper.text()).toContain('-100')
    expect(wrapper.text()).toContain('系统账本比券商实时持仓多')
    expect(wrapper.text()).not.toContain('补录 miniQMT 手工操作')
    expect(wrapper.findAll('button')).toHaveLength(0)
  })

  it('ignores manual positions above the strategy ledger', () => {
    const wrapper = mount(PortfolioReconcileBanner, {
      props: {
        reconcileData: {
          in_sync: true,
          diffs: [],
          manual_positions: [{
            symbol: '300655.SZ',
            name: '晶瑞电材',
            ledger_shares: 0,
            account_shares: 13000,
            diff: 13000,
          }],
        },
      },
    })

    expect(wrapper.text()).toBe('')
    expect(wrapper.findAll('button')).toHaveLength(0)
  })

  it('raises the lineage-book alarm from lineage_book_diffs', async () => {
    const wrapper = mount(PortfolioReconcileBanner, {
      props: {
        reconcileData: {
          in_sync: true,
          diffs: [],
          lineage_book_in_sync: false,
          lineage_book_diffs: [{
            symbol: '600961.SH',
            name: '株冶集团',
            lineage_shares: 600,
            account_shares: 0,
            diff: -600,
            kind: 'lineage_excess',
          }],
        },
      },
    })

    expect(wrapper.text()).toContain('血缘账本合计与券商持仓不一致')
    expect(wrapper.text()).toContain('600961.SH')
    expect(wrapper.text()).toContain('血缘多计')
    expect(wrapper.text()).not.toContain('补录 miniQMT 手工操作')
  })

  it('shows ledger drift without listing manual positions', async () => {
    const wrapper = mount(PortfolioReconcileBanner, {
      props: {
        reconcileData: {
          in_sync: false,
          diffs: [{
            symbol: '600000.SH',
            name: '浦发银行',
            ledger_shares: 1000,
            account_shares: 0,
            diff: -1000,
          }],
          manual_positions: [{
            symbol: '300655.SZ',
            name: '晶瑞电材',
            ledger_shares: 0,
            account_shares: 13000,
            diff: 13000,
          }],
        },
      },
    })

    expect(wrapper.text()).toContain('系统账本与券商实时持仓不一致')
    expect(wrapper.text()).toContain('600000.SH')
    expect(wrapper.text()).not.toContain('300655.SZ')
    expect(wrapper.text()).not.toContain('手工仓')
  })
})

describe('HoldingsTable', () => {
  const row = {
    symbol: '600000.SH',
    name: '浦发银行',
    shares: 100,
    avg_cost: 10,
    last_price: 11,
    market_value: 1100,
    realized_pnl: 20,
    unrealized_pnl: 100,
  }

  it('renders empty and one-row states', async () => {
    const wrapper = mount(HoldingsTable, {
      props: {
        ...tableFunctions,
        latestHoldingRows: [],
      },
      global: {
        stubs: { AppLink: { template: '<a><slot /></a>' } },
      },
    })

    expect(wrapper.text()).toContain('暂无当前持仓')

    await wrapper.setProps({
      latestHoldingRows: [row],
    })

    expect(wrapper.text()).toContain('600000.SH')
    expect(wrapper.text()).toContain('浦发银行')
    expect(wrapper.text()).toContain('1,100')
    expect(wrapper.find('.pnl-pct').text()).toBe('(+10.00%)')
  })

  it('uses the backend unrealized_pnl_pct when present', async () => {
    const wrapper = mount(HoldingsTable, {
      props: {
        ...tableFunctions,
        latestHoldingRows: [{ ...row, unrealized_pnl_pct: -0.1234 }],
      },
      global: {
        stubs: { AppLink: { template: '<a><slot /></a>' } },
      },
    })
    expect(wrapper.find('.pnl-pct').text()).toBe('(-12.34%)')
  })

  it('emits hover-holding from the code cell only', async () => {
    const wrapper = mount(HoldingsTable, {
      props: {
        ...tableFunctions,
        latestHoldingRows: [row],
      },
      global: {
        stubs: { AppLink: { template: '<a><slot /></a>' } },
      },
    })

    const cells = wrapper.findAll('tbody tr:first-child td')
    // Hovering a non-code cell must not trigger the K-line preview.
    await cells[1].trigger('mouseenter')
    expect(wrapper.emitted('hover-holding')).toBeUndefined()

    await cells[0].trigger('mouseenter')
    expect(wrapper.emitted('hover-holding')).toHaveLength(1)
    expect(wrapper.emitted('hover-holding')[0][0]).toEqual({ symbol: '600000.SH', name: '浦发银行' })

    await cells[0].trigger('mouseleave')
    expect(wrapper.emitted('leave-holding')).toHaveLength(1)
  })

  it('hides target shares and fast actions until edit mode', async () => {
    const wrapper = mount(HoldingsTable, {
      props: {
        ...tableFunctions,
        latestHoldingRows: [row],
      },
      global: {
        stubs: { AppLink: { template: '<a><slot /></a>' } },
      },
    })

    expect(wrapper.text()).not.toContain('目标')
    expect(wrapper.text()).not.toContain('快思考')
    expect(wrapper.find('.target-input').exists()).toBe(false)
    expect(wrapper.find('.fast-btn-swap').exists()).toBe(false)

    await wrapper.setProps({ editMode: true })
    expect(wrapper.text()).toContain('目标')
    expect(wrapper.text()).toContain('快思考')
    expect(wrapper.find('.target-input').exists()).toBe(true)
    expect(wrapper.get('.fast-btn-swap').text()).toBe('换股')
  })
})

describe('HoldingsTableToolbar', () => {
  const baseProps = {
    selectedLatestPlanId: 'plan-1',
    hasHoldings: true,
  }

  it('keeps liquidate in more until edit mode', () => {
    const wrapper = mount(HoldingsTableToolbar, {
      props: {
        ...baseProps,
        isLivePortfolio: true,
      },
    })

    expect(wrapper.text()).toContain('手动调仓')
    expect(wrapper.text()).not.toContain('提交手动调仓')
    expect(wrapper.get('.holdings-more').text()).toContain('实盘一键清仓')
    expect(wrapper.get('.holdings-more').text()).not.toContain('补录 miniQMT 手工操作')
    expect(wrapper.find('.holdings-actions > button.danger').exists()).toBe(false)
  })

  it('shows submit and a pressed toggle in edit mode', async () => {
    const wrapper = mount(HoldingsTableToolbar, {
      props: {
        ...baseProps,
        editMode: false,
        hasManualChanges: true,
      },
    })

    expect(wrapper.get('.holdings-edit-toggle').text()).toBe('手动调仓 · 未提交')
    await wrapper.get('.holdings-edit-toggle').trigger('click')
    expect(wrapper.emitted('update:editMode')[0]).toEqual([true])

    await wrapper.setProps({ editMode: true, hasManualChanges: true })
    expect(wrapper.get('.holdings-edit-toggle').text()).toBe('退出手动调仓')
    expect(wrapper.get('.holdings-edit-toggle').attributes('aria-pressed')).toBe('true')
    expect(wrapper.text()).toContain('提交手动调仓')
  })

  it('emits liquidate from more and closes the menu', async () => {
    const wrapper = mount(HoldingsTableToolbar, {
      props: {
        ...baseProps,
        isLivePortfolio: false,
      },
    })

    const menu = wrapper.get('.holdings-more')
    menu.element.open = true
    await wrapper.get('.holdings-more-menu button.danger').trigger('click')
    expect(wrapper.emitted('open-liquidate')).toHaveLength(1)
    expect(menu.element.open).toBe(false)
    expect(wrapper.text()).toContain('纸面一键清仓')
    expect(wrapper.text()).not.toContain('补录 miniQMT 手工操作')
  })
})

const FULL_HASH = 'abcdef0123456789abcdef0123456789abcdef0123456789abcdef0123456789'

describe('PortfolioIdentityCard', () => {
  beforeEach(() => {
    copyTextToClipboard.mockClear()
  })

  it('renders a compact row without the full params_hash', () => {
    const wrapper = mount(PortfolioIdentityCard, {
      props: {
        portfolio: {
          strategy_name: '成长周期',
          strategy_template_id: 'growth_cycle_active',
          execution_venue: 'live',
          param_summary: 'CSI1000 · Top10 · 40日',
          first_base_date: '2025-01-02',
          last_base_date: '2026-09-08',
          plan_count: 12,
          params_hash: FULL_HASH,
          params_hash_short: 'abcdef01',
        },
      },
    })

    const text = wrapper.text()
    expect(text).toContain('成长周期')
    expect(text).toContain('实盘')
    expect(text).toContain('CSI1000 · Top10 · 40日')
    expect(text).toContain('2025-01-02 → 2026-09-08')
    expect(text).toContain('#abcdef01 复制')
    expect(text).not.toContain('组合标识')
    expect(text).not.toContain(FULL_HASH)
    expect(wrapper.get('.copy-hash').attributes('title')).toBe(FULL_HASH)
  })

  it('uses the narrative title as the header and shows model_id and buffer', () => {
    const wrapper = mount(PortfolioIdentityCard, {
      props: {
        portfolio: {
          strategy_name: 'CSI1000 模型评分 Top50 20日',
          strategy_template_id: 'growth_cycle_index_enhanced',
          model_id: 'sleeve-alpha101-v1',
          execution_venue: 'paper',
          param_summary: 'csi1000 · Top50 · 20d · top_n_buffer',
          top_n: 50,
          rebalance_days: 20,
          holding_buffer_n: 60,
          params_hash: FULL_HASH,
          params_hash_short: 'abcdef01',
          narrative: {
            title: 'alpha101 rank v1｜2/6/12/19/23 rank 合成 · csi1000 Top50·20日·buffer60 · 纸面',
          },
        },
      },
    })

    const text = wrapper.text()
    expect(text).toContain('alpha101 rank v1')
    expect(text).toContain('模型 sleeve-alpha101-v1')
    expect(text).toContain('缓冲60')
    expect(text).not.toContain('CSI1000 模型评分 Top50 20日')
  })

  it('falls back to the model-derived display name when there is no narrative', () => {
    const wrapper = mount(PortfolioIdentityCard, {
      props: {
        portfolio: {
          strategy_name: 'CSI1000 模型评分 Top50 20日',
          strategy_template_id: 'growth_cycle_index_enhanced',
          model_id: 'sleeve-alpha101-v1',
          execution_venue: 'paper',
          top_n: 50,
          rebalance_days: 20,
          holding_buffer_n: 60,
          params_hash: FULL_HASH,
          params_hash_short: 'abcdef01',
        },
      },
    })

    const text = wrapper.text()
    expect(text).toContain('alpha101-v1 · Top50 · 20日 · 缓冲60')
    expect(text).not.toContain('CSI1000 模型评分 Top50 20日')
  })

  it('keeps paper snapshot on a secondary line and copies the full hash', async () => {
    const wrapper = mount(PortfolioIdentityCard, {
      props: {
        portfolio: {
          strategy_name: '纸面组合',
          execution_venue: 'paper',
          paper_snapshot_date: '2026-09-07',
          paper_holding_count: 8,
          paper_equity: 123456,
          paper_execution_mode: 'auto_shadow',
          params_hash: FULL_HASH,
          params_hash_short: 'abcdef01',
        },
      },
    })

    expect(wrapper.text()).toContain('纸面')
    expect(wrapper.text()).toContain('快照 2026-09-07')
    expect(wrapper.text()).toContain('持仓 8 只')
    expect(wrapper.text()).toContain('自动跟跑')
    expect(wrapper.text()).not.toContain(FULL_HASH)

    await wrapper.get('.copy-hash').trigger('click')
    expect(copyTextToClipboard).toHaveBeenCalledWith(FULL_HASH)
  })

  it('keeps the paused resume banner', async () => {
    const wrapper = mount(PortfolioIdentityCard, {
      props: {
        portfolio: {
          strategy_name: '已暂停组合',
          execution_venue: 'live',
          paused: true,
          params_hash: 'hash-1',
          params_hash_short: 'hash-1',
        },
      },
    })

    expect(wrapper.text()).toContain('已暂停')
    expect(wrapper.text()).toContain('该组合已暂停自动调仓')
    await wrapper.get('.paused-banner button').trigger('click')
    expect(wrapper.emitted('resume-lineage')).toHaveLength(1)
  })

  it('renders a linked research backtest summary', () => {
    const wrapper = mount(PortfolioIdentityCard, {
      props: {
        portfolio: {
          strategy_name: '研究组合',
          execution_venue: 'live',
          params_hash: 'hash-1',
          params_hash_short: 'hash-1',
          research: {
            job_id: 'job-1',
            result_id: 'result-1',
            job_name: 'csi1000 model research',
            preset_status: 'draft',
            job_status: 'completed',
            evaluation_protocol: 'oos_holdout',
            start_date: '20230101',
            end_date: '20261108',
            job_missing: false,
            metrics: {
              cumulative_return: 0.3684,
              annualized_return: 0.0907,
              max_drawdown: -0.1859,
              sharpe: 0.5431,
              index_excess_cumulative_return: 0.4108,
            },
          },
        },
      },
    })

    const line = wrapper.get('.backtest-line')
    expect(line.text()).toContain('回测')
    expect(line.text()).toContain('2023-01-01 → 2026-11-08')
    expect(line.text()).toContain('+36.84%')
    expect(line.text()).toContain('-18.59%')
    expect(line.text()).toContain('指数超额')
    expect(line.text()).toContain('预设 草稿')
    expect(line.text()).toContain('任务 已完成')
    expect(line.text()).toContain('协议 样本外')
    expect(wrapper.get('a.bt-link').attributes('href'))
      .toBe('/?tab=portfolio-research&job_id=job-1&result_id=result-1&row_metric=0.3684')
  })

  it('marks invalid research data', () => {
    const wrapper = mount(PortfolioIdentityCard, {
      props: {
        portfolio: {
          strategy_name: 'invalid research',
          execution_venue: 'live',
          params_hash: 'hash-1',
          params_hash_short: 'hash-1',
          research: {
            job_id: 'job-1',
            data_quality: { status: 'invalid', label: 'invalid-hfq' },
            metrics: { cumulative_return: 1.75 },
          },
        },
      },
    })
    expect(wrapper.text()).toContain('研究数据无效')
    expect(wrapper.text()).toContain('invalid-hfq')
  })

  it('hides the research line when the portfolio has no research record', () => {
    const wrapper = mount(PortfolioIdentityCard, {
      props: {
        portfolio: {
          strategy_name: '种子组合',
          execution_venue: 'live',
          params_hash: 'hash-2',
          params_hash_short: 'hash-2',
        },
      },
    })

    expect(wrapper.find('.backtest-line').exists()).toBe(false)
  })

  it('shows expired research metrics without a dead link', () => {
    const wrapper = mount(PortfolioIdentityCard, {
      props: {
        portfolio: {
          strategy_name: '已删除报告组合',
          execution_venue: 'live',
          params_hash: 'hash-3',
          params_hash_short: 'hash-3',
          research: {
            job_id: null,
            job_missing: true,
            start_date: '20240101',
            end_date: '20250101',
            metrics: { cumulative_return: 0.5 },
          },
        },
      },
    })

    expect(wrapper.get('.backtest-line').text()).toContain('+50.00%')
    expect(wrapper.find('a.bt-link').exists()).toBe(false)
    expect(wrapper.get('.backtest-line').text()).toContain('回测报告已删除')
  })
})

describe('PortfolioPlanDetailHeader', () => {
  it('links to the overview lineage for the selected plan', () => {
    const wrapper = mount(PortfolioPlanDetailHeader, {
      props: {
        detail: {
          plan: {
            plan_id: 'plan-1',
            strategy_template_id: 'alpha',
            params_hash: 'hash-a',
            base_date: '2026-09-01',
            status: 'approved',
          },
        },
        displayTitle: () => 'Alpha',
      },
    })

    const link = wrapper.get('a.app-link')
    expect(link.text()).toContain('在总览打开')
    expect(link.attributes('href')).toBe(
      '/?tab=portfolio-overview&strategy=alpha&params_hash=hash-a&plan_id=plan-1',
    )
  })

  it('hides the overview link when the plan has no lineage key', () => {
    const wrapper = mount(PortfolioPlanDetailHeader, {
      props: {
        detail: {
          plan: {
            plan_id: 'plan-1',
            base_date: '2026-09-01',
            status: 'approved',
          },
        },
        displayTitle: () => 'Alpha',
      },
    })

    expect(wrapper.find('a.app-link').exists()).toBe(false)
  })
})

describe('PlanOverviewExecuteLink', () => {
  it('links approved plans to the overview workbench', () => {
    const wrapper = mount(PlanOverviewExecuteLink, {
      props: {
        plan: {
          plan_id: 'plan-1',
          strategy_template_id: 'alpha',
          params_hash: 'hash-a',
          status: 'approved',
        },
      },
    })

    const link = wrapper.get('a.app-link')
    expect(link.text()).toContain('去总览执行')
    expect(link.attributes('href')).toBe(
      '/?tab=portfolio-overview&strategy=alpha&params_hash=hash-a&plan_id=plan-1',
    )
  })

  it('hides the execute link until the plan is approved with a lineage key', () => {
    const pending = mount(PlanOverviewExecuteLink, {
      props: {
        plan: {
          plan_id: 'plan-1',
          strategy_template_id: 'alpha',
          params_hash: 'hash-a',
          status: 'needs_review',
        },
      },
    })
    expect(pending.find('a.app-link').exists()).toBe(false)

    const missingKey = mount(PlanOverviewExecuteLink, {
      props: {
        plan: {
          plan_id: 'plan-1',
          status: 'approved',
        },
      },
    })
    expect(missingKey.find('a.app-link').exists()).toBe(false)
  })
})
