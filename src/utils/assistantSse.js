/** Pure helpers for parsing the assistant SSE stream. */

export function parseSseLine(line) {
  const trimmed = String(line || '').trim()
  if (!trimmed.startsWith('data:')) return null
  const raw = trimmed.slice(5).trim()
  if (!raw) return null
  if (raw === '[DONE]') return { type: '_done' }
  try {
    const parsed = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object') return null
    return parsed
  } catch {
    return null
  }
}

export function splitSseBuffer(buffer) {
  const parts = String(buffer || '').split('\n')
  const rest = parts.pop() ?? ''
  return {
    lines: parts.map((line) => line.replace(/\r$/, '')),
    rest,
  }
}
