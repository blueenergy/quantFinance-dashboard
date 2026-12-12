<template>
  <div class="market-events-card">
    <div class="card-header">
      <div class="header-main">
        <h3>📅 交易日历</h3>
        <span class="header-meta">时间均为北京时间（Asia/Shanghai）</span>
        <span v-if="statusText" class="header-meta">{{ statusText }}</span>
      </div>
      <div class="header-actions">
        <v-btn
          size="small"
          variant="tonal"
          color="white"
          :loading="loading"
          @click="loadEvents"
        >
          刷新
        </v-btn>
        <v-btn
          size="small"
          variant="outlined"
          color="white"
          :loading="briefLoading"
          title="仅对重要性 ★4、未来14天且尚未简评的日历事件生成（最多20条）"
          @click="enqueueBriefs"
        >
          生成简评
        </v-btn>
      </div>
    </div>

    <div class="card-content">
      <div class="brief-rule-hint">
        AI 简评范围：仅<strong>高重要日历事件（★4）</strong>。
        事前：未来 14 天且尚无简评；事后：近 3 天已发生事件写入独立「事后简评」，不覆盖事前内容。
        单次最多约 20 条；针对事件字段与事后新闻，不编造结果。
      </div>

      <div class="audit-panel">
        <button type="button" class="audit-toggle" @click="toggleAudit">
          <span>事后新闻诊断（只读）</span>
          <span class="audit-toggle-hint">{{ auditOpen ? '收起' : '展开' }}</span>
        </button>
        <div v-if="auditOpen" class="audit-body">
          <div v-if="auditLoading" class="audit-loading">正在加载诊断数据...</div>
          <div v-else-if="auditError" class="audit-error">{{ auditError }}</div>
          <div v-else-if="audit" class="audit-content">
            <div class="audit-summary">
              <span>
                新闻库 {{ audit.news_articles.total }} 条 ·
                近 {{ audit.window.news_days }} 天 {{ audit.news_articles.recent }} 条
              </span>
              <span>
                matched {{ auditOutcomeCounts.matched || 0 }} ·
                no_match {{ auditOutcomeCounts.no_match || 0 }} ·
                result_available {{ auditOutcomeCounts.result_available || 0 }}
              </span>
            </div>
            <div class="audit-sources">
              <span
                v-for="[source, counts] in auditSources"
                :key="source"
                class="audit-source-chip"
              >
                {{ source }} {{ counts.total }}
              </span>
            </div>
            <div class="audit-sample-columns">
              <div>
                <div class="audit-sample-title">matched 样本</div>
                <div
                  v-for="sample in audit.market_events.matched_samples"
                  :key="sample.identity_key"
                  class="audit-sample"
                >
                  <span class="audit-sample-event">{{ sample.title }}</span>
                  <span class="audit-sample-news">{{ sample.outcome_titles?.join(' / ') }}</span>
                </div>
                <div v-if="!audit.market_events.matched_samples?.length" class="audit-empty">
                  暂无事后样本
                </div>
              </div>
              <div>
                <div class="audit-sample-title">no_match 样本</div>
                <div
                  v-for="sample in audit.market_events.no_match_samples"
                  :key="sample.identity_key"
                  class="audit-sample"
                >
                  <span class="audit-sample-event">{{ sample.title }}</span>
                  <span class="audit-sample-news">
                    已尝试 {{ sample.outcome_attempt_count || 0 }} 次
                  </span>
                </div>
                <div v-if="!audit.market_events.no_match_samples?.length" class="audit-empty">
                  暂无 no_match 样本
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div class="range-bar">
        <div class="range-presets">
          <button
            v-for="opt in rangeOptions"
            :key="opt.id"
            type="button"
            class="range-chip"
            :class="{ active: rangeMode === opt.id }"
            @click="selectRange(opt.id)"
          >
            {{ opt.label }}
          </button>
        </div>
        <div v-if="rangeMode === 'custom'" class="range-custom">
          <input v-model="customFrom" type="date" class="date-input" />
          <span>至</span>
          <input v-model="customTo" type="date" class="date-input" />
          <v-btn size="x-small" variant="tonal" color="primary" :loading="loading" @click="loadEvents">
            查询
          </v-btn>
        </div>
        <div class="range-meta">
          当前区间（北京时间）：{{ displayFrom }} → {{ displayTo }}
          <span class="retention-note">历史数据约保留近 14 天</span>
        </div>
      </div>

      <div v-if="loading && !events.length" class="loading-state">
        <v-progress-circular indeterminate color="primary" size="28" />
        <p>正在加载交易日历...</p>
      </div>

      <div v-else-if="error" class="error-state">
        <v-alert type="error" variant="tonal" density="compact">{{ error }}</v-alert>
      </div>

      <div v-else-if="!groupedEvents.length" class="empty-state">
        {{ emptyText }}
      </div>

      <div v-else class="events-body">
        <div v-for="group in groupedEvents" :key="group.date" class="day-group">
          <div class="day-title">
            <span class="day-date">{{ group.date }} <small>北京时间</small></span>
            <span class="day-count">{{ group.total }} 条</span>
          </div>

          <div
            v-for="ev in group.units"
            :key="ev._key || ev.id || ev.identity_key"
            class="event-item"
            :class="importanceClass(ev.importance)"
          >
            <div class="event-header">
              <div class="event-meta">
                <span class="time" :title="'北京时间 Asia/Shanghai'">
                  {{ displayTime(ev) }}
                  <span v-if="ev.time_is_default" class="tz-tag">全天</span>
                  <span v-else class="tz-tag">北京时间</span>
                </span>
                <v-chip
                  v-if="ev.is_placeholder"
                  size="x-small"
                  variant="outlined"
                  color="warning"
                  class="meta-chip"
                  title="日期尚未确定，以下游正式公告为准"
                >
                  占位
                </v-chip>
                <v-chip
                  v-if="regionLabel(ev.region)"
                  size="x-small"
                  variant="tonal"
                  color="primary"
                  class="meta-chip"
                >
                  {{ regionLabel(ev.region) }}
                </v-chip>
                <v-chip
                  size="x-small"
                  variant="tonal"
                  :color="importanceColor(ev.importance)"
                  class="meta-chip"
                >
                  ★{{ ev.importance }}
                </v-chip>
                <v-chip
                  v-if="ev.category"
                  size="x-small"
                  variant="outlined"
                  class="meta-chip"
                >
                  {{ categoryLabel(ev.category) }}
                </v-chip>
                <v-chip
                  v-if="ev.status"
                  size="x-small"
                  variant="tonal"
                  :color="ev.status === 'happened' ? 'success' : 'grey'"
                  class="meta-chip"
                >
                  {{ statusLabel(ev.status) }}
                </v-chip>
                <span v-if="ev.symbol" class="symbol">{{ ev.symbol }}</span>
              </div>
            </div>

            <div class="event-title">
              <a
                v-if="eventArticleHref(ev)"
                class="event-title-link"
                :href="eventArticleHref(ev)"
                target="_blank"
                rel="noopener noreferrer"
                :title="eventLinkTitle(ev)"
              >{{ displayTitle(ev) }}</a>
              <template v-else>{{ displayTitle(ev) }}</template>
            </div>

            <div v-if="detailLine(ev)" class="detail-line">{{ detailLine(ev) }}</div>

            <div v-if="metricLine(ev)" class="metrics-line">
              {{ metricLine(ev) }}
            </div>

            <div v-if="ev._extras?.length" class="cluster-box">
              <button
                type="button"
                class="cluster-toggle"
                :aria-expanded="isClusterOpen(ev._key) ? 'true' : 'false'"
                @click="toggleCluster(ev._key)"
              >
                <span class="cluster-badge">同批发布 {{ ev._extras.length + 1 }} 项</span>
                <span class="cluster-hint">
                  {{ isClusterOpen(ev._key) ? '收起' : `展开其余 ${ev._extras.length} 项` }}
                </span>
                <span class="cluster-chevron" :class="{ open: isClusterOpen(ev._key) }">▾</span>
              </button>
              <div v-if="isClusterOpen(ev._key)" class="cluster-members">
                <div
                  v-for="m in ev._extras"
                  :key="m.id || m.identity_key"
                  class="cluster-member"
                >
                  <span class="cluster-member-title">{{ m.title }}</span>
                  <span v-if="metricLine(m)" class="cluster-member-metrics">{{ metricLine(m) }}</span>
                </div>
              </div>
            </div>

            <div v-if="ev.variants?.length" class="cluster-box">
              <button
                type="button"
                class="cluster-toggle"
                :aria-expanded="isClusterOpen('variants:' + ev._key) ? 'true' : 'false'"
                @click="toggleCluster('variants:' + ev._key)"
              >
                <span class="cluster-badge">另存 {{ ev.variants.length }} 条同键记录</span>
                <span class="cluster-hint">
                  {{ isClusterOpen('variants:' + ev._key) ? '收起' : `展开 ${ev.variants.length} 条` }}
                </span>
                <span class="cluster-chevron" :class="{ open: isClusterOpen('variants:' + ev._key) }">▾</span>
              </button>
              <div v-if="isClusterOpen('variants:' + ev._key)" class="cluster-members">
                <div
                  v-for="(v, vi) in ev.variants"
                  :key="'variant-' + vi"
                  class="cluster-member"
                >
                  <span class="cluster-member-title">{{ v.title }}</span>
                  <span v-if="metricLine(v)" class="cluster-member-metrics">{{ metricLine(v) }}</span>
                </div>
              </div>
            </div>

            <div v-if="sourceLine(ev)" class="source-line">
              来源：{{ sourceLine(ev) }}
              <template v-if="eventArticleHref(ev)">
                ·
                <a
                  :href="eventArticleHref(ev)"
                  target="_blank"
                  rel="noopener noreferrer"
                  :title="eventLinkTitle(ev)"
                >{{ usesSearchFallback(primaryUrl(ev)) ? '标题搜索' : '查看原文' }}</a>
              </template>
            </div>

            <div v-if="ev.llm_brief?.summary" class="brief-box">
              <span class="brief-label">事前 AI 简评</span>
              <p class="brief-text">{{ ev.llm_brief.summary }}</p>
              <ul v-if="ev.llm_brief.watchpoints?.length" class="watchpoints">
                <li v-for="(wp, idx) in ev.llm_brief.watchpoints" :key="idx">{{ wp }}</li>
              </ul>
              <div v-if="ev.llm_brief.sectors?.length" class="brief-sectors">
                <span
                  v-for="sec in ev.llm_brief.sectors"
                  :key="sec"
                  class="sector-chip"
                >{{ sec }}</span>
              </div>
            </div>

            <div v-if="ev.llm_brief_post?.summary" class="brief-box brief-box-post">
              <span class="brief-label">事后 AI 简评</span>
              <p class="brief-text">{{ ev.llm_brief_post.summary }}</p>
              <ul v-if="ev.llm_brief_post.watchpoints?.length" class="watchpoints">
                <li v-for="(wp, idx) in ev.llm_brief_post.watchpoints" :key="'p'+idx">{{ wp }}</li>
              </ul>
              <div v-if="ev.llm_brief_post.sectors?.length" class="brief-sectors">
                <span
                  v-for="sec in ev.llm_brief_post.sectors"
                  :key="'ps'+sec"
                  class="sector-chip"
                >{{ sec }}</span>
              </div>
            </div>

            <div v-if="ev.related_news?.length" class="related-box">
              <span class="related-label">相关新闻（事前）</span>
              <div
                v-for="(news, idx) in ev.related_news"
                :key="'r'+idx"
                class="related-item"
              >
                <a
                  v-if="articleHref(news)"
                  class="related-title"
                  :href="articleHref(news)"
                  target="_blank"
                  rel="noopener noreferrer"
                  :title="articleLinkTitle(news)"
                >{{ news.title }}</a>
                <div v-else class="related-title">{{ news.title }}</div>
                <div v-if="news.summary" class="related-summary">{{ news.summary }}</div>
                <div class="related-meta">
                  <span v-if="news.source">{{ news.source }}</span>
                  <span v-if="news.published">{{ news.published }}</span>
                  <span v-if="usesSearchFallback(news.url)" class="link-hint">标题搜索</span>
                </div>
              </div>
            </div>

            <div
              v-if="showOutcomeBox(ev)"
              class="related-box outcome-box"
            >
              <span class="related-label">事后动态</span>
              <template v-if="ev.outcome_news?.length">
                <div
                  v-for="(news, idx) in ev.outcome_news"
                  :key="'o'+idx"
                  class="related-item"
                >
                  <a
                    v-if="articleHref(news)"
                    class="related-title"
                    :href="articleHref(news)"
                    target="_blank"
                    rel="noopener noreferrer"
                    :title="articleLinkTitle(news)"
                  >{{ news.title }}</a>
                  <div v-else class="related-title">{{ news.title }}</div>
                  <div v-if="news.summary" class="related-summary">{{ news.summary }}</div>
                  <div class="related-meta">
                    <span v-if="news.source">{{ news.source }}</span>
                    <span v-if="news.published">{{ news.published }}</span>
                    <span v-if="usesSearchFallback(news.url)" class="link-hint">标题搜索</span>
                  </div>
                </div>
              </template>
              <div v-else class="related-summary">
                {{ outcomeHint(ev) }}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed, onMounted, ref } from 'vue'
