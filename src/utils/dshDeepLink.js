/** DSH deep-link helpers for the stock workbench. */

export const DEFAULT_DSH_URL = 'http://127.0.0.1:3090/'

/**
 * Normalize a configured DSH base URL to end with a slash.
 * @param {string} [envUrl]
 * @returns {string}
 */
export function resolveDshUrl(envUrl) {
  const raw = String(envUrl || DEFAULT_DSH_URL).trim()
  return raw.endsWith('/') ? raw : `${raw}/`
}

/**
 * Prompt copied to the clipboard before opening DSH. The skill name is
 * explicit so the agent loads the read-tool workflow, not the old fixed
 * deep_analysis action.
 * @param {string} [symbol]
 * @returns {string}
 */
export function buildDshDeepAnalysisPrompt(symbol) {
  const value = String(symbol || '').trim()
  if (!value || value === '-') return ''
  return `加载 stock-deep-analysis skill，分析 ${value}；先给一句话结论，再按 rubric 展开。`
}
