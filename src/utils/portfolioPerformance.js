const DAY_MS = 86400000
const TRADING_DAYS_PER_YEAR = 252
const MIN_ANNUALIZE_DAYS = 7

/**
 * Parse a lineage equity date. Delegated paper/live rows store `YYYYMMDD`;
 * some aux rows (e.g. the estimated single point) are not dates at all.
 * @param {unknown} value
 * @returns {number | null} UTC milliseconds, or null when unparseable
 */
export function parseEquityDate(value) {
  const text = String(value || '').trim()
  if (/^\d{8}$/.test(text)) {
    const year = Number(text.slice(0, 4))
    const month = Number(text.slice(4, 6)) - 1
    const day = Number(text.slice(6, 8))
    const ms = Date.UTC(year, month, day)
    return Number.isFinite(ms) ? ms : null
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(text)) {
    const [year, month, day] = text.split('-').map(Number)
    const ms = Date.UTC(year, month - 1, day)
    return Number.isFinite(ms) ? ms : null
  }
  return null
}

/**
 * Performance of the current lineage equity curve.
 *
 * Conventions:
 * - cumulative return is measured from `initialCapital` (falling back to the
 *   first equity point), matching the chart's cost line;
 * - max drawdown starts its peak at the same baseline;
 * - annualized return uses natural days (needs at least 7 days);
 * - volatility / Sharpe scale daily returns by sqrt(252), rf = 0.
 *
 * @param {Array<{ date?: unknown, equity?: unknown }>} rows
 * @param {{ initialCapital?: unknown }} [options]
 */
export function computeEquityPerformance(rows, { initialCapital } = {}) {
  const series = (rows || [])
    .map((row) => ({ date: row?.date, equity: Number(row?.equity) }))
    .filter((row) => Number.isFinite(row.equity) && row.equity > 0)

  if (!series.length) {
    return {
      observations: 0,
      periodDays: null,
      cumulativeReturn: null,
      annualizedReturn: null,
      maxDrawdown: null,
      annualizedVolatility: null,
      sharpe: null,
      calmar: null,
    }
  }

  const equityValues = series.map((row) => row.equity)
  const initial = Number(initialCapital)
  const baseline = Number.isFinite(initial) && initial > 0 ? initial : equityValues[0]

  const cumulativeReturn = equityValues[equityValues.length - 1] / baseline - 1

  let peak = baseline
  let maxDrawdown = 0
  for (const equity of equityValues) {
    if (equity > peak) peak = equity
    maxDrawdown = Math.min(maxDrawdown, equity / peak - 1)
  }

  const returns = []
  for (let index = 1; index < equityValues.length; index += 1) {
    returns.push(equityValues[index] / equityValues[index - 1] - 1)
  }

  let meanReturn = null
  let stdDev = null
  if (returns.length) {
    meanReturn = returns.reduce((sum, value) => sum + value, 0) / returns.length
  }
  if (returns.length >= 2) {
    const variance = returns.reduce(
      (sum, value) => sum + (value - meanReturn) ** 2,
      0,
    ) / (returns.length - 1)
    stdDev = Math.sqrt(variance)
  }

  const annualizedVolatility = stdDev != null && Number.isFinite(stdDev)
    ? stdDev * Math.sqrt(TRADING_DAYS_PER_YEAR)
    : null
  const sharpe = stdDev != null && stdDev > 0
    ? (meanReturn / stdDev) * Math.sqrt(TRADING_DAYS_PER_YEAR)
    : null

  const dated = series
    .map((row) => parseEquityDate(row.date))
    .filter((ms) => ms != null)
  const periodDays = dated.length >= 2
    ? Math.round((dated[dated.length - 1] - dated[0]) / DAY_MS)
    : null

  let annualizedReturn = null
  if (periodDays != null && periodDays >= MIN_ANNUALIZE_DAYS) {
    annualizedReturn = (1 + cumulativeReturn) ** (365 / periodDays) - 1
  }
  const calmar = annualizedReturn != null && maxDrawdown < 0
    ? annualizedReturn / Math.abs(maxDrawdown)
    : null

  return {
    observations: equityValues.length,
    periodDays,
    cumulativeReturn,
    annualizedReturn,
    maxDrawdown,
    annualizedVolatility,
    sharpe,
    calmar,
  }
}
