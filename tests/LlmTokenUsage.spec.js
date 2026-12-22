import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'

const requestMock = vi.hoisted(() => vi.fn())

vi.mock('../src/utils/request', () => ({
  default: requestMock,
}))

import LlmTokenUsage from '../src/components/LlmTokenUsage.vue'

const payload = {
  summary: {
    total_tokens: 3330,
    prompt_tokens: 1110,
    completion_tokens: 2220,
    calls: 16,
    tasks: 13,
    active_users: 1,
    period_days: 30,
    start_date: '2026-11-22',
    end_date: '2026-12-22',
    generated_at: '2026-12-22 12:00:00',
  },
  rows: [
    {
      username: 'system',
      user_id: null,
      tasks: 10,
      calls: 12,
      prompt_tokens: 1000,
      completion_tokens: 2000,
      total_tokens: 3000,
      share_pct: 90.09,
      last_used_at: '2026-12-20 08:00:00',
      accounts: [],
    },
    {
      username: 'blue_energy',
      user_id: '6a563b1b433b707247eca2d0',
      tasks: 3,
      calls: 4,
      prompt_tokens: 110,
      completion_tokens: 220,
      total_tokens: 330,
      share_pct: 9.91,
      last_used_at: '2026-12-22 09:00:00',
      accounts: [
        {
          provider: 'deepseek',
          model: 'deepseek-v4-flash',
          credential_source: 'platform_default',
          credential_owner: 'shuyolin',
          tasks: 2,
          calls: 3,
          prompt_tokens: 100,
          completion_tokens: 200,
          total_tokens: 300,
        },
        {
          provider: '七牛云',
          model: 'deepseek/deepseek-v4.1-flash-1214',
          credential_source: 'user_active_config',
          credential_owner: 'blue_energy',
          tasks: 1,
          calls: 1,
          prompt_tokens: 10,
          completion_tokens: 20,
          total_tokens: 30,
        },
      ],
    },
  ],
  note: '仅统计 finance.analysis_tasks.llm_audit 已记录的调用。',
}

describe('LlmTokenUsage', () => {
  beforeEach(() => {
    requestMock.mockReset()
    requestMock.mockResolvedValue({ success: true, data: payload })
  })

  it('loads default 30-day usage and renders summary + user rows', async () => {
    const wrapper = mount(LlmTokenUsage)
    await flushPromises()

    expect(requestMock).toHaveBeenCalledWith({
      method: 'get',
      url: '/admin/llm-token-usage',
      params: { days: 30 },
    })
    expect(wrapper.text()).toContain('3,330')
    expect(wrapper.text()).toContain('系统任务')
    expect(wrapper.text()).toContain('blue_energy')
    expect(wrapper.text()).toContain('90.1%')
    expect(wrapper.findAll('tbody tr.data-row')).toHaveLength(2)
  })

  it('reloads when switching period and expands account details on row click', async () => {
    const wrapper = mount(LlmTokenUsage)
    await flushPromises()

    const sevenDayBtn = wrapper.findAll('button.range-btn').find((b) => b.text() === '近7天')
    await sevenDayBtn.trigger('click')
    await flushPromises()
    expect(requestMock).toHaveBeenLastCalledWith({
      method: 'get',
      url: '/admin/llm-token-usage',
      params: { days: 7 },
    })

    const blueRow = wrapper.findAll('tr.data-row')[1]
    await blueRow.trigger('click')
    expect(wrapper.find('tr.detail-row').exists()).toBe(true)
    expect(wrapper.text()).toContain('deepseek-v4-flash')
    expect(wrapper.text()).toContain('平台默认')
    expect(wrapper.text()).toContain('用户当前配置')
  })

  it('shows error message when request fails', async () => {
    requestMock.mockRejectedValue(new Error('boom'))
    const wrapper = mount(LlmTokenUsage)
    await flushPromises()
    expect(wrapper.find('.error-box').text()).toContain('boom')
  })
})
