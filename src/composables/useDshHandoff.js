import { ref } from 'vue'
import request from '../utils/request'
import {
  buildDshDailyBriefPrompt,
  buildDshDeepAnalysisPrompt,
  buildDshLimitUpNarrativePrompt,
  buildDshLimitUpPrompt,
  buildDshModelTrainingPrompt,
  resolveDshUrl,
} from '../utils/dshDeepLink'

/**
 * Open DSH with a one-time SSO code minted by quant-api. The code is
 * exchanged by the DSH gateway server-side, so the user does not see the
 * DSH login page again when their quant dashboard session is still valid.
 */
export function useDshHandoff() {
  const dshHint = ref('')
  const dshUrl = resolveDshUrl(import.meta.env.VITE_DSH_URL)
  const remoteDshUrl = resolveDshUrl(
    import.meta.env.VITE_DSH_REMOTE_URL || 'https://quantworks.tail6f0fc3.ts.net/',
  )
  let cachedDshUrl = null

  function fallbackDshUrl() {
    const host = window.location.hostname
    return host === 'localhost' || host === '127.0.0.1' || host === '::1'
      ? dshUrl
      : remoteDshUrl
  }

  async function resolveRuntimeDshUrl() {
    if (cachedDshUrl) return cachedDshUrl
    try {
      const body = await request.get('/system/dsh-url')
      cachedDshUrl = resolveDshUrl(body?.dsh_url)
    } catch {
      cachedDshUrl = fallbackDshUrl()
    }
    return cachedDshUrl
  }

  async function openDsh(symbol, mode = 'deep', name = '') {
    const value = String(symbol || '').trim()
    const prompt = mode === 'brief'
      ? buildDshDailyBriefPrompt(value, name)
      : buildDshDeepAnalysisPrompt(value, name)
    if (!prompt) return
    await openDshWithPrompt(prompt, mode === 'brief' ? '今日简报' : '深析')
  }

  async function openModelTrainingDiagnosis(job) {
    const jobId = String(job?.job_id || '').trim()
    const prompt = buildDshModelTrainingPrompt(jobId, job?.name || '')
    if (!prompt) return
    await openDshWithPrompt(prompt, '模型诊断')
  }

  async function openLimitUpDeepAnalysis(stock, reasoning, date = '') {
    const prompt = buildDshLimitUpPrompt({
      symbol: stock?.symbol,
      name: stock?.name,
      date,
      streak: stock?.streak,
      sector: stock?.sector || stock?.primary_sector,
      reasoning: reasoning || {},
    })
    if (!prompt) return
    await openDshWithPrompt(prompt, '连板深析')
  }

  async function openLimitUpNarrativeDeepAnalysis(date, headline = '') {
    const prompt = buildDshLimitUpNarrativePrompt(date, headline)
    if (!prompt) return
    await openDshWithPrompt(prompt, '天梯复盘')
  }

  async function openDshWithPrompt(prompt, hintLabel) {
    // Open synchronously so the click gesture survives the async code request.
    const win = window.open('', '_blank')
    if (win) {
      // Sever the opener before the cross-origin SSO navigation; otherwise
      // strict cookie policies may treat the gateway session as third-party.
      try {
        win.opener = null
      } catch {}
      win.document.write(
        '<p style="font-family:system-ui;padding:24px;color:#475569">正在打开 DSH 研究台…</p>',
      )
    }

    try {
      const dshBase = await resolveRuntimeDshUrl()
      const body = await request.post('/sso/dsh-code', { prompt })
      const code = body?.code
      if (!code) throw new Error('no sso code')
      const target = `${dshBase}sso?code=${encodeURIComponent(code)}`
      if (win && !win.closed) win.location.href = target
      else window.open(target, '_blank', 'noopener')

      try {
        await navigator.clipboard.writeText(prompt)
        dshHint.value = `${hintLabel} prompt 已自动填入 DSH 输入框，并复制到剪贴板。`
      } catch {
        dshHint.value = `${hintLabel} prompt 已自动填入 DSH 输入框。`
      }
    } catch {
      if (win && !win.closed) win.close()
      window.open(fallbackDshUrl(), '_blank', 'noopener')
      dshHint.value = 'DSH 自动登录失败；如未开通权限请联系管理员。'
    }
  }

  return {
    dshHint,
    dshUrl,
    openDsh,
    openModelTrainingDiagnosis,
    openLimitUpDeepAnalysis,
    openLimitUpNarrativeDeepAnalysis,
  }
}
