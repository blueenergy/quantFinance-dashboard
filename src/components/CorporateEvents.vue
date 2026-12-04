<template>
  <div class="corporate-page">
    <div class="page-card">
      <div class="page-header">
        <div>
          <h2>📢 公司公告事件</h2>
          <p class="page-subtitle">
            全市场公告 · 关键词分类后的结构化事件流 · 原文链接为准 · 非投资建议
          </p>
        </div>
        <v-btn
          size="small"
          variant="tonal"
          color="primary"
          :loading="loading"
          @click="loadEvents"
        >
          刷新
        </v-btn>
      </div>

      <div class="toolbar">
        <div class="date-range">
          <input v-model="fromDate" type="date" class="date-input" @change="loadEvents" />
          <span>至</span>
          <input v-model="toDate" type="date" class="date-input" @change="loadEvents" />
        </div>

        <div class="type-chips">
          <button
            v-for="opt in typeOptions"
            :key="opt.id"
            type="button"
            class="type-chip"
            :class="{ active: eventType === opt.id }"
            @click="selectType(opt.id)"
          >{{ opt.label }}</button>
        </div>

        <label class="importance-filter">
          最低重要度
          <select v-model.number="minImportance" @change="loadEvents">
            <option :value="1">★</option>
            <option :value="2">★★</option>
            <option :value="3">★★★</option>
            <option :value="4">★★★★</option>
          </select>
        </label>
      </div>

      <div class="summary-strip">
        <span>共 <b>{{ events.length }}</b> 条</span>
        <span class="good">利好 {{ summary.good }}</span>
        <span class="bad">利空 {{ summary.bad }}</span>
        <span>涉及 {{ summary.symbols }} 只股票</span>
        <span class="range-label">
          {{ formatYmdDisplay(fromParam) }} → {{ formatYmdDisplay(toParam) }}
        </span>
      </div>

      <div v-if="loading" class="state-box">
        <v-progress-circular indeterminate color="primary" size="24" />
        <span>正在加载公司公告事件...</span>
      </div>
      <div v-else-if="error" class="state-box error-box">{{ error }}</div>
      <div v-else-if="!grouped.length" class="state-box">
        该区间暂无分类后的公司公告事件；可放宽日期或降低重要度。
      </div>

      <div v-else class="event-list">
        <div v-for="group in grouped" :key="group.date" class="day-group">
          <div class="day-title">
            <span>{{ formatYmdDisplay(group.date) }}</span>
            <small>{{ group.events.length }} 条</small>
          </div>
          <div
            v-for="ev in group.events"
            :key="ev.id"
            class="event-item"
            :class="directionClass(ev.direction)"
          >
            <div class="event-main">
              <span class="direction-tag" :class="directionClass(ev.direction)">
                {{ ev.direction }}
              </span>
              <span class="stars">{{ '★'.repeat(Number(ev.importance) || 1) }}</span>
              <span class="event-label">{{ ev.event_label }}</span>
              <a
                v-if="ev.url"
                class="event-title"
                :href="ev.url"
                target="_blank"
                rel="noopener noreferrer"
                :title="ev.title"
              >{{ ev.title }}</a>
              <span v-else class="event-title">{{ ev.title }}</span>
            </div>
            <div class="event-meta">
              <span class="symbol">{{ ev.name }}({{ ev.symbol }})</span>
              <span v-if="ev.announcement_type" class="ann-type">{{ ev.announcement_type }}</span>
              <span v-if="ev.matched_keywords?.length" class="keywords">
                命中：{{ ev.matched_keywords.join('、') }}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed, onMounted, ref } from 'vue'
import { fetchCorporateEvents } from '../api/marketEvents.js'

const SH_TZ = 'Asia/Shanghai'
const loading = ref(false)
const error = ref('')
const events = ref([])
const eventType = ref('')
const minImportance = ref(2)
const fromDate = ref('')
const toDate = ref('')

const typeOptions = [
  { id: '', label: '全部' },
  { id: 'restructuring', label: '重组' },
  { id: 'buyback,increase,decrease', label: '回购/增减持' },
  { id: 'earnings_forecast', label: '业绩预告' },
  { id: 'penalty,litigation,delisting', label: '处罚/诉讼/退市' },
  { id: 'unlock', label: '解禁' },
  { id: 'contract', label: '中标/合同' },
  { id: 'equity_incentive,dividend', label: '激励/分红' },
]

const fromParam = computed(() => ymdToParam(fromDate.value))
const toParam = computed(() => ymdToParam(toDate.value))

const grouped = computed(() => {
  const groups = {}
  for (const ev of events.value) {
    const day = ev.ann_date || '未知'
    ;(groups[day] ||= []).push(ev)
  }
  return Object.keys(groups)
    .sort((a, b) => String(b).localeCompare(String(a)))
    .map((date) => ({ date, events: groups[date] }))
})

const summary = computed(() => {
  let good = 0
  let bad = 0
  const symbols = new Set()
  for (const ev of events.value) {
    if (ev.direction === '利好') good += 1
    else if (ev.direction === '利空') bad += 1
    if (ev.symbol) symbols.add(ev.symbol)
  }
  return { good, bad, symbols: symbols.size }
})

