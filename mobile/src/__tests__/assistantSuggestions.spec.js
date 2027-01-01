import { beforeEach, describe, expect, it, vi } from 'vitest'

const { fetchAssistantSuggestions } = vi.hoisted(() => ({
  fetchAssistantSuggestions: vi.fn(),
}))

vi.mock('../api.js', () => ({ fetchAssistantSuggestions }))

import {
  clearAssistantSuggestionCache,
  loadAssistantSuggestions,
  loadAssistantSuggestionsWithFallback,
  toSuggestionItems,
} from '../features/assistant/suggestions.js'

describe('assistant suggestion loading', () => {
  beforeEach(() => {
    fetchAssistantSuggestions.mockReset()
    clearAssistantSuggestionCache()
  })

  it('normalizes payloads and drops empty / surplus rows', () => {
    expect(
      toSuggestionItems({
        suggestions: [
          { id: 'a', text: '  第一条  ' },
          { text: '' },
          null,
          { id: 'b', text: 'x' },
          { id: 'c', text: 'y' },
          { id: 'd', text: 'z' },
          { id: 'e', text: 'drop' },
        ],
      }),
    ).toEqual([
      { id: 'a', text: '第一条' },
      { id: 'b', text: 'x' },
      { id: 'c', text: 'y' },
      { id: 'd', text: 'z' },
    ])
    expect(toSuggestionItems(null)).toEqual([])
  })

  it('sends the allow-listed context and caches per page', async () => {
    fetchAssistantSuggestions.mockResolvedValue({
      suggestions: [{ id: 'stock-1', text: '总结东睦股份' }],
    })
    const ctx = {
      tab: 'stock-workbench',
      symbol: '600114',
      name: '东睦股份',
      details: { foo: 'bar' },
    }
    const [first, second] = await Promise.all([
      loadAssistantSuggestions(ctx),
      loadAssistantSuggestions(ctx),
    ])
    expect(fetchAssistantSuggestions).toHaveBeenCalledTimes(1)
    expect(fetchAssistantSuggestions).toHaveBeenCalledWith({
      tab: 'stock-workbench',
      symbol: '600114',
      name: '东睦股份',
      details: '{"foo":"bar"}',
    })
    expect(first).toEqual(second)
    expect(first).toEqual([{ id: 'stock-1', text: '总结东睦股份' }])

    await loadAssistantSuggestions(ctx)
    expect(fetchAssistantSuggestions).toHaveBeenCalledTimes(1)

    await loadAssistantSuggestions({ ...ctx, symbol: '000001' })
    expect(fetchAssistantSuggestions).toHaveBeenCalledTimes(2)
  })

  it('refetches when forced and still notifies subscribers', async () => {
    fetchAssistantSuggestions
      .mockResolvedValueOnce({ suggestions: [{ id: 'a', text: 'A' }] })
      .mockResolvedValueOnce({ suggestions: [{ id: 'b', text: 'B' }] })
    expect(await loadAssistantSuggestions({ tab: 'watchlist' })).toEqual([
      { id: 'a', text: 'A' },
    ])
    expect(
      await loadAssistantSuggestions({ tab: 'watchlist' }, { force: true }),
    ).toEqual([{ id: 'b', text: 'B' }])
    expect(fetchAssistantSuggestions).toHaveBeenCalledTimes(2)
  })

  it('falls back to local questions when the API fails or returns nothing', async () => {
    fetchAssistantSuggestions.mockRejectedValueOnce(new Error('offline'))
    const failed = await loadAssistantSuggestionsWithFallback({ tab: 'watchlist' })
    expect(failed.fallback).toBe(true)
    expect(failed.items[0].text).toContain('大盘')

    fetchAssistantSuggestions.mockResolvedValueOnce({ suggestions: [] })
    const empty = await loadAssistantSuggestionsWithFallback({
      tab: 'stock-workbench',
      symbol: '600114',
    })
    expect(empty.fallback).toBe(true)
    expect(empty.items[0].text).toContain('600114')
  })
})
