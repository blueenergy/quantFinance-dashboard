import { describe, expect, it } from 'vitest'
import { parseSseLine, splitSseBuffer } from '../assistantSse.js'

describe('assistantSse', () => {
  it('parses json data lines and done marker', () => {
    expect(parseSseLine('data: {"type":"token","content":"hi"}')).toEqual({
      type: 'token',
      content: 'hi',
    })
    expect(parseSseLine('data: [DONE]')).toEqual({ type: '_done' })
    expect(parseSseLine(': keepalive')).toBeNull()
    expect(parseSseLine('data: not-json')).toBeNull()
  })

  it('splits complete lines and keeps trailing partial line', () => {
    const { lines, rest } = splitSseBuffer('data: one\r\ndata: two\npartial')
    expect(lines).toEqual(['data: one', 'data: two'])
    expect(rest).toBe('partial')
  })
})