import {
  enqueueMarketEventBriefs,
  fetchMarketEventOutcomeAudit,
  fetchMarketEvents,
  fetchMarketEventsStatus,
} from '../api/marketEvents.js'

const loading = ref(false)
const briefLoading = ref(false)
const auditLoading = ref(false)
const error = ref('')
const auditError = ref('')
const events = ref([])
const status = ref(null)
const audit = ref(null)
const auditOpen = ref(false)
const expandedClusters = ref({})
const rangeMode = ref('upcoming14')
const customFrom = ref('')
const customTo = ref('')
const activeFrom = ref('')
const activeTo = ref('')

const rangeOptions = [
  { id: 'upcoming14', label: '未来 14 天' },
  { id: 'past7', label: '近 7 天' },
  { id: 'past14', label: '近 14 天' },
  { id: 'around', label: '近 7 + 未来 7' },
  { id: 'custom', label: '自定义' },
]

const statusText = computed(() => {
  const js = status.value?.job_status
  if (!js) return ''
  const parts = [`同步 ${js.status || '未知'}`]
  if (status.value?.upcoming_high_importance != null) {
    parts.push(`高重要 ${status.value.upcoming_high_importance}`)
  }
  return parts.join(' · ')
})

const displayFrom = computed(() => formatYmdDisplay(activeFrom.value))
const displayTo = computed(() => formatYmdDisplay(activeTo.value))
const auditSources = computed(() =>
  Object.entries(audit.value?.news_articles?.by_source || {}),
)
const auditOutcomeCounts = computed(
  () => audit.value?.market_events?.by_outcome_status || {},
)
const emptyText = computed(() => {
  if (rangeMode.value === 'upcoming14') return '该区间暂无高重要性事件'
  return '该区间暂无高重要性事件（更早记录可能已按保留策略清理）'
})

