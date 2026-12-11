<template>
  <div class="sentiment-page">
    <div class="page-card">
      <div class="page-header">
        <div>
          <h2>🌡️ 舆情面板</h2>
          <p class="page-subtitle">
            东财千股千评聚合关注度 × 机构参与度 · 仅描述，不构成交易信号
          </p>
        </div>
        <div class="header-actions">
          <input
            v-model="selectedDate"
            type="date"
            class="date-input"
            :disabled="loading"
            @change="loadData"
          />
          <v-btn
            size="small"
            variant="tonal"
            color="primary"
            :loading="loading"
            @click="loadData"
          >刷新</v-btn>
        </div>
      </div>

      <div class="caveat-strip">
        <span>聚合指标，不是原始帖子；论坛正文未采集；历史从采集日开始积累。</span>
        <span v-if="data?.meta?.signal_note">· {{ data.meta.signal_note }}</span>
      </div>

      <div v-if="loading" class="state-box">
        <v-progress-circular indeterminate color="primary" size="26" />
        <span>正在加载千股千评数据...</span>
      </div>

      <div v-else-if="error" class="state-box error">
        <span>{{ error }}</span>
      </div>

      <template v-else-if="data">
        <!-- KPI row -->
        <div class="kpi-grid">
          <div class="kpi-card">
            <span class="kpi-label">覆盖股票</span>
            <b class="kpi-value">{{ formatInt(data.summary.total) }}</b>
            <span class="kpi-note">全市场千股千评</span>
          </div>
          <div class="kpi-card">
            <span class="kpi-label">涨 / 跌 / 平</span>
            <b class="kpi-value">
              <span class="up">{{ formatInt(data.summary.up) }}</span>
              <span class="sep">/</span>
              <span class="down">{{ formatInt(data.summary.down) }}</span>
              <span class="sep">/</span>
              <span>{{ formatInt(data.summary.flat) }}</span>
            </b>
            <span class="kpi-note">涨跌幅中位数 {{ formatPct(data.summary.median_pct_chg) }}</span>
          </div>
          <div class="kpi-card">
            <span class="kpi-label">关注指数 80 分位</span>
            <b class="kpi-value">{{ formatNum(data.summary.attention_p80, 1) }}</b>
            <span class="kpi-note">越高 = 当日人气越集中</span>
          </div>
          <div class="kpi-card">
            <span class="kpi-label">机构参与度 20 分位</span>
            <b class="kpi-value">{{ formatNum(data.summary.inst_p20, 2) }}</b>
            <span class="kpi-note">越低 = 机构参与越弱</span>
          </div>
        </div>

        <!-- Main board: scatter + top table -->
        <div class="board-grid">
          <div class="section-card">
            <div class="section-head">
              <h3>关注度 × 机构参与度</h3>
              <span class="section-note">散点展示关注度 Top 1000；点越大换手越高，红涨绿跌</span>
            </div>
            <div ref="scatterRef" class="scatter-chart"></div>
            <div class="chart-hint">
              <span>左上：高关注 / 低机构（观察名单）</span>
              <span>右上：高关注 / 高机构</span>
            </div>
          </div>

          <div class="section-card">
            <div class="section-head">
              <h3>关注度 Top {{ data.top.length }}</h3>
              <span class="section-note">点击行查看 30 日 detail</span>
            </div>
            <div class="table-scroll">
              <table class="data-table">
                <thead>
                  <tr>
                    <th>代码</th>
                    <th>名称</th>
                    <th class="num">关注</th>
                    <th class="num">机构</th>
                    <th class="num">涨跌</th>
                    <th class="num">换手</th>
                  </tr>
                </thead>
                <tbody>
                  <tr
                    v-for="row in data.top"
                    :key="row.ts_code"
                    class="clickable"
                    @click="openStock(row)"
                  >
                    <td class="code">{{ row.ts_code }}</td>
                    <td>{{ row.name }}</td>
                    <td class="num">{{ formatNum(row.attention_index, 1) }}</td>
                    <td class="num">{{ formatNum(row.inst_participation, 2) }}</td>
                    <td class="num" :class="row.pct_chg >= 0 ? 'up' : 'down'">
                      {{ formatPct(row.pct_chg) }}
                    </td>
                    <td class="num">{{ formatNum(row.turnover_rate, 2) }}%</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>

        <!-- Bottom: divergence + news -->
        <div class="bottom-grid">
          <div class="section-card">
            <div class="section-head">
              <h3>高关注 / 低机构参与</h3>
              <span class="section-note">关注 ≥ 80 分位且机构 ≤ 20 分位；只描述组合，不代表方向</span>
            </div>
            <div class="table-scroll short">
              <table v-if="data.divergence.length" class="data-table">
                <thead>
                  <tr>
                    <th>代码</th>
                    <th>名称</th>
                    <th class="num">关注</th>
                    <th class="num">机构</th>
                    <th class="num">涨跌</th>
                    <th class="num">换手</th>
                  </tr>
                </thead>
                <tbody>
                  <tr
                    v-for="row in data.divergence"
                    :key="row.ts_code"
                    class="clickable"
                    @click="openStock(row)"
                  >
                    <td class="code">{{ row.ts_code }}</td>
                    <td>{{ row.name }}</td>
                    <td class="num">{{ formatNum(row.attention_index, 1) }}</td>
                    <td class="num">{{ formatNum(row.inst_participation, 2) }}</td>
                    <td class="num" :class="row.pct_chg >= 0 ? 'up' : 'down'">
                      {{ formatPct(row.pct_chg) }}
                    </td>
                    <td class="num">{{ formatNum(row.turnover_rate, 2) }}%</td>
                  </tr>
                </tbody>
              </table>
              <div v-else class="empty-note">当日无符合条件样本。</div>
            </div>
          </div>

          <div class="section-card">
            <div class="section-head">
              <h3>新闻 / 关键词</h3>
              <span class="section-note">东财个股新闻；仅展示当日入库</span>
            </div>
            <div class="keyword-row">
              <span
                v-for="(count, kw) in data.keywords"
                :key="kw"
                class="kw-chip"
              >{{ kw }} {{ count }}</span>
              <span v-if="!Object.keys(data.keywords).length" class="empty-note">当日无关键词命中</span>
            </div>
            <div class="news-list">
              <div v-for="item in data.news.slice(0, 12)" :key="item.doc_id" class="news-item">
                <span class="news-time">{{ formatNewsTime(item.pub_time_bj) }}</span>
                <a
                  v-if="item.url"
                  :href="item.url"
                  target="_blank"
                  rel="noopener noreferrer"
                  class="news-title"
                >{{ item.title }}</a>
                <span v-else class="news-title">{{ item.title }}</span>
                <span class="news-source">{{ item.news_source || item.source }}</span>
              </div>
              <div v-if="!data.news.length" class="empty-note">当日无新闻。</div>
            </div>
          </div>
        </div>
      </template>
    </div>

    <v-dialog v-model="detailDialog" max-width="880">
      <v-card>
        <v-card-title class="detail-title">
          {{ selectedStock?.name }} <span class="detail-code">{{ selectedStock?.ts_code }}</span>
          <v-btn icon variant="text" size="small" @click="detailDialog = false">✕</v-btn>
        </v-card-title>
        <v-card-text>
          <div v-if="selectedHistory.length" ref="historyRef" class="history-chart"></div>
          <div v-else class="empty-note">
            该股票暂无 30 日 detail 历史（当前只采集关注度 Top 10 的 detail）。
          </div>
        </v-card-text>
      </v-card>
    </v-dialog>
  </div>
