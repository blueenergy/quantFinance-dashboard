import { ref } from 'vue'
import { getStockWorkbenchKline } from '../api/stock'

export const HOLDING_KLINE_TF_OPTIONS = [
  { value: '1d', label: '日K' },
  { value: '1w', label: '周K' },
  { value: '1m', label: '月K' },
]

export const HOLDING_KLINE_DEFAULT_TF = '1d'
// Hover is a glance gesture: wait a beat so sweeping the mouse across the
// table does not fire a request per row, but stay snappy enough to feel live.
export const HOLDING_KLINE_HOVER_DELAY_MS = 220

const CACHE_LIMIT = 60
const HOVER_CACHE_KEY = '__holdingKlineHoverCache'

function cacheKey(symbol, tf) {
  return `${String(symbol || '').toUpperCase()}|${tf}`
}

export function createHoldingKlineLoader({
  fetchKline = getStockWorkbenchKline,
  cache = new Map(),
  limit = CACHE_LIMIT,
} = {}) {
  function remember(key, value) {
    if (cache.has(key)) cache.delete(key)
    cache.set(key, value)
    while (cache.size > limit) {
      cache.delete(cache.keys().next().value)
    }
  }

  async function load(symbol, tf) {
    const key = cacheKey(symbol, tf)
    if (cache.has(key)) return cache.get(key)
    try {
      const data = await fetchKline(symbol, tf)
      const rows = Array.isArray(data?.rows) ? data.rows : []
      const entry = { rows, status: 'ok' }
      remember(key, entry)
      return entry
    } catch (error) {
      // Cache failures too, so a persistently broken symbol does not refetch
      // on every hover; the next page load gets a clean slate.
      const entry = { rows: [], status: 'error', error }
      remember(key, entry)
      return entry
    }
  }

  return { load, cacheKey }
}

/**
 * Lazy K-line fetch triggered by hovering a holding's code cell.
 * `hover(symbol, event)` waits HOLDING_KLINE_HOVER_DELAY_MS before touching the
 * network; `leave()` and `setTf()` cancel pending or handle re-targets.
 */
export function useHoldingKline({
  loader = createHoldingKlineLoader(),
  delayMs = HOLDING_KLINE_HOVER_DELAY_MS,
} = {}) {
  const activeSymbol = ref('')
  const tf = ref(HOLDING_KLINE_DEFAULT_TF)
  const rows = ref([])
  const loading = ref(false)
  const error = ref('')
  const anchorRect = ref(null)

  let timer = null
  let requestSeq = 0
  let visible = false

  function clearTimer() {
    if (timer) {
      clearTimeout(timer)
      timer = null
    }
  }

  function toAnchor(event) {
    const rect = event?.currentTarget?.getBoundingClientRect?.()
    if (!rect) return null
    return {
      left: rect.left,
      right: rect.right,
      top: rect.top,
      bottom: rect.bottom,
      width: rect.width,
      height: rect.height,
    }
  }

  async function fetchFor(symbol, timeframe) {
    const seq = ++requestSeq
    loading.value = true
    error.value = ''
    const entry = await loader.load(symbol, timeframe)
    if (seq !== requestSeq || !visible) return
    loading.value = false
    rows.value = entry.rows
    if (entry.status === 'error') {
      error.value = '加载 K 线失败'
    }
  }

  function hover(symbol, event) {
    const code = String(symbol || '').trim()
    if (!code) return
    visible = true
    anchorRect.value = toAnchor(event)
    clearTimer()
    activeSymbol.value = code
    const currentTf = tf.value
    timer = setTimeout(() => {
      timer = null
      if (activeSymbol.value !== code) return
      void fetchFor(code, currentTf)
    }, delayMs)
  }

  function leave() {
    clearTimer()
    visible = false
    activeSymbol.value = ''
    rows.value = []
    loading.value = false
    error.value = ''
  }

  function setTf(nextTf) {
    if (!HOLDING_KLINE_TF_OPTIONS.some((item) => item.value === nextTf)) return
    if (tf.value === nextTf) return
    tf.value = nextTf
    if (!activeSymbol.value) return
    clearTimer()
    rows.value = []
    void fetchFor(activeSymbol.value, nextTf)
  }

  return {
    activeSymbol,
    tf,
    rows,
    loading,
    error,
    anchorRect,
    hover,
    leave,
    setTf,
  }
}

// Module-level cache lets a re-opened popover for the same symbol/period draw
// instantly within the same page session, shared across all useHoldingKline()
// instances in a view.
export function sharedHoldingKlineLoader() {
  const target = typeof globalThis !== 'undefined' ? globalThis : {}
  if (!target[HOVER_CACHE_KEY]) {
    target[HOVER_CACHE_KEY] = createHoldingKlineLoader({ cache: new Map() })
  }
  return target[HOVER_CACHE_KEY]
}