const SH_TZ = 'Asia/Shanghai'

function shanghaiNowParts() {
  const fmt = new Intl.DateTimeFormat('en-CA', {
    timeZone: SH_TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  })
  const parts = Object.fromEntries(fmt.formatToParts(new Date()).map((p) => [p.type, p.value]))
  return `${parts.year}-${parts.month}-${parts.day}`
}

function shiftYmd(ymd, days) {
  const [y, m, d] = ymd.split('-').map(Number)
  const utc = new Date(Date.UTC(y, m - 1, d))
  utc.setUTCDate(utc.getUTCDate() + days)
  const yy = utc.getUTCFullYear()
  const mm = String(utc.getUTCMonth() + 1).padStart(2, '0')
  const dd = String(utc.getUTCDate()).padStart(2, '0')
  return `${yy}-${mm}-${dd}`
}

function ymdToParam(ymd) {
  return String(ymd || '').replaceAll('-', '')
}

function formatYmdDisplay(ymd8) {
  const s = String(ymd8 || '')
  if (s.length !== 8) return s || '--'
  return `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}`
}

function resolveRange() {
  const today = shanghaiNowParts()
  if (rangeMode.value === 'past7') {
    return { from: shiftYmd(today, -6), to: today }
  }
  if (rangeMode.value === 'past14') {
    return { from: shiftYmd(today, -13), to: today }
  }
  if (rangeMode.value === 'around') {
    return { from: shiftYmd(today, -7), to: shiftYmd(today, 7) }
  }
  if (rangeMode.value === 'custom') {
    const from = customFrom.value || shiftYmd(today, -7)
    const to = customTo.value || today
    return { from, to }
  }
  return { from: today, to: shiftYmd(today, 14) }
}