</template>

<script setup>
import { nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import { fetchSentimentBoard } from '../api/sentiment.js'
import { loadEcharts } from '../utils/echarts/loadEcharts.js'

const data = ref(null)
const loading = ref(false)
const error = ref('')
const selectedDate = ref('')
const scatterRef = ref(null)
const historyRef = ref(null)
const detailDialog = ref(false)
const selectedStock = ref(null)
const selectedHistory = ref([])

let echarts = null
let scatterChart = null
let historyChart = null

function toDateInput(value) {
  const s = String(value || '')
  if (s.length !== 8) return ''
  return `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}`
}

function toApiDate(value) {
  return String(value || '').replaceAll('-', '')
}

function formatInt(value) {
  if (value === null || value === undefined || Number.isNaN(Number(value))) return '-'
  return Number(value).toLocaleString('zh-CN')
}

function formatNum(value, digits = 2) {
  if (value === null || value === undefined || Number.isNaN(Number(value))) return '-'
  return Number(value).toFixed(digits)
}

function formatPct(value) {
  if (value === null || value === undefined || Number.isNaN(Number(value))) return '-'
  const n = Number(value)
  return `${n > 0 ? '+' : ''}${n.toFixed(2)}%`
}

function formatNewsTime(value) {
  const s = String(value || '')
  return s.length >= 16 ? s.slice(5, 16) : s
}

function resizeCharts() {
  scatterChart?.resize()
  historyChart?.resize()
}

async function loadData() {
  loading.value = true
  error.value = ''
  try {
    const res = await fetchSentimentBoard({
      date: selectedDate.value ? toApiDate(selectedDate.value) : undefined,
      top: 20,
    })
    if (!res?.success) {
      data.value = null
      error.value = res?.error || '加载舆情数据失败'
      return
    }
    data.value = res
    selectedDate.value = toDateInput(res.date)
    loading.value = false
    await nextTick()
    await renderScatter()
  } catch (e) {
    data.value = null
    error.value = `加载舆情数据失败：${e?.message || e}`
  } finally {
    loading.value = false
  }
}

async function renderScatter() {
  if (!scatterRef.value || !data.value) return
  echarts = echarts || await loadEcharts()
  if (scatterChart) {
    scatterChart.dispose()
    scatterChart = null
  }
  scatterChart = echarts.init(scatterRef.value)
  const s = data.value.summary
  const points = (data.value.scatter || []).map((d) => ({
    value: [
      Number(d.inst_participation ?? 0),
      Number(d.attention_index ?? 0),
      Number(d.pct_chg ?? 0),
      Number(d.turnover_rate ?? 0),
    ],
    name: d.name || d.ts_code,
    ts_code: d.ts_code,
  }))

  scatterChart.setOption({
    grid: { left: 56, right: 28, top: 24, bottom: 44, containLabel: true },
    tooltip: {
      trigger: 'item',
      formatter: (p) => {
        const v = p.value || []
        return [
          `<b>${p.name}</b> <span style="color:#718096">${p.data?.ts_code || ''}</span>`,
          `关注指数 ${Number(v[1]).toFixed(1)} · 机构参与度 ${Number(v[0]).toFixed(2)}`,
          `涨跌幅 ${Number(v[2]).toFixed(2)}% · 换手率 ${Number(v[3]).toFixed(2)}%`,
        ].join('<br/>')
      },
    },
    xAxis: {
      type: 'value',
      name: '机构参与度',
      min: 0,
      max: 1,
      nameTextStyle: { color: '#718096', fontSize: 11 },
      axisLabel: { color: '#718096', fontSize: 10, formatter: (v) => Number(v).toFixed(2) },
      splitLine: { lineStyle: { color: '#edf2f7' } },
    },
    yAxis: {
      type: 'value',
      name: '关注指数',
      min: 0,
      max: 100,
      nameTextStyle: { color: '#718096', fontSize: 11 },
      axisLabel: { color: '#718096', fontSize: 10 },
      splitLine: { lineStyle: { color: '#edf2f7' } },
    },
    series: [{
      type: 'scatter',
      data: points,
      symbolSize: (val) => Math.max(4, Math.min(18, 4 + Math.abs(Number(val[3]) || 0) * 1.1)),
      itemStyle: {
        color: (p) => (Number(p.value?.[2]) >= 0 ? '#e53e3e' : '#38a169'),
        opacity: 0.62,
      },
      emphasis: {
        itemStyle: { opacity: 1, borderColor: '#fff', borderWidth: 1 },
      },
      markLine: {
        silent: true,
        symbol: 'none',
        lineStyle: { type: 'dashed', color: '#cbd5e0' },
        data: [
          { xAxis: Number(s.inst_p20 ?? 0), label: { formatter: `机构 ${formatNum(s.inst_p20, 2)}` } },
          { yAxis: Number(s.attention_p80 ?? 0), label: { formatter: `关注 ${formatNum(s.attention_p80, 1)}` } },
        ],
      },
    }],
  })

  scatterChart.off('click')
  scatterChart.on('click', (params) => {
    const d = params.data
    if (!d?.ts_code) return
    openStock({ ts_code: d.ts_code, name: d.name })
  })
}

async function openStock(row) {
  if (!row?.ts_code) return
  selectedStock.value = row
  selectedHistory.value = data.value?.history?.find((h) => h.ts_code === row.ts_code)?.series || []
  detailDialog.value = true
  await nextTick()
  if (selectedHistory.value.length) {
    setTimeout(() => { renderHistory() }, 80)
  }
}

async function renderHistory() {
  if (!historyRef.value || !selectedHistory.value.length) return
  echarts = echarts || await loadEcharts()
  if (historyChart) {
    historyChart.dispose()
    historyChart = null
  }
  historyChart = echarts.init(historyRef.value)
  const series = selectedHistory.value
  const dates = series.map((x) => String(x.trade_date || '').slice(4))
  const focus = series.map((x) => x.focus)
  const desire = series.map((x) => x.desire)
  const score = series.map((x) => x.score)
  const inst = series.map((x) => x.inst_participation)

  historyChart.setOption({
    grid: { left: 48, right: 52, top: 40, bottom: 34, containLabel: true },
    tooltip: { trigger: 'axis' },
    legend: { top: 0, textStyle: { color: '#718096', fontSize: 11 } },
    xAxis: {
      type: 'category',
      data: dates,
      axisLabel: { color: '#718096', fontSize: 10 },
      axisLine: { lineStyle: { color: '#e2e8f0' } },
    },
    yAxis: [
      {
        type: 'value',
        name: '指数',
        min: 0,
        max: 100,
        nameTextStyle: { color: '#718096', fontSize: 11 },
        axisLabel: { color: '#718096', fontSize: 10 },
        splitLine: { lineStyle: { color: '#edf2f7' } },
      },
      {
        type: 'value',
        name: '机构',
        min: 0,
        max: 1,
        nameTextStyle: { color: '#718096', fontSize: 11 },
        axisLabel: { color: '#718096', fontSize: 10 },
        splitLine: { show: false },
      },
    ],
    series: [
      { name: '关注指数', type: 'line', smooth: true, data: focus, color: '#3182ce', symbolSize: 4 },
      { name: '参与意愿', type: 'line', smooth: true, data: desire, color: '#dd6b20', symbolSize: 4 },
      { name: '综合评分', type: 'line', smooth: true, data: score, color: '#805ad5', symbolSize: 4 },
      {
        name: '机构参与度',
        type: 'line',
        smooth: true,
        yAxisIndex: 1,
        data: inst,
        color: '#38a169',
        symbolSize: 4,
      },
    ],
  })
}

onMounted(() => {
  window.addEventListener('resize', resizeCharts)
  loadData()
})

onBeforeUnmount(() => {
  window.removeEventListener('resize', resizeCharts)
  scatterChart?.dispose()
  historyChart?.dispose()
  scatterChart = null
  historyChart = null
})
</script>

<style scoped>
.sentiment-page {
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

.header-actions {
  display: flex;
  align-items: center;
  gap: 8px;
}

.date-input {
  border: 1px solid #4a5568;
  border-radius: 6px;
  padding: 5px 8px;
  font-size: 12px;
  color: #fff;
  background: #2d3748;
  color-scheme: dark;
}

.caveat-strip {
  padding: 9px 18px;
  font-size: 12px;
  color: #744210;
  background: #fffaf0;
  border-bottom: 1px solid #fbd38d;
}

.state-box {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 48px 18px;
  justify-content: center;
  color: #4a5568;
  font-size: 13px;
}

.state-box.error {
  color: #c53030;
}

.kpi-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 12px;
  padding: 16px 18px 4px;
}

.kpi-card {
  background: #f8fafc;
  border: 1px solid #e2e8f0;
  border-radius: 10px;
  padding: 12px 14px;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.kpi-label {
  font-size: 11px;
  color: #718096;
}

.kpi-value {
  font-size: 22px;
  line-height: 1.2;
  color: #1a202c;
  font-variant-numeric: tabular-nums;
}

.kpi-note {
  font-size: 11px;
  color: #a0aec0;
}

.up { color: #e53e3e; }
.down { color: #38a169; }
.sep { color: #cbd5e0; margin: 0 2px; }

.board-grid {
  display: grid;
  grid-template-columns: minmax(0, 1.55fr) minmax(360px, 1fr);
  gap: 14px;
  padding: 14px 18px 0;
}

.bottom-grid {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  gap: 14px;
  padding: 14px 18px 18px;
}

.section-card {
  border: 1px solid #e2e8f0;
  border-radius: 10px;
  overflow: hidden;
  min-width: 0;
}

.section-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 10px;
  padding: 10px 14px;
  background: #f8fafc;
  border-bottom: 1px solid #edf2f7;
}

.section-head h3 {
  margin: 0;
  font-size: 13px;
  color: #2d3748;
}

.section-note {
  font-size: 11px;
  color: #a0aec0;
}

.scatter-chart {
  height: 420px;
  width: 100%;
}

.chart-hint {
  display: flex;
  justify-content: space-between;
  padding: 8px 14px 10px;
  font-size: 11px;
  color: #718096;
  border-top: 1px solid #edf2f7;
}

.table-scroll {
  max-height: 420px;
  overflow: auto;
}

.table-scroll.short {
  max-height: 300px;
}

.data-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 12px;
}

.data-table th {
  position: sticky;
  top: 0;
  z-index: 1;
  background: #fff;
  color: #718096;
  font-weight: 500;
  text-align: left;
  padding: 8px 10px;
  border-bottom: 1px solid #edf2f7;
  white-space: nowrap;
}

.data-table td {
  padding: 7px 10px;
  border-bottom: 1px solid #f7fafc;
  color: #2d3748;
  white-space: nowrap;
}

.data-table .num {
  text-align: right;
  font-variant-numeric: tabular-nums;
}

.data-table .code {
  color: #4a5568;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
}

.data-table tbody tr.clickable {
  cursor: pointer;
}

.data-table tbody tr.clickable:hover {
  background: #ebf8ff;
}

.keyword-row {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  padding: 10px 14px 4px;
}

.kw-chip {
  font-size: 11px;
  color: #2b6cb0;
  background: #ebf8ff;
  border: 1px solid #bee3f8;
  border-radius: 999px;
  padding: 2px 8px;
}

.news-list {
  padding: 6px 14px 12px;
  max-height: 300px;
  overflow: auto;
}

.news-item {
  display: flex;
  align-items: baseline;
  gap: 6px;
  padding: 5px 0;
  border-bottom: 1px dashed #edf2f7;
  font-size: 12px;
}

.news-time {
  flex: none;
  color: #a0aec0;
  font-size: 11px;
  font-variant-numeric: tabular-nums;
}

.news-title {
  flex: 1;
  min-width: 0;
  color: #2d3748;
  text-decoration: none;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.news-title:hover { color: #2b6cb0; text-decoration: underline; }

.news-source {
  flex: none;
  color: #a0aec0;
  font-size: 11px;
}

.empty-note {
  padding: 18px 14px;
  color: #a0aec0;
  font-size: 12px;
}

.detail-title {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 15px;
}

.detail-code {
  color: #718096;
  font-size: 12px;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
}

.history-chart {
  width: 100%;
  height: 320px;
}

@media (max-width: 1180px) {
  .kpi-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .board-grid, .bottom-grid { grid-template-columns: minmax(0, 1fr); }
}

@media (max-width: 640px) {
  .page-header { align-items: flex-start; flex-direction: column; }
  .kpi-grid { grid-template-columns: minmax(0, 1fr); }
  .scatter-chart { height: 320px; }
}
</style>
