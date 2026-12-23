import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  askKb,
  compareKbDocuments,
  listKbDocuments,
  searchKb,
  uploadKbDocument,
} from './kb'

const requestMock = vi.fn()

vi.mock('../utils/request', () => ({
  default: (...args) => requestMock(...args),
}))

describe('kb API', () => {
  afterEach(() => {
    requestMock.mockReset()
  })

  it('drops empty filters and sends top_k as a number', async () => {
    requestMock.mockResolvedValue({ success: true })
    await askKb({
      query: '2025营收',
      filters: { ticker: '600519', doc_type: '  ', report_period: '' },
      top_k: '15',
      rerank: false,
    })
    const config = requestMock.mock.calls[0][0]
    expect(config.url).toBe('/kb/qa')
    expect(config.method).toBe('post')
    expect(config.timeout).toBe(60000)
    expect(config.data).toEqual({
      query: '2025营收',
      filters: { ticker: '600519' },
      top_k: 15,
      rerank: false,
    })
  })

  it('search does not require top_k or rerank', async () => {
    requestMock.mockResolvedValue({ success: true })
    await searchKb({ query: '现金流', filters: {} })
    const config = requestMock.mock.calls[0][0]
    expect(config.url).toBe('/kb/search')
    expect(config.data).toEqual({ query: '现金流', filters: {} })
  })

  it('lists documents with compact query params', async () => {
    requestMock.mockResolvedValue({ success: true, items: [] })
    await listKbDocuments({ ticker: '600519', source: '', limit: 20, offset: 0 })
    const config = requestMock.mock.calls[0][0]
    expect(config.url).toBe('/kb/documents')
    expect(config.method).toBe('get')
    expect(config.params).toEqual({ ticker: '600519', limit: 20, offset: 0 })
  })

  it('uploads FormData with an extended timeout', async () => {
    requestMock.mockResolvedValue({ success: true })
    const form = new FormData()
    form.append('title', '测试')
    await uploadKbDocument(form)
    const config = requestMock.mock.calls[0][0]
    expect(config.url).toBe('/kb/documents')
    expect(config.method).toBe('post')
    expect(config.data).toBe(form)
    expect(config.timeout).toBe(180000)
  })

  it('uses a long timeout for compare', async () => {
    requestMock.mockResolvedValue({ success: true })
    await compareKbDocuments({ left_doc_ids: ['A'], right_doc_ids: ['B'] })
    const config = requestMock.mock.calls[0][0]
    expect(config.url).toBe('/kb/compare')
    expect(config.timeout).toBe(120000)
    expect(config.data).toEqual({ left_doc_ids: ['A'], right_doc_ids: ['B'] })
  })
})