function selectRange(id) {
  rangeMode.value = id
  if (id === 'custom') {
    const today = shanghaiNowParts()
    if (!customFrom.value) customFrom.value = shiftYmd(today, -7)
    if (!customTo.value) customTo.value = today
    return
  }
  loadEvents()
}

function toShanghaiParts(iso) {
  if (!iso) return null
  // Mongo/API may emit naive UTC ("2026-07-23T16:30:00"). Browsers in CST
  // would treat that as local Beijing time and shift display by +8h wrongly.
  const raw = String(iso).trim()
  const normalized = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(raw)
    ? raw
    : `${raw}Z`
  const d = new Date(normalized)
  if (Number.isNaN(d.getTime())) return null
  const fmt = new Intl.DateTimeFormat('en-CA', {
    timeZone: SH_TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  })
  const parts = Object.fromEntries(fmt.formatToParts(d).map((p) => [p.type, p.value]))
  // Some engines emit hour "24" for 00:xx under hour12:false.
  const hour = parts.hour === '24' ? '00' : parts.hour
  return {
    date: `${parts.year}-${parts.month}-${parts.day}`,
    time: `${hour}:${parts.minute}`,
  }
}

/**
 * 标题族：去掉分项说明后剩下的主标题。
 * 「美国11月ISM非制造业PMI」和「美国11月ISM非制造业PMI:就业指数」同族；
 * 「11月进口同比」和「11月出口同比」不同族。
 */
function titleFamily(title) {
  const base = String(title || '')
    .replace(/[（(][^）)]*[）)]/g, '')
    .replace(/[：:].*$/, '')
    .trim()
  return base.slice(0, 14)
}

/**
 * 同批发布折叠键：同一地区、同一天、同一标题族的非公司事件视为一次发布。
 *
 * 旧键用「分钟」，而上游 47% 的行带的是合成时刻（12:02 / 00:00），
 * 于是「证监会处罚规则」和「发改委对外投资办法」这种毫无关系的行被折进同一张卡。
 * 改用标题族后，同一指标的分项（ISM 的 7 个子项）仍然聚合，
 * 不同指标则各自分开显示。
 */
