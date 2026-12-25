/** Symbol normalization and watchlist membership helpers (pure, unit-tested). */

export function normalizeSymbol(raw) {
  const text = String(raw ?? '').trim().toUpperCase()
  if (!text) return ''
  if (text.includes('.')) return text
  if (/^\d{6}$/.test(text)) {
    if (text.startsWith('6') || text.startsWith('5') || text.startsWith('9')) {
      return `${text}.SH`
    }
    if (text.startsWith('4') || text.startsWith('8')) return `${text}.BJ`
    return `${text}.SZ`
  }
  if (/^\d{1,5}$/.test(text)) return `${text.padStart(5, '0')}.HK`
  return text
}

export function sameSymbol(a, b) {
  const left = normalizeSymbol(a)
  const right = normalizeSymbol(b)
  return Boolean(left) && left === right
}

/** Return the symbol exactly as stored in the user's watchlist, or ''. */
export function findStoredSymbol(symbols, target) {
  if (!Array.isArray(symbols) || !target) return ''
  const key = normalizeSymbol(target)
  if (!key) return ''
  return symbols.find((symbol) => sameSymbol(symbol, key)) || ''
}
