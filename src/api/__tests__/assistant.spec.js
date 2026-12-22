import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const request = vi.hoisted(() => vi.fn())

vi.mock('../../utils/request', () => ({ default: request }))

import { getAssistantSuggestions, streamAssistantChat } from '../assistant.js'

describe('assistant API page context details', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    request.mockResolvedValue({})
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('serializes suggestion details as a JSON query parameter', async () => {
    await getAssistantSuggestions({
      tab: 'data-catalog',
      symbol: '',
      name: '',
      details: { entry_key: 'finance.stock_kline' },
    })
    expect(request).toHaveBeenCalledWith({
      url: '/assistant/suggestions',
      method: 'get',
      params: {
        tab: 'data-catalog',
        details: '{"entry_key":"finance.stock_kline"}',
      },
    })
  })

  it('includes details in the stream request context', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      body: null,
      text: async () => 'data: {"type":"done","answer":"ok"}\n\n',
    })
    vi.stubGlobal('fetch', fetchMock)
    const events = []
    await streamAssistantChat({
      message: '解释这个数据集',
      context: {
        tab: 'data-catalog',
        symbol: '',
        name: '',
        details: { entry_key: 'finance.stock_kline' },
      },
      onEvent: (event) => events.push(event),
    })
    const body = JSON.parse(fetchMock.mock.calls[0][1].body)
    expect(body.context).toEqual({
      tab: 'data-catalog',
      symbol: '',
      name: '',
      details: { entry_key: 'finance.stock_kline' },
    })
    expect(events).toContainEqual({ type: 'done', answer: 'ok' })
  })
})