function clusterKey(ev) {
  if (ev.symbol) return ''
  const ref = String(ev.ref_period || '').trim()
  if (!ref) return ''
  const parts = toShanghaiParts(ev.event_time)
  if (!parts) return ''
  const family = titleFamily(ev.title)
  if (!family) return ''
  return `${String(ev.region || '').toUpperCase()}|${parts.date}|${family}`
}

/** 把一天的事件按 clusterKey 合并成渲染单元；组内以重要性最高者为主事件。 */
function buildUnits(items) {
  const units = []
  const clusters = new Map()
  for (const ev of items) {
    const key = clusterKey(ev)
    if (!key) {
      units.push({ ...ev, _key: ev.id || ev.identity_key, _extras: [] })
      continue
    }
    let unit = clusters.get(key)
    if (!unit) {
      unit = { ...ev, _key: `cluster:${key}`, _members: [ev] }
      clusters.set(key, unit)
      units.push(unit)
    } else {
      unit._members.push(ev)
    }
  }
  for (const unit of units) {
    const members = unit._members
    if (!members || members.length < 2) {
      delete unit._members
      unit._extras = []
      continue
    }
    const primary = members.reduce(
      (best, cur) => ((cur.importance || 0) > (best.importance || 0) ? cur : best),
      members[0],
    )
    Object.assign(unit, primary)
    unit._extras = members.filter((m) => m !== primary)
  }
  return units
}

const groupedEvents = computed(() => {
  const map = new Map()
  for (const ev of events.value) {
    const parts = toShanghaiParts(ev.event_time)
    const d = parts?.date || '未知日期'
    if (!map.has(d)) map.set(d, [])
    map.get(d).push(ev)
  }
  return Array.from(map.entries())
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([date, items]) => ({
      date,
      total: items.length,
      units: buildUnits(items),
    }))
})

function isClusterOpen(key) {
  return !!expandedClusters.value[key]
}

function toggleCluster(key) {
  if (!key) return
  expandedClusters.value[key] = !expandedClusters.value[key]
}

function formatTime(iso) {
  return toShanghaiParts(iso)?.time || ''
}

/** 合成时刻（12:02 / 00:00）不是真实时间，显示成「全天」。 */
function displayTime(ev) {
  if (ev?.time_is_default) return '全天'
  return formatTime(ev?.event_time)
}

function metricLine(ev) {
  const m = ev.metrics || {}
  const parts = []
  if (m.forecast != null && m.forecast !== '') parts.push(`预期 ${m.forecast}`)
  if (m.previous != null && m.previous !== '') parts.push(`前值 ${m.previous}`)
  if (m.actual != null && m.actual !== '') parts.push(`公布 ${m.actual}`)
  if (m.count != null && m.count !== '') parts.push(`家数 ${m.count}`)
  if (m.release_mktcap != null && m.release_mktcap !== '') {
    const yi = Number(m.release_mktcap) / 1e8
    parts.push(`解禁市值 ${Number.isFinite(yi) ? yi.toFixed(2) + '亿' : m.release_mktcap}`)
  }
  return parts.join(' · ')
}

function hasActualResult(ev) {
  const actual = (ev?.metrics || {}).actual
  return actual != null && actual !== ''
}

function expectsOutcomeNews(ev) {
  const subtype = String(ev?.event_subtype || '')
  return !['restricted_release', 'shareholder_meeting', 'dividend'].includes(subtype)
}

/**
 * 事后新闻不是所有事件的必要产物：
 * - 宏观数据有 actual 时，结果已经展示在 metrics-line；
 * - 解禁 / 股东大会 / 分红实施通常没有“事后报道”。
 * 只有确实存在事后新闻，或仍需要检索新闻的事件才显示该区块。
 */
function showOutcomeBox(ev) {
  if (ev?.outcome_news?.length) return true
  if (ev?.status !== 'happened') return false
  if (hasActualResult(ev)) return false
  return expectsOutcomeNews(ev)
}

function outcomeHint(ev) {
  const attempts = Number(ev?.outcome_attempt_count || 0)
  if (attempts > 0) {
    return `暂未检索到事后报道（已尝试 ${attempts} 次）；上方「相关新闻（事前）」仅为会前信息，请勿当作结果。`
  }
  return '暂未检索到事后报道；上方「相关新闻（事前）」仅为会前信息，请勿当作结果。'
}

