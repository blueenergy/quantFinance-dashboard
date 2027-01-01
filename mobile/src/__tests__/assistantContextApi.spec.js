import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fetchAssistantSuggestions, streamAssistantChat } from '../api.js'

function jsonResponse(body, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
    text: async () => JSON.stringify(body),
  }
}

function stubFetch(handler) {
  const calls = []
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url, options = {}) => {
      calls.push({
        url: String(url),
        method: options.method || 'GET',
        body: options.body ? JSON.parse(options.body) : null,
      })
      return handler(String(url), options)
    }),
  )
  return calls
}

describe('mobile assistant context transport', () => {
  beforeEach(() => {
    localStorage.clear()
    localStorage.setItem('access_token', 'token-1')
    vi.unstubAllGlobals()
  })

  it('requests suggestions with the current page context', async () => {
    const calls = stubFetch(() =>
      jsonResponse({ suggestions: [{ id: 'a', text: 'A' }] }),
    )

    await fetchAssistantSuggestions({
      tab: 'stock-workbench',
      symbol: '600114',
      name: '东睦股份',
      details: { foo: 'bar' },
      page: 'stock',
      label: '个股',
    })

    expect(calls).toHaveLength(1)
    expect(calls[0].method).toBe('GET')
    const url = new URL(calls[0].url, 'http://localhost')
    expect(url.pathname).toBe('/api/assistant/suggestions')
    expect(Object.fromEntries(url.searchParams)).toEqual({
      tab: 'stock-workbench',
      symbol: '600114',
      name: '东睦股份',
      details: '{"foo":"bar"}',
    })
  })

  it('sends a normalized page context with the chat stream', async () => {
    const calls = stubFetch(() => ({
      ok: true,
      status: 200,
      text: async () =>
        'data: {"type":"done","answer":"ok"}\n\ndata: [DONE]\n\n',
    }))
    const events = []

    await streamAssistantChat({
      message: '总结一下',
      context: {
        page: 'stock',
        tab: 'stock-workbench',
        symbol: '600114',
        name: '东睦股份',
        details: {},
        label: '个股',
      },
      onEvent: (event) => events.push(event),
    })

    expect(events).toContainEqual({ type: 'done', answer: 'ok' })
    expect(calls[0].body.context).toEqual({
      tab: 'stock-workbench',
      symbol: '600114',
      name: '东睦股份',
    })
  })

  it('omits context when the page has no assistant profile values', async () => {
    const calls = stubFetch(() => ({
      ok: true,
      status: 200,
      text: async () => 'data: [DONE]\n\n',
    }))

    await streamAssistantChat({
      message: '你好',
      context: { page: 'unknown', tab: '', symbol: '', name: '', details: {} },
      onEvent: () => {},
    })

    expect(calls[0].body.context).toBeNull()
  })
})
