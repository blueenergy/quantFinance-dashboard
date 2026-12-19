import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import ModelShadowRunsPanel from '../ModelShadowRunsPanel.vue'

const runs = [
  {
    job_id: 'run-running',
    kind: 'daily_shadow_batch',
    status: 'running',
    model_id: 'wf-csi1000-raw5-defensive-20d',
    profile_id: 'csi1000-wf-raw5-defensive-20d',
    trade_date: '20261219',
    train_mode: 'walk_forward_expanding',
    train_end: '20261120',
    n_train_dates: 2868,
    n_predictions: 1000,
    trigger: 'cron_once',
    started_at: '2026-12-19T10:40:00Z',
  },
  {
    job_id: 'run-failed',
    kind: 'daily_shadow_batch',
    status: 'failed',
    model_id: 'promo-hs300-b7618410',
    profile_id: 'hs300-20d-ridge',
    trade_date: '20261218',
    train_mode: 'full_sample',
    train_end: '20261218',
    n_train_dates: 2867,
    n_predictions: 300,
    trigger: 'cron_once',
    started_at: '2026-12-18T14:19:00Z',
    completed_at: '2026-12-18T14:20:00Z',
    error_message: 'boom',
  },
]

function mountPanel(overrides = {}) {
  return mount(ModelShadowRunsPanel, {
    props: {
      runs,
      modelOptions: ['promo-hs300-b7618410', 'wf-csi1000-raw5-defensive-20d'],
      loading: false,
      errorMessage: '',
      modelFilter: '',
      statusFilter: '',
      nowMs: Date.parse('2026-12-19T10:45:00Z'),
      ...overrides,
    },
  })
}

describe('ModelShadowRunsPanel', () => {
  it('renders shadow run rows with walk-forward provenance and errors', () => {
    const wrapper = mountPanel()
    const text = wrapper.text()
    expect(text).toContain('每日重训')
    expect(text).toContain('wf-csi1000-raw5-defensive-20d')
    expect(text).toContain('walk_forward_expanding')
    expect(text).toContain('2868')
    expect(text).toContain('running')
    expect(text).toContain('boom')
    expect(text).toContain('failed')
  })

  it('emits model and status filter updates', async () => {
    const wrapper = mountPanel()
    const selects = wrapper.findAll('select')
    await selects[0].setValue('wf-csi1000-raw5-defensive-20d')
    await selects[1].setValue('failed')
    expect(wrapper.emitted('update:modelFilter')).toEqual([['wf-csi1000-raw5-defensive-20d']])
    expect(wrapper.emitted('update:statusFilter')).toEqual([['failed']])
  })

  it('shows the empty state when no runs', () => {
    const wrapper = mountPanel({ runs: [] })
    expect(wrapper.text()).toContain('暂无 shadow 运行记录')
  })

  it('shows the error message when the API fails', () => {
    const wrapper = mountPanel({ runs: [], loading: false, errorMessage: '加载失败' })
    expect(wrapper.text()).toContain('加载失败')
  })
})