function detailLine(ev) {
  const parts = []
  if (ev.metric_code) parts.push(`指标 ${ev.metric_code}`)
  if (ev.ref_period) parts.push(`期间 ${ev.ref_period}`)
  if (ev.event_subtype) parts.push(`类型 ${ev.event_subtype}`)
  if (ev.symbol_name) parts.push(ev.symbol_name)
  if (ev.status && ev.status !== 'scheduled') parts.push(`状态 ${ev.status}`)
  return parts.join(' · ')
}

function sourceLine(ev) {
  const names = (ev.sources || []).map((s) => s?.name).filter(Boolean)
  return [...new Set(names)].join(' / ')
}

const REGION_ZH = {
  CN: '中国',
  US: '美国',
  EU: '欧元区',
  JP: '日本',
  UK: '英国',
  KR: '韩国',
  AU: '澳大利亚',
  GLOBAL: '全球',
}

function regionLabel(region) {
  const r = String(region || '').trim()
  if (!r) return ''
  const upper = r.toUpperCase()
  if (REGION_ZH[upper]) return REGION_ZH[upper]
  // Already Chinese / other free-text from source.
  return r
}

/** Prefixed display title so global calendars show country at a glance. */
function displayTitle(ev) {
  const title = String(ev?.title || '').trim()
  const label = regionLabel(ev?.region)
  if (!title) return ''
  if (!label || label === '全球') return title
  if (title.includes(label) || title.startsWith(`【${label}】`) || title.startsWith(`[${label}]`)) {
    return title
  }
  return `【${label}】${title}`
}

function primaryUrl(ev) {
  for (const s of ev.sources || []) {
    if (s?.url) return s.url
  }
  return ev.url || ''
}

/** Wall Street CN calendar deep-links often 404 (API still returns them). */
function isUnreliableCalendarUrl(url) {
  try {
    const u = new URL(String(url || ''))
    return (
      /(^|\.)wallstreetcn\.com$/i.test(u.hostname)
      && /\/calendar\/[^/]+\/overview\/?$/i.test(u.pathname)
    )
  } catch {
    return false
  }
}

function titleSearchUrl(title) {
  const q = String(title || '').trim()
  if (!q) return ''
  return `https://www.baidu.com/s?wd=${encodeURIComponent(q)}`
}

function usesSearchFallback(url) {
  const u = String(url || '').trim()
  return !u || isUnreliableCalendarUrl(u)
}

function resolveExternalUrl(url, title) {
  const u = String(url || '').trim()
  if (u && !isUnreliableCalendarUrl(u)) return u
  return titleSearchUrl(title)
}

function articleHref(news) {
  return resolveExternalUrl(news?.url, news?.title)
}

function articleLinkTitle(news) {
  return usesSearchFallback(news?.url)
    ? '源站无可用原文链接，将用标题搜索'
    : '打开原文'
}

function eventArticleHref(ev) {
  return resolveExternalUrl(primaryUrl(ev), displayTitle(ev) || ev?.title)
}

function eventLinkTitle(ev) {
  return usesSearchFallback(primaryUrl(ev))
    ? '源站日历详情页常失效，将用标题搜索'
    : '打开来源页'
}

function importanceColor(imp) {
  if (imp >= 4) return 'error'
  if (imp >= 3) return 'warning'
  return 'grey'
}

function importanceClass(imp) {
  if (imp >= 4) return 'importance-high'
  if (imp >= 3) return 'importance-mid'
  return ''
}

function categoryLabel(cat) {
  const map = {
    macro_data: '宏观数据',
    central_bank: '央行',
    fiscal: '财政',
    regulator: '监管',
    earnings: '财报',
    corporate: '公司',
    conference: '会议',
    other: '其他',
  }
  return map[cat] || cat
}

function statusLabel(status) {
  const map = {
    scheduled: '未开始',
    happened: '已发生',
    cancelled: '已取消',
  }
  return map[status] || status
}

async function loadEvents() {
  loading.value = true
  error.value = ''
  const range = resolveRange()
  if (rangeMode.value === 'custom' && range.from > range.to) {
    error.value = '开始日期不能晚于结束日期'
    loading.value = false
    return
  }
  activeFrom.value = ymdToParam(range.from)
  activeTo.value = ymdToParam(range.to)
  try {
    const [evRes, stRes] = await Promise.all([
      fetchMarketEvents({
        from: activeFrom.value,
        to: activeTo.value,
        min_importance: 3,
      }),
      fetchMarketEventsStatus(),
    ])
    events.value = evRes?.events || evRes?.data?.events || []
    status.value = stRes?.data || stRes
  } catch (e) {
    error.value = e?.message || '加载失败'
  } finally {
    loading.value = false
  }
}

async function enqueueBriefs() {
  briefLoading.value = true
  try {
    await enqueueMarketEventBriefs({ min_importance: 4, limit: 20 })
    await loadEvents()
  } catch (e) {
    error.value = e?.message || '提交简评任务失败'
  } finally {
    briefLoading.value = false
  }
}

