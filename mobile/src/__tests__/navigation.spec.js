import { describe, expect, it } from 'vitest'
import { filterVisibleTabs, resolveActiveTabId } from '../utils/navigation.js'

const tabs = [
  { id: 'market', modules: ['market-analysis', 'market-regime'] },
  { id: 'national-team', modules: ['national-team'] },
  { id: 'watchlist', modules: ['watchlist'] },
  { id: 'portfolio', modules: ['securities'] },
  { id: 'assistant' },
  { id: 'me' },
]

describe('mobile tab visibility', () => {
  it('fails open when entitlements are unavailable', () => {
    expect(filterVisibleTabs(tabs, null)).toHaveLength(6)
    expect(filterVisibleTabs(tabs, undefined)).toHaveLength(6)
  })

  it('keeps tabs whose module is granted and tabs without modules', () => {
    const visible = filterVisibleTabs(tabs, ['market-regime', 'watchlist'])
    expect(visible.map((t) => t.id)).toEqual(['market', 'watchlist', 'assistant', 'me'])
  })

  it('hides subscribable tabs for default users', () => {
    const visible = filterVisibleTabs(tabs, ['market-analysis', 'market-regime', 'watchlist'])
    expect(visible.map((t) => t.id)).toEqual(['market', 'watchlist', 'assistant', 'me'])
  })

  it('keeps all tabs for an admin with every module', () => {
    const visible = filterVisibleTabs(tabs, [
      'market-analysis',
      'market-regime',
      'national-team',
      'watchlist',
      'securities',
    ])
    expect(visible.map((t) => t.id)).toEqual([
      'market',
      'national-team',
      'watchlist',
      'portfolio',
      'assistant',
      'me',
    ])
  })

  it('falls back from a stored hidden tab to the first visible tab', () => {
    const visible = filterVisibleTabs(tabs, ['watchlist'])
    expect(resolveActiveTabId(visible, 'national-team')).toBe('watchlist')
    expect(resolveActiveTabId(visible, 'assistant')).toBe('assistant')
    expect(resolveActiveTabId([], 'market')).toBe('market')
  })
})
