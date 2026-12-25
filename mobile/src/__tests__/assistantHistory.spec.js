import { describe, expect, it } from 'vitest'
import {
  mapConversationDetail,
  normalizeConversationList,
} from '../features/assistant/history.js'

describe('assistant history helpers', () => {
  it('normalizes conversation lists and filters missing ids', () => {
    const rows = normalizeConversationList([
      { id: 'c1', title: '  大盘  ', updated_at: '2026-12-25T10:00:00Z', message_count: '7' },
      { id: 'dsh:abc', title: '', created_at: '2026-12-24T09:00:00Z' },
      { title: 'no id' },
      null,
    ])
    expect(rows).toEqual([
      { id: 'c1', title: '大盘', updated_at: '2026-12-25T10:00:00Z', message_count: 7 },
      { id: 'dsh:abc', title: '新对话', updated_at: '2026-12-24T09:00:00Z', message_count: 0 },
    ])
    expect(normalizeConversationList(null)).toEqual([])
  })

  it('maps loaded messages and drops system / empty rows', () => {
    const mapped = mapConversationDetail(
      {
        id: 'c1',
        title: '复盘',
        messages: [
          { id: 'm1', role: 'user', content: '今天大盘？' },
          { id: 'm2', role: 'system', content: 'secret' },
          { id: 'm3', role: 'assistant', content: '  ' },
          { role: 'assistant', content: '情绪偏弱' },
        ],
      },
      'fallback',
      '兜底标题',
    )
    expect(mapped.id).toBe('c1')
    expect(mapped.title).toBe('复盘')
    expect(mapped.messages).toEqual([
      { id: 'm1', role: 'user', content: '今天大盘？', error: '' },
      { id: 'loaded-1', role: 'assistant', content: '情绪偏弱', error: '' },
    ])
  })

  it('uses fallbacks when detail fields are missing', () => {
    const mapped = mapConversationDetail({}, 'dsh:abc', '历史标题')
    expect(mapped).toEqual({ id: 'dsh:abc', title: '历史标题', messages: [] })
  })
})