async function loadAudit() {
  auditLoading.value = true
  auditError.value = ''
  try {
    const res = await fetchMarketEventOutcomeAudit({
      days: 1,
      event_window_days: 3,
      sample_limit: 3,
    })
    audit.value = res?.data || res
  } catch (e) {
    auditError.value = e?.message || '加载诊断数据失败'
  } finally {
    auditLoading.value = false
  }
}

function toggleAudit() {
  auditOpen.value = !auditOpen.value
  if (auditOpen.value && !audit.value) {
    loadAudit()
  }
}

onMounted(() => {
  const today = shanghaiNowParts()
  customFrom.value = shiftYmd(today, -7)
  customTo.value = today
  loadEvents()
})
</script>

<style scoped>
.market-events-card {
  background: var(--surface-bg);
  border-radius: 12px;
  border: 1px solid #e1e8ed;
  margin-bottom: 20px;
  overflow: hidden;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.04);
}

.card-header {
  background: #1a202c;
  color: white;
  padding: 12px 20px;
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
}

.header-main {
  display: flex;
  align-items: baseline;
  gap: 10px;
  flex-wrap: wrap;
}

.header-main h3 {
  margin: 0;
  font-size: 16px;
  font-weight: 600;
}

.header-meta {
  font-size: 12px;
  color: #a0aec0;
}

.header-actions {
  display: flex;
  gap: 8px;
}

.card-content {
  padding: 16px 20px 20px;
}

.brief-rule-hint {
  margin-bottom: 14px;
  padding: 10px 12px;
  border-radius: 8px;
  background: #f7fafc;
  border: 1px solid #e2e8f0;
  color: #4a5568;
  font-size: 12px;
  line-height: 1.55;
}

.brief-rule-hint strong {
  color: #c53030;
  font-weight: 700;
}

.audit-panel {
  margin-bottom: 14px;
  border: 1px solid #dbe4ee;
  border-radius: 8px;
  background: #fbfdff;
  overflow: hidden;
}

.audit-toggle {
  width: 100%;
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  padding: 9px 12px;
  border: 0;
  background: #eef4fa;
  color: #2d3748;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
}

.audit-toggle-hint {
  color: #718096;
  font-weight: 400;
}

.audit-body {
  padding: 12px;
  border-top: 1px solid #e2e8f0;
  font-size: 12px;
  color: #4a5568;
}

.audit-loading,
.audit-error,
.audit-empty {
  color: #718096;
}

.audit-error {
  color: #c53030;
}

.audit-summary {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  gap: 8px 16px;
  margin-bottom: 8px;
}

.audit-sources {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-bottom: 10px;
}

.audit-source-chip {
  padding: 2px 8px;
  border-radius: 999px;
  background: #edf2f7;
  color: #4a5568;
}

.audit-sample-columns {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 14px;
}

.audit-sample-title {
  margin-bottom: 5px;
  color: #2d3748;
  font-weight: 600;
}

.audit-sample {
  display: flex;
  flex-direction: column;
  gap: 1px;
  margin-bottom: 6px;
}

.audit-sample-event {
  color: #2d3748;
}

.audit-sample-news {
  color: #718096;
  word-break: break-word;
}

.range-bar {
  margin-bottom: 14px;
  padding: 10px 12px;
  border-radius: 8px;
  background: #ffffff;
  border: 1px solid #e2e8f0;
}

