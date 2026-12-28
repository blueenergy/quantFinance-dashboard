import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'

const api = vi.hoisted(() => ({
  getAssistantStatus: vi.fn(),
  provisionAssistant: vi.fn(),
  requestAssistantModule: vi.fn(),
  getAssistantSuggestions: vi.fn(),
  listAssistantConversations: vi.fn(),
  createAssistantConversation: vi.fn(),
  getAssistantActiveConversation: vi.fn(),
  setAssistantActiveConversation: vi.fn(),
  getAssistantConversation: vi.fn(),
  renameAssistantConversation: vi.fn(),
  deleteAssistantConversation: vi.fn(),
  streamAssistantChat: vi.fn(),
}))

vi.mock('../../api/assistant.js', () => api)

import AssistantDrawer from '../AssistantDrawer.vue'

const CONTEXT = { tab: 'stock-workbench', symbol: '600114.SH', name: '东睦股份' }

function mountDrawer() {
  return mount(AssistantDrawer, { props: { context: CONTEXT } })
}

describe('AssistantDrawer', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    api.getAssistantStatus.mockResolvedValue({
      backend: 'dsh',
      supported: true,
      available: true,
      entitled: true,
      initialized: true,
      running: true,
      reason: null,
      message: '',
    })
    api.getAssistantSuggestions.mockResolvedValue({
      suggestions: [
        { id: 's1', text: '用 3 句话总结 东睦股份（600114.SH）最近的变化' },
        { id: 's2', text: '风险在哪？' },
      ],
    })
    api.listAssistantConversations.mockResolvedValue({
      conversations: [
        {
          id: 'c1',
          title: '历史会话一',
          updated_at: '2026-12-22T01:00:00Z',
          message_count: 2,
        },
      ],
    })
    api.getAssistantActiveConversation.mockResolvedValue({
      conversation_id: null,
      stale: false,
    })
    api.setAssistantActiveConversation.mockImplementation(async (id) => ({
      conversation_id: id || null,
    }))
    api.getAssistantConversation.mockResolvedValue({
      id: 'c1',
      title: '历史会话一',
      messages: [
        { id: 'm1', role: 'user', content: '之前的问题' },
        { id: 'm2', role: 'assistant', content: '**之前的回答**' },
      ],
    })
    api.streamAssistantChat.mockImplementation(async ({ onEvent }) => {
      onEvent({ type: 'conv_id', conversation_id: 'new-conv' })
      onEvent({ type: 'msg_id', message_id: 'a1', user_message_id: 'u1' })
      onEvent({ type: 'conv_title', title: '总结一下' })
      onEvent({ type: 'token', content: '你好' })
      onEvent({ type: 'token', content: '！' })
    })
  })

  it('opens drawer, loads contextual suggestions and sends a clicked suggestion', async () => {
    const wrapper = mountDrawer()
    expect(wrapper.find('[data-testid="assistant-drawer"]').exists()).toBe(false)

    await wrapper.find('[data-testid="assistant-launcher"]').trigger('click')
    await flushPromises()

    expect(wrapper.find('[data-testid="assistant-drawer"]').exists()).toBe(true)
    expect(api.getAssistantStatus).toHaveBeenCalledTimes(1)
    expect(api.getAssistantSuggestions).toHaveBeenCalledWith(CONTEXT)
    const suggestions = wrapper.findAll('[data-testid="assistant-suggestion"]')
    expect(suggestions).toHaveLength(2)
    expect(wrapper.text()).toContain('东睦股份')

    await suggestions[0].trigger('click')
    await flushPromises()

    expect(api.streamAssistantChat).toHaveBeenCalledTimes(1)
    const call = api.streamAssistantChat.mock.calls[0][0]
    expect(call.message).toBe('用 3 句话总结 东睦股份（600114.SH）最近的变化')
    expect(call.conversationId).toBeNull()
    expect(call.context).toEqual(CONTEXT)

    const messages = wrapper.findAll('[data-testid="assistant-message"]')
    expect(messages).toHaveLength(2)
    expect(messages[0].text()).toContain('用 3 句话总结')
    expect(messages[1].text()).toContain('你好！')
    expect(wrapper.text()).toContain('总结一下')
  })

  it('lists history conversations and opens one', async () => {
    const wrapper = mountDrawer()
    await wrapper.find('[data-testid="assistant-launcher"]').trigger('click')
    await flushPromises()

    await wrapper.find('[data-testid="assistant-history-toggle"]').trigger('click')
    await flushPromises()
    expect(wrapper.find('[data-testid="assistant-history"]').text()).toContain('历史会话一')

    await wrapper.find('.assistant-history__open').trigger('click')
    await flushPromises()

    expect(api.getAssistantConversation).toHaveBeenCalledWith('c1')
    expect(api.setAssistantActiveConversation).toHaveBeenCalledWith('c1')
    expect(wrapper.find('[data-testid="assistant-history"]').exists()).toBe(false)
    const messages = wrapper.findAll('[data-testid="assistant-message"]')
    expect(messages).toHaveLength(2)
    expect(messages[1].html()).toContain('<strong>之前的回答</strong>')
  })

  it('restores the last active conversation on open without changing it', async () => {
    api.getAssistantActiveConversation.mockResolvedValue({
      conversation_id: 'c1',
      stale: false,
    })
    const wrapper = mountDrawer()
    await wrapper.find('[data-testid="assistant-launcher"]').trigger('click')
    await flushPromises()

    expect(api.getAssistantActiveConversation).toHaveBeenCalledTimes(1)
    expect(api.getAssistantConversation).toHaveBeenCalledWith('c1')
    expect(api.setAssistantActiveConversation).not.toHaveBeenCalled()
    const messages = wrapper.findAll('[data-testid="assistant-message"]')
    expect(messages).toHaveLength(2)
    expect(messages[1].html()).toContain('<strong>之前的回答</strong>')
  })

  it('shows a notice and stays on new chat when the saved conversation is stale', async () => {
    api.getAssistantActiveConversation.mockResolvedValue({
      conversation_id: null,
      stale: true,
    })
    const wrapper = mountDrawer()
    await wrapper.find('[data-testid="assistant-launcher"]').trigger('click')
    await flushPromises()

    expect(api.getAssistantConversation).not.toHaveBeenCalled()
    expect(wrapper.find('[data-testid="assistant-suggestions"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="assistant-error"]').text()).toContain(
      '上次会话已不存在',
    )
  })

  it('clears the saved conversation when restoring returns 404', async () => {
    api.getAssistantActiveConversation.mockResolvedValue({
      conversation_id: 'c1',
      stale: false,
    })
    api.getAssistantConversation.mockRejectedValue(
      Object.assign(new Error('Request failed with status code 404'), {
        response: { status: 404 },
      }),
    )
    const wrapper = mountDrawer()
    await wrapper.find('[data-testid="assistant-launcher"]').trigger('click')
    await flushPromises()

    expect(api.setAssistantActiveConversation).toHaveBeenCalledWith(null)
    expect(wrapper.findAll('[data-testid="assistant-message"]')).toHaveLength(0)
    expect(wrapper.find('[data-testid="assistant-error"]').text()).toContain(
      '上次会话已不存在',
    )
  })

  it('starts a new conversation and clears the message list', async () => {
    const wrapper = mountDrawer()
    await wrapper.find('[data-testid="assistant-launcher"]').trigger('click')
    await flushPromises()

    await wrapper.find('[data-testid="assistant-suggestion"]').trigger('click')
    await flushPromises()
    expect(wrapper.findAll('[data-testid="assistant-message"]')).toHaveLength(2)

    await wrapper.find('[data-testid="assistant-new"]').trigger('click')
    await flushPromises()
    expect(wrapper.findAll('[data-testid="assistant-message"]')).toHaveLength(0)
    expect(wrapper.find('[data-testid="assistant-suggestions"]').exists()).toBe(true)
  })

  it('shows unavailable state, disables sending, and keeps history accessible', async () => {
    api.getAssistantStatus.mockResolvedValue({
      backend: 'dsh',
      supported: false,
      available: false,
      entitled: false,
      initialized: false,
      running: false,
      reason: 'not_entitled',
      message: '当前账号暂未开通 DSH 使用权，暂不支持「问小悟」。',
    })
    const wrapper = mountDrawer()
    await wrapper.find('[data-testid="assistant-launcher"]').trigger('click')
    await flushPromises()

    expect(wrapper.find('[data-testid="assistant-unavailable"]').text()).toContain(
      '暂未开通 DSH',
    )
    expect(wrapper.find('[data-testid="assistant-input"]').attributes('disabled')).toBeDefined()
    const suggestion = wrapper.find('[data-testid="assistant-suggestion"]')
    expect(suggestion.attributes('disabled')).toBeDefined()
    await suggestion.trigger('click')
    await flushPromises()
    expect(api.streamAssistantChat).not.toHaveBeenCalled()

    await wrapper.find('[data-testid="assistant-history-toggle"]').trigger('click')
    await flushPromises()
    expect(wrapper.find('[data-testid="assistant-history"]').text()).toContain('历史会话一')
  })

  it('passes page details to suggestion and chat requests', async () => {
    const context = {
      tab: 'data-catalog',
      symbol: '',
      name: '',
      details: { entry_key: 'finance.stock_kline' },
    }
    const wrapper = mount(AssistantDrawer, { props: { context } })
    await wrapper.find('[data-testid="assistant-launcher"]').trigger('click')
    await flushPromises()

    expect(api.getAssistantSuggestions).toHaveBeenCalledWith(context)
    await wrapper.find('[data-testid="assistant-suggestion"]').trigger('click')
    await flushPromises()
    expect(api.streamAssistantChat.mock.calls[0][0].context).toEqual(context)
  })

  it('uses done.answer when no token events were streamed', async () => {
    api.streamAssistantChat.mockImplementation(async ({ onEvent }) => {
      onEvent({ type: 'conv_id', conversation_id: 'new-conv' })
      onEvent({ type: 'msg_id', message_id: 'a1', user_message_id: 'u1' })
      onEvent({ type: 'done', answer: '最终回答' })
    })
    const wrapper = mountDrawer()
    await wrapper.find('[data-testid="assistant-launcher"]').trigger('click')
    await flushPromises()

    await wrapper.find('[data-testid="assistant-suggestion"]').trigger('click')
    await flushPromises()
    const messages = wrapper.findAll('[data-testid="assistant-message"]')
    expect(messages).toHaveLength(2)
    expect(messages[1].text()).toContain('最终回答')
  })

  it('auto-provisions when status reports workspace_not_initialized', async () => {
    api.getAssistantStatus.mockResolvedValueOnce({
      backend: 'dsh',
      supported: true,
      available: false,
      entitled: true,
      initialized: false,
      running: false,
      reason: 'workspace_not_initialized',
      message: '正在为你准备「问小悟」，请稍候…',
    })
    api.provisionAssistant.mockResolvedValue({
      ok: true,
      status: {
        backend: 'dsh',
        supported: true,
        available: true,
        entitled: true,
        initialized: true,
        running: true,
        reason: null,
        message: '',
      },
    })
    const wrapper = mountDrawer()
    await wrapper.find('[data-testid="assistant-launcher"]').trigger('click')
    await flushPromises()

    expect(api.provisionAssistant).toHaveBeenCalledTimes(1)
    expect(wrapper.find('[data-testid="assistant-unavailable"]').exists()).toBe(false)
  })

  it('offers 申请开通 to a user without access and shows pending after submit', async () => {
    api.getAssistantStatus.mockResolvedValueOnce({
      backend: 'dsh',
      supported: false,
      available: false,
      entitled: false,
      initialized: false,
      running: false,
      reason: 'not_entitled',
      message: '「问小悟」尚未开通。',
      module: { key: 'assistant', granted: false, can_request: true, pending_request: false },
    })
    api.requestAssistantModule.mockResolvedValue({
      success: true,
      message: '已提交「🤖 问小悟」的开通申请',
    })
    const wrapper = mountDrawer()
    await wrapper.find('[data-testid="assistant-launcher"]').trigger('click')
    await flushPromises()

    const btn = wrapper.find('[data-testid="assistant-access-request"]')
    expect(btn.exists()).toBe(true)
    expect(wrapper.text()).not.toContain('DSH')

    await btn.trigger('click')
    await flushPromises()

    expect(api.requestAssistantModule).toHaveBeenCalledTimes(1)
    expect(wrapper.find('[data-testid="assistant-access-pending"]').exists()).toBe(true)
  })

  it('does not offer the request button once a request is already pending', async () => {
    api.getAssistantStatus.mockResolvedValueOnce({
      available: false,
      reason: 'not_entitled',
      message: '「问小悟」尚未开通。',
      module: { key: 'assistant', granted: false, can_request: true, pending_request: true },
    })
    const wrapper = mountDrawer()
    await wrapper.find('[data-testid="assistant-launcher"]').trigger('click')
    await flushPromises()

    expect(wrapper.find('[data-testid="assistant-access-request"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="assistant-access-pending"]').exists()).toBe(true)
  })
})
