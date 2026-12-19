import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import ModelPeriodicTasksPanel from '../ModelPeriodicTasksPanel.vue'

const profiles = [
  {
    profile_id: 'csi1000-wf-raw5-defensive-20d',
    model_id: 'wf-csi1000-raw5-defensive-20d',
    enabled: true,
    execution_mode: 'walk_forward_refit',
    run_slots: ['early', 'full'],
    last_run: {
      job_id: 'r1',
      status: 'completed',
      trade_date: '20261218',
      started_at: '2026-12-18T10:40:00Z',
      completed_at: '2026-12-18T10:50:00Z',
    },
  },
  {
    profile_id: 'csi1000-live-raw5',
    model_id: 'research-csi1000-clean-raw5',
    enabled: true,
    execution_mode: 'artifact_inference',
    run_slots: ['early', 'full'],
    last_run: null,
  },
  {
    profile_id: 'hs300-20d-ridge',
    model_id: 'promo-hs300-b7618410',
    enabled: false,
    execution_mode: 'full_sample_refit',
    run_slots: ['full'],
    last_run: {
      job_id: 'r2',
      status: 'failed',
      trade_date: '20261218',
      started_at: '2026-12-18T14:19:00Z',
      error_message: 'boom',
    },
  },
]

const schedules = [
  {
    schedule_id: 'csi1000-clean-raw5-quarterly',
    family_id: 'csi1000-clean-raw5',
    cadence: 'quarterly',
    enabled: true,
    next_run_date: '20270104',
    last_run_date: '20261001',
    last_job_status: 'completed',
  },
  {
    schedule_id: 'csi1000-clean-raw5-monthly',
    family_id: 'csi1000-clean-raw5',
    cadence: 'monthly',
    enabled: false,
    next_run_date: '20261201',
    last_skipped: 'model_id already exists',
  },
]

function mountPanel(overrides = {}) {
  return mount(ModelPeriodicTasksPanel, {
    props: {
      profiles,
      schedules,
      loading: false,
      errorMessage: '',
      ...overrides,
    },
  })
}

describe('ModelPeriodicTasksPanel', () => {
  it('renders daily shadow profiles with execution type and schedule window', () => {
    const wrapper = mountPanel()
    const text = wrapper.text()
    expect(text).toContain('周期训练')
    expect(text).toContain('只读')
    expect(text).toContain('2 / 3')
    expect(text).toContain('wf-csi1000-raw5-defensive-20d')
    expect(text).toContain('walk-forward 重训')
    expect(text).toContain('仅推理')
    expect(text).toContain('全样本重训')
    expect(text).toContain('早批 18:40 + 晚批 22:10')
    expect(text).toContain('晚批 22:10')
    expect(text).toContain('enabled')
    expect(text).toContain('disabled')
    expect(text).toContain('completed')
    expect(text).toContain('failed')
    expect(text).toContain('boom')
  })

  it('renders retrain schedules with cadence and next run date', () => {
    const wrapper = mountPanel()
    const text = wrapper.text()
    expect(text).toContain('月度 / 季度重训计划')
    expect(text).toContain('csi1000-clean-raw5-quarterly')
    expect(text).toContain('每季')
    expect(text).toContain('每月')
    expect(text).toContain('20270104')
    expect(text).toContain('model_id already exists')
  })

  it('shows empty states when no profiles or schedules', () => {
    const wrapper = mountPanel({ profiles: [], schedules: [] })
    expect(wrapper.text()).toContain('暂无 shadow profile')
    expect(wrapper.text()).toContain('暂无周期重训计划')
  })

  it('shows the error message and emits refresh', async () => {
    const wrapper = mountPanel({ profiles: [], schedules: [], errorMessage: '加载失败' })
    expect(wrapper.text()).toContain('加载失败')
    await wrapper.find('button').trigger('click')
    expect(wrapper.emitted('refresh')).toBeTruthy()
  })
})