.range-presets {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.range-chip {
  border: 1px solid #cbd5e0;
  background: #f7fafc;
  color: #4a5568;
  border-radius: 999px;
  padding: 4px 12px;
  font-size: 12px;
  cursor: pointer;
}

.range-chip.active {
  background: #ebf8ff;
  border-color: #63b3ed;
  color: #2b6cb0;
  font-weight: 600;
}

.range-custom {
  margin-top: 10px;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  font-size: 12px;
  color: #4a5568;
}

.date-input {
  border: 1px solid #cbd5e0;
  border-radius: 6px;
  padding: 4px 8px;
  font-size: 12px;
  color: #2d3748;
  background: #fff;
}

.range-meta {
  margin-top: 8px;
  font-size: 12px;
  color: #718096;
}

.retention-note {
  margin-left: 8px;
  color: #a0aec0;
}

.loading-state,
.empty-state {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 10px;
  padding: 36px 12px;
  color: #718096;
  font-size: 14px;
}

.error-state {
  margin-bottom: 8px;
}

.day-group {
  margin-bottom: 18px;
}

.day-title {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 10px;
  padding-bottom: 6px;
  border-bottom: 1px solid #edf2f7;
}

.day-date {
  font-size: 14px;
  font-weight: 600;
  color: #1a202c;
}

.day-date small {
  margin-left: 6px;
  font-size: 11px;
  font-weight: 500;
  color: #718096;
}

.day-count {
  font-size: 12px;
  color: #718096;
}

.event-item {
  background: #f7fafc;
  border: 1px solid #edf2f7;
  border-radius: 10px;
  padding: 12px 14px;
  margin-bottom: 8px;
  border-left: 3px solid #cbd5e0;
}

.event-item.importance-mid {
  border-left-color: #ecc94b;
}

.event-item.importance-high {
  border-left-color: #f56565;
  background: linear-gradient(135deg, #fff5f5 0%, #f7fafc 60%);
}

.event-header {
  margin-bottom: 6px;
}

.event-meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
}

.time {
  font-size: 12px;
  font-weight: 600;
  color: #4a5568;
  font-variant-numeric: tabular-nums;
}

.tz-tag {
  margin-left: 4px;
  font-size: 10px;
  font-weight: 500;
  color: #a0aec0;
}

.meta-chip {
  height: 20px !important;
}

.symbol {
  font-size: 12px;
  color: #3182ce;
  font-weight: 600;
}

.event-title {
  font-size: 14px;
  font-weight: 600;
  color: #1a202c;
  line-height: 1.45;
}

.event-title-link {
  color: inherit;
  text-decoration: none;
}

.event-title-link:hover {
  color: #2b6cb0;
  text-decoration: underline;
}

.link-hint {
  color: #dd6b20;
}

.detail-line,
.metrics-line,
.source-line {
  margin-top: 6px;
  font-size: 12px;
  color: #4a5568;
}

.cluster-box {
  margin-top: 8px;
}

.cluster-toggle {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  padding: 5px 8px;
  border: 1px dashed #cbd5e0;
  border-radius: 6px;
  background: #ffffff;
  color: #4a5568;
  font-size: 12px;
  font-family: inherit;
  cursor: pointer;
  text-align: left;
}

.cluster-toggle:hover {
  border-color: #90cdf4;
  background: #ebf8ff;
}

.cluster-badge {
  font-weight: 600;
  color: #2b6cb0;
}

.cluster-hint {
  color: #718096;
}

.cluster-chevron {
  margin-left: auto;
  font-size: 11px;
  color: #a0aec0;
  transition: transform 0.15s ease;
}

.cluster-chevron.open {
  transform: rotate(180deg);
}

.cluster-members {
  margin-top: 6px;
  padding: 8px 10px;
  border-left: 2px solid #e2e8f0;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.cluster-member {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 8px;
  font-size: 12px;
  line-height: 1.5;
}

.cluster-member-title {
  color: #2d3748;
}

.cluster-member-metrics {
  color: #718096;
  font-variant-numeric: tabular-nums;
}

.source-line a {
  color: #3182ce;
  text-decoration: none;
}

.source-line a:hover {
  text-decoration: underline;
}

.brief-box,
.related-box {
  margin-top: 10px;
  border-radius: 8px;
  padding: 10px 12px;
}

.brief-box {
  background: #ebf8ff;
  border: 1px solid #bee3f8;
  color: #2a4365;
}

.brief-box-post {
  background: #f0fff4;
  border: 1px solid #9ae6b4;
}

.related-box {
  background: #f7fafc;
  border: 1px solid #e2e8f0;
}

.outcome-box {
  background: #fffaf0;
  border: 1px solid #fbd38d;
}

.brief-label,
.related-label {
  display: inline-block;
  font-size: 11px;
  font-weight: 700;
  margin-bottom: 4px;
}

.brief-label {
  color: #2b6cb0;
}

.related-label {
  color: #4a5568;
}

.brief-text {
  margin: 0;
  font-size: 13px;
  line-height: 1.5;
  color: #2d3748;
}

.watchpoints {
  margin: 8px 0 0;
  padding-left: 18px;
  color: #2d3748;
  font-size: 12px;
  line-height: 1.5;
}

.brief-sectors {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 8px;
}

.sector-chip {
  background: #ffffff;
  border: 1px solid #90cdf4;
  color: #2b6cb0;
  border-radius: 999px;
  padding: 2px 8px;
  font-size: 11px;
  font-weight: 500;
}

.related-item + .related-item {
  margin-top: 8px;
  padding-top: 8px;
  border-top: 1px dashed #e2e8f0;
}

.related-title {
  display: block;
  font-size: 13px;
  font-weight: 600;
  color: #2b6cb0;
  line-height: 1.4;
  text-decoration: none;
}

a.related-title:hover {
  text-decoration: underline;
}

.related-summary {
  margin-top: 4px;
  font-size: 12px;
  line-height: 1.5;
  color: #4a5568;
}

.related-meta {
  margin-top: 4px;
  display: flex;
  gap: 8px;
  font-size: 11px;
  color: #a0aec0;
}
</style>
