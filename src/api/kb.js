import request from '../utils/request'

const KB_QA_TIMEOUT = 60000
const KB_COMPARE_TIMEOUT = 120000
const KB_UPLOAD_TIMEOUT = 180000

function compact(obj = {}) {
  const out = {}
  for (const [key, value] of Object.entries(obj)) {
    if (value === undefined || value === null) continue
    if (typeof value === 'string' && value.trim() === '') continue
    out[key] = typeof value === 'string' ? value.trim() : value
  }
  return out
}

export function searchKb({ query, filters = {}, top_k, rerank } = {}) {
  const payload = { query, filters: compact(filters) }
  if (top_k !== undefined && top_k !== null && top_k !== '') payload.top_k = Number(top_k)
  if (rerank !== undefined && rerank !== null) payload.rerank = rerank
  return request({ url: '/kb/search', method: 'post', data: payload, timeout: KB_QA_TIMEOUT })
}

export function askKb({ query, filters = {}, top_k, rerank } = {}) {
  const payload = { query, filters: compact(filters) }
  if (top_k !== undefined && top_k !== null && top_k !== '') payload.top_k = Number(top_k)
  if (rerank !== undefined && rerank !== null) payload.rerank = rerank
  return request({ url: '/kb/qa', method: 'post', data: payload, timeout: KB_QA_TIMEOUT })
}

export function listKbDocuments(params = {}) {
  return request({ url: '/kb/documents', method: 'get', params: compact(params) })
}

export function getKbDocument(docId) {
  return request({ url: `/kb/documents/${encodeURIComponent(docId)}`, method: 'get' })
}

export function getKbDocumentStatus(docId) {
  return request({ url: `/kb/documents/${encodeURIComponent(docId)}/status`, method: 'get' })
}

export function uploadKbDocument(formData) {
  return request({
    url: '/kb/documents',
    method: 'post',
    data: formData,
    timeout: KB_UPLOAD_TIMEOUT,
  })
}

export function reparseKbDocument(docId) {
  return request({
    url: `/kb/documents/${encodeURIComponent(docId)}/reparse`,
    method: 'post',
  })
}

export function compareKbDocuments(payload = {}) {
  return request({
    url: '/kb/compare',
    method: 'post',
    data: payload,
    timeout: KB_COMPARE_TIMEOUT,
  })
}

export function getKbCompareReport(reportId) {
  return request({
    url: `/kb/compare/${encodeURIComponent(reportId)}`,
    method: 'get',
  })
}

export function listKbFacts(params = {}) {
  return request({ url: '/kb/facts', method: 'get', params: compact(params) })
}