function shanghaiToday() {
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

function directionClass(direction) {
  if (direction === '利好') return 'is-good'
  if (direction === '利空') return 'is-bad'
  return 'is-neutral'
}

function selectType(value) {
  eventType.value = eventType.value === value ? '' : value
  loadEvents()
}

async function loadEvents() {
  if (fromDate.value && toDate.value && fromDate.value > toDate.value) {
    error.value = '开始日期不能晚于结束日期'
    return
  }
  loading.value = true
  error.value = ''
  try {
    const res = await fetchCorporateEvents({
      from: fromParam.value,
      to: toParam.value,
      event_type: eventType.value || undefined,
      min_importance: minImportance.value,
      limit: 500,
    })
    events.value = res?.events || res?.data?.events || []
  } catch (e) {
    error.value = e?.message || '公司公告事件加载失败'
  } finally {
    loading.value = false
  }
}

onMounted(() => {
  const today = shanghaiToday()
  fromDate.value = shiftYmd(today, -6)
  toDate.value = today
  loadEvents()
})
</script>

<style scoped>
.corporate-page {
  padding: 4px 0 24px;
}
.page-card {
  background: var(--surface-bg);
  border-radius: 12px;
  border: 1px solid #e1e8ed;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.04);
  overflow: hidden;
}
.page-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 16px 18px;
  background: #1a202c;
  color: #fff;
}
.page-header h2 {
  margin: 0;
  font-size: 18px;
  line-height: 1.3;
}
.page-subtitle {
  margin: 4px 0 0;
  font-size: 12px;
  color: #cbd5e0;
}
.toolbar {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 10px;
  padding: 12px 18px;
  border-bottom: 1px solid #edf2f7;
}
.date-range {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  color: #718096;
}
.date-input {
  border: 1px solid #e2e8f0;
  border-radius: 6px;
  padding: 4px 8px;
  font-size: 12px;
  color: #2d3748;
  background: #fff;
}
.type-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.type-chip {
  border: 1px solid #e2e8f0;
  background: #fff;
  color: #4a5568;
  border-radius: 999px;
  padding: 3px 10px;
  font-size: 12px;
  cursor: pointer;
}
.type-chip.active {
  background: #2b6cb0;
  border-color: #2b6cb0;
  color: #fff;
}
.importance-filter {
  margin-left: auto;
  font-size: 12px;
  color: #718096;
}
.importance-filter select {
  margin-left: 6px;
  border: 1px solid #e2e8f0;
  border-radius: 6px;
  padding: 2px 6px;
  font-size: 12px;
}
.summary-strip {
  display: flex;
  flex-wrap: wrap;
  gap: 14px;
  padding: 8px 18px;
  background: #f7fafc;
  border-bottom: 1px solid #edf2f7;
  font-size: 12px;
  color: #4a5568;
}
.summary-strip b { color: #1a202c; }
.summary-strip .good { color: #276749; }
.summary-strip .bad { color: #c53030; }
.range-label { margin-left: auto; color: #a0aec0; }
.state-box {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 28px 18px;
  font-size: 13px;
  color: #718096;
}
.error-box { color: #c53030; }
.event-list {
  max-height: calc(100vh - 260px);
  overflow-y: auto;
  padding: 4px 18px 16px;
}
.day-group { margin-top: 10px; }
.day-title {
  display: flex;
  align-items: baseline;
  gap: 8px;
  padding: 8px 0 6px;
  border-bottom: 1px solid #edf2f7;
  font-size: 13px;
  font-weight: 600;
  color: #2d3748;
}
.day-title small { font-weight: 400; color: #a0aec0; }
.event-item {
  padding: 9px 0;
  border-bottom: 1px dashed #f0f4f7;
}
.event-item:last-child { border-bottom: none; }
.event-main {
  display: flex;
  align-items: baseline;
  flex-wrap: wrap;
  gap: 7px;
  font-size: 13px;
  line-height: 1.5;
}
.direction-tag {
  border-radius: 4px;
  padding: 1px 7px;
  font-size: 11px;
  font-weight: 600;
}
.is-good { background: #f0fff4; color: #276749; }
.is-bad { background: #fff5f5; color: #c53030; }
.is-neutral { background: #edf2f7; color: #4a5568; }
.stars { color: #d69e2e; font-size: 11px; }
.event-label { color: #4a5568; font-weight: 600; }
.event-title {
  color: #2b6cb0;
  text-decoration: none;
  flex: 1 1 420px;
}
a.event-title:hover { text-decoration: underline; }
.event-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  margin-top: 4px;
  padding-left: 2px;
  font-size: 11px;
  color: #a0aec0;
}
.event-meta .symbol { color: #4a5568; }
@media (max-width: 720px) {
  .page-header { align-items: flex-start; }
  .toolbar { align-items: flex-start; }
  .importance-filter { margin-left: 0; }
  .range-label { margin-left: 0; }
  .event-list { max-height: none; }
}
</style>
