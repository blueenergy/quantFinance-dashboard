/**
 * 平台运行信号：访客首页与登录后主控室共用同一份取数/口径。
 *
 * 只调免鉴权接口，用原生 fetch 绕开 axios 拦截器（401 会被踢去 /login）。
 * 两边各写一份的话，日期口径和新鲜度判断迟早会漂——所以收在这里。
 */
import { reactive } from 'vue'

const WEEKDAYS = ['周日', '周一', '周二', '周三', '周四', '周五', '周六']

/** '20261130' -> '2026-11-30（周一）' */
export function formatMarketDate(raw) {
  const text = String(raw || '').trim()
  if (!/^\d{8}$/.test(text)) return text
  const iso = `${text.slice(0, 4)}-${text.slice(4, 6)}-${text.slice(6, 8)}`
  const weekday = WEEKDAYS[new Date(`${iso}T00:00:00`).getDay()]
  return `${iso}（${weekday}）`
}

/** '20261130' -> '20261201'（跨月/跨年走日期算术，不能拼字符串） */
export function addDays(raw, days) {
  const text = String(raw || '').trim()
  if (!/^\d{8}$/.test(text)) return ''
  const d = new Date(
    Number(text.slice(0, 4)),
    Number(text.slice(4, 6)) - 1,
    Number(text.slice(6, 8)),
  )
  d.setDate(d.getDate() + days)
  return `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`
}

/**
 * 把分钟数说成人话。后端 age_minutes 在数据源长期没更新时会到几十万
 * （VOLC 侧要闻一度是 224370 分钟 ≈ 5 个月），原样印出来等于把运维问题
 * 摆在页面上。
 */
export function humanizeAge(minutes) {
  if (!Number.isFinite(minutes)) return ''
  if (minutes < 1) return '刚刚'
  if (minutes < 60) return `${Math.floor(minutes)} 分钟前`
  if (minutes < 60 * 24) return `${Math.floor(minutes / 60)} 小时前`
  const days = Math.floor(minutes / (60 * 24))
  if (days < 30) return `${days} 天前`
  return `${Math.floor(days / 30)} 个月前`
}

async function fetchPublicJson(url) {
  const res = await fetch(url, { headers: { Accept: 'application/json' } })
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  return res.json()
}

export function useLiveSignals() {
  const live = reactive({
    todayText: '',
    baselineText: '',
    pipelineText: '',
    pipelinePct: null,
    news: [],
    newsMeta: '',
    newsFresh: true,
    loadFailed: false,
  })

  async function load() {
    // 不拉个股排名——页面上不出现任何具体标的。
    const [dateRes, pulseRes] = await Promise.allSettled([
      fetchPublicJson('/api/current-date'),
      fetchPublicJson('/api/data-pulse/overview'),
    ])

    if (dateRes.status === 'fulfilled') {
      const data = dateRes.value?.data
      if (data && typeof data === 'object') {
        // /api/current-date 返回的是「评分基准日」= 服务端今天减一天（T-1），
        // 不是数据延迟。今天 = 基准日 + 1 天，两个日期一起展示才说得通。
        const baseline = data.default_date
        live.baselineText = formatMarketDate(baseline) || data.formatted_date || ''
        live.todayText = formatMarketDate(addDays(baseline, 1))
      }
    }

    if (pulseRes.status === 'fulfilled') {
      const overview = pulseRes.value?.overview
      if (overview && typeof overview === 'object') {
        const health = overview.sync_health
        if (health && typeof health === 'object') {
          const healthy = Number(health.healthy)
          const total = Number(health.total_pipelines)
          if (Number.isFinite(total) && total > 0) {
            live.pipelineText = `${healthy} / ${total} 条正常`
            live.pipelinePct = Math.max(
              0,
              Math.min(100, Math.round(Number(health.health_pct ?? (healthy / total) * 100))),
            )
          }
        }
        const news = overview.news
        if (news && typeof news === 'object') {
          const headlines = news.headlines
          if (headlines && typeof headlines === 'object') {
            live.news = Object.entries(headlines)
              .filter(([, title]) => typeof title === 'string' && title.trim())
              .slice(0, 4)
              .map(([category, title]) => ({ category, title }))
          }
          const total = Number(news.total)
          const age = Number(news.age_minutes)
          live.newsFresh = news.is_fresh !== false
          if (Number.isFinite(total)) {
            const ageText = humanizeAge(age)
            live.newsMeta = ageText ? `${total} 条 · ${ageText}` : `${total} 条`
          }
        }
      }
    }

    live.loadFailed = [dateRes, pulseRes].every((r) => r.status === 'rejected')
  }

  return { live, load }
}
