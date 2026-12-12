<template>
  <section class="workbench-card">
    <div class="card-title-row">
      <h3>供应链上下游</h3>
      <span class="muted">年报口径 · 年度更新</span>
    </div>

    <div v-if="loading && !hasData" class="muted-block">供应链数据加载中…</div>
    <div v-else-if="!hasData" class="muted-block">
      暂无供应链数据。该公司未进入已采集样本（库内覆盖 2,691 家 A 股公司）。
    </div>

    <template v-else>
      <div class="supply-toolbar">
        <label class="supply-year">
          <span class="muted">报告年度</span>
          <v-select
            :model-value="effectiveYear"
            :items="yearItems"
            density="compact"
            variant="outlined"
            hide-details
            :disabled="loading"
            class="supply-year-select"
            @update:model-value="$emit('update:year', $event)"
          />
        </label>

        <div class="supply-badges">
          <span class="supply-badge sup">
            <template v-if="supCoverage.mode === 'aggregate_only'">
              上游 前五合计 {{ fmtPct(supCoverage.pct_sum) }}（无具名）
            </template>
            <template v-else>
              上游 {{ supCoverage.n ?? 0 }} 条 · 占比合计 {{ fmtPct(supCoverage.pct_sum) }}
              <small v-if="supCoverage.hhi != null">· HHI {{ supCoverage.hhi.toFixed(3) }}</small>
            </template>
            <small v-if="supCoverage.mode === 'aggregate_only' && supCoverage.related != null">
              · 关联方 {{ fmtPct(supCoverage.related) }}
            </small>
          </span>
          <span class="supply-badge cus">
            <template v-if="cusCoverage.mode === 'aggregate_only'">
              下游 前五合计 {{ fmtPct(cusCoverage.pct_sum) }}（无具名）
            </template>
            <template v-else>
              下游 {{ cusCoverage.n ?? 0 }} 条 · 占比合计 {{ fmtPct(cusCoverage.pct_sum) }}
              <small v-if="cusCoverage.hhi != null">· HHI {{ cusCoverage.hhi.toFixed(3) }}</small>
            </template>
            <small v-if="cusCoverage.mode === 'aggregate_only' && cusCoverage.related != null">
              · 关联方 {{ fmtPct(cusCoverage.related) }}
            </small>
          </span>
          <span class="supply-warn" :title="data.disclaimer">⚠ 库内条数 ≠ 披露条数</span>
        </div>
      </div>

      <p class="supply-disclaimer">{{ data.disclaimer }}</p>

      <section class="panel-grid">
        <article class="workbench-card">
          <div class="card-title-row">
            <h3>上游供应商</h3>
            <span class="muted">{{ supRows.length }} 条</span>
          </div>
          <div v-if="!supRows.length" class="muted-block">
            <template v-if="supCoverage.mode === 'aggregate_only'">
              该年度仅披露前五合计（{{ fmtPct(supCoverage.pct_sum) }}），未披露供应商名称。
            </template>
            <template v-else>该年度未采集到供应商。</template>
          </div>
          <div v-else class="supply-table-wrap">
            <table class="supply-table">
              <thead>
                <tr><th>#</th><th>名称</th><th class="num">金额</th><th class="num">占比</th></tr>
              </thead>
              <tbody>
                <tr v-for="row in supRows" :key="row.name + ':' + row.rank">
                  <td class="rank">{{ row.rank ?? '-' }}</td>
                  <td>
                    <button v-if="row.code" class="supply-link" @click="openSymbol(row.code)">{{ row.name }}</button>
                    <span v-else-if="row.rel_type === 'PARENT'" class="supply-affiliated">
                      {{ row.name }}<small v-if="row.affil_code"> → {{ row.affil_code }}</small>
                    </span>
                    <span v-else class="supply-unresolved" title="未映射到上市代码">{{ row.name }} ?</span>
                    <em v-if="row.is_self_loop" class="tag tag-loop">自环</em>
                    <em v-else-if="row.rel_type === 'PARENT'" class="tag tag-parent">关联方</em>
                    <em v-if="hasMismatch(row)" class="tag tag-warn" title="金额与占比隐含分母不自洽">⚠</em>
                  </td>
                  <td class="num">{{ fmtAmount(row.amount_wan) }}</td>
                  <td class="num">{{ fmtPct(row.pct) }}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </article>

        <article class="workbench-card">
          <div class="card-title-row">
            <h3>下游客户</h3>
            <span class="muted">{{ cusRows.length }} 条</span>
          </div>
          <div v-if="!cusRows.length" class="muted-block">
            <template v-if="cusCoverage.mode === 'aggregate_only'">
              该年度仅披露前五合计（{{ fmtPct(cusCoverage.pct_sum) }}），未披露客户名称。
            </template>
            <template v-else>该年度未采集到客户。</template>
          </div>
          <div v-else class="supply-table-wrap">
            <table class="supply-table">
              <thead>
                <tr><th>#</th><th>名称</th><th class="num">金额</th><th class="num">占比</th></tr>
              </thead>
              <tbody>
                <tr v-for="row in cusRows" :key="row.name + ':' + row.rank">
                  <td class="rank">{{ row.rank ?? '-' }}</td>
                  <td>
                    <button v-if="row.code" class="supply-link" @click="openSymbol(row.code)">{{ row.name }}</button>
                    <span v-else-if="row.rel_type === 'PARENT'" class="supply-affiliated">
                      {{ row.name }}<small v-if="row.affil_code"> → {{ row.affil_code }}</small>
                    </span>
                    <span v-else class="supply-unresolved" title="未映射到上市代码">{{ row.name }} ?</span>
                    <em v-if="row.is_self_loop" class="tag tag-loop">自环</em>
                    <em v-else-if="row.rel_type === 'PARENT'" class="tag tag-parent">关联方</em>
                    <em v-if="hasMismatch(row)" class="tag tag-warn" title="金额与占比隐含分母不自洽">⚠</em>
                  </td>
                  <td class="num">{{ fmtAmount(row.amount_wan) }}</td>
                  <td class="num">{{ fmtPct(row.pct) }}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </article>
      </section>

      <article class="workbench-card">
        <div class="card-title-row">
          <h3>集中度演化</h3>
          <span class="muted">已披露占比合计（%）</span>
        </div>
        <div v-if="!data.trend.length" class="muted-block">暂无年度序列。</div>
        <div v-else ref="trendChartRef" class="supply-chart"></div>
      </article>

      <p class="supply-legend">
        实线名称=对手方自身上市，可跳转；<em class="tag tag-parent">关联方</em>=未上市、仅映射到股权关联方（→ 后为其上市关联方代码）；<em class="tag tag-loop">自环</em>=子公司/母公司；
        <span class="supply-unresolved">名称 ?</span>=未解析实体。数字取自上市披露，以年报原文为准。
      </p>
    </template>
  </section>
</template>

<script setup>
import * as echarts from 'echarts'
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { waitForChartDom } from '../../utils/chartDom'

const props = defineProps({
  data: { type: Object, default: () => ({}) },
  year: { type: [Number, String], default: null },
  loading: { type: Boolean, default: false },
  active: { type: Boolean, default: true },
  symbol: { type: String, default: '' },
})
const emit = defineEmits(['update:year'])

const trendChartRef = ref(null)
let trendChart = null

const hasData = computed(() => Boolean(props.data?.has_data))
const yearItems = computed(() => [...(props.data?.years || [])].reverse())
const effectiveYear = computed(() => props.year ?? props.data?.year ?? null)
const supRows = computed(() => Array.isArray(props.data?.sup) ? props.data.sup : [])
const cusRows = computed(() => Array.isArray(props.data?.cus) ? props.data.cus : [])
const supCoverage = computed(() => normalizeCoverage(props.data?.coverage?.sup))
const cusCoverage = computed(() => normalizeCoverage(props.data?.coverage?.cus))

function normalizeCoverage(value) {
  const annual = value?.annual || null
  return {
    n: value?.n_disclosed ?? null,
    pct_sum: value?.pct_sum ?? null,
    hhi: value?.hhi_within_disclosed ?? null,
    mode: annual?.disclosure_mode ?? null,
    related: annual?.related_party_pct ?? null,
    nNamed: annual?.n_named ?? null,
  }
}

function fmtAmount(value) {
  if (value == null || !Number.isFinite(Number(value))) return '-'
  const amount = Number(value)
  if (Math.abs(amount) >= 10000) return `${(amount / 10000).toFixed(2)} 亿`
  return `${amount.toFixed(0)} 万`
}

function fmtPct(value) {
  if (value == null || !Number.isFinite(Number(value))) return '-'
  return `${Number(value).toFixed(2)}%`
}

function hasMismatch(row) {
  return Array.isArray(row.flags) && row.flags.includes('amount_pct_mismatch')
}

function openSymbol(code) {
  if (!code) return
  window.dispatchEvent(new CustomEvent('stock-workbench:open', { detail: { symbol: code } }))
}

async function renderTrendChart() {
  if (!props.active || !hasData.value) return
  const rows = props.data?.trend || []
  if (!rows.length || !trendChartRef.value) {
    if (trendChart) {
      trendChart.dispose()
      trendChart = null
    }
    return
  }
  if (!trendChart) {
    const ready = await waitForChartDom(trendChartRef.value)
    if (!ready || !trendChartRef.value) return
    trendChart = echarts.init(trendChartRef.value)
  }
  trendChart.setOption({
    backgroundColor: 'transparent',
    grid: { left: 44, right: 16, top: 28, bottom: 28 },
    legend: {
      data: ['上游占比合计', '下游占比合计'],
      textStyle: { color: '#64748b', fontSize: 11 },
      top: 0,
    },
    tooltip: {
      trigger: 'axis',
      formatter: (items) => {
        const year = items?.[0]?.axisValue || ''
        const row = rows.find((entry) => String(entry.year) === String(year)) || {}
        return [
          `${year}`,
          `上游 ${row.sup_pct_sum ?? '-'}%（${row.sup_n ?? 0} 条）`,
          `下游 ${row.cus_pct_sum ?? '-'}%（${row.cus_n ?? 0} 条）`,
        ].join('<br/>')
      },
    },
    xAxis: {
      type: 'category',
      data: rows.map((row) => String(row.year)),
      axisLabel: { color: '#64748b', fontSize: 11, interval: 'auto' },
      axisLine: { lineStyle: { color: '#cbd5e1' } },
      axisTick: { show: false },
    },
    yAxis: {
      type: 'value',
      max: 100,
      axisLabel: { color: '#64748b', formatter: (value) => `${value}%` },
      splitLine: { lineStyle: { color: '#e2e8f0' } },
    },
    series: [
      {
        name: '上游占比合计',
        type: 'line',
        smooth: true,
        connectNulls: true,
        symbol: 'circle',
        symbolSize: 5,
        itemStyle: { color: '#60a5fa' },
        areaStyle: { color: 'rgba(96,165,250,0.10)' },
        data: rows.map((row) => row.sup_pct_sum),
      },
      {
        name: '下游占比合计',
        type: 'line',
        smooth: true,
        connectNulls: true,
        symbol: 'circle',
        symbolSize: 5,
        itemStyle: { color: '#f59e0b' },
        areaStyle: { color: 'rgba(245,158,11,0.10)' },
        data: rows.map((row) => row.cus_pct_sum),
      },
    ],
  }, true)
}

function handleResize() {
  trendChart?.resize()
}

watch(
  () => [props.active, props.data],
  () => { nextTick(renderTrendChart) },
)

onMounted(() => {
  window.addEventListener('resize', handleResize)
  nextTick(renderTrendChart)
})

onBeforeUnmount(() => {
  window.removeEventListener('resize', handleResize)
  if (trendChart) {
    trendChart.dispose()
    trendChart = null
  }
})
</script>

<style scoped>
.supply-toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px;
  margin: 8px 0 4px;
}
.supply-year {
  display: flex;
  align-items: center;
  gap: 8px;
}
.supply-year-select {
  max-width: 120px;
}
.supply-badges {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
}
.supply-badge {
  padding: 4px 10px;
  border-radius: 999px;
  font-size: 12px;
  background: rgba(96, 165, 250, 0.12);
  color: #1d4ed8;
}
.supply-badge.cus {
  background: rgba(245, 158, 11, 0.14);
  color: #b45309;
}
.supply-warn {
  font-size: 12px;
  color: #b45309;
  cursor: help;
}
.supply-disclaimer {
  margin: 4px 0 12px;
  font-size: 12px;
  color: #64748b;
}
.supply-table-wrap {
  overflow-x: auto;
}
.supply-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 13px;
}
.supply-table th,
.supply-table td {
  padding: 6px 8px;
  border-bottom: 1px solid #e2e8f0;
  text-align: left;
  white-space: nowrap;
}
.supply-table th {
  color: #64748b;
  font-weight: 500;
}
.supply-table .num {
  text-align: right;
  font-variant-numeric: tabular-nums;
}
.supply-table .rank {
  width: 24px;
  color: #94a3b8;
}
.supply-link {
  border: none;
  background: none;
  padding: 0;
  color: #2563eb;
  cursor: pointer;
  font: inherit;
}
.supply-link:hover {
  text-decoration: underline;
}
.supply-unresolved {
  color: #94a3b8;
}
.supply-affiliated {
  color: #475569;
}
.supply-affiliated small {
  color: #94a3b8;
}
.tag {
  display: inline-block;
  margin-left: 6px;
  padding: 0 6px;
  border-radius: 4px;
  font-size: 11px;
  font-style: normal;
  line-height: 18px;
}
.tag-parent {
  background: rgba(148, 163, 184, 0.2);
  color: #475569;
}
.tag-loop {
  background: rgba(239, 68, 68, 0.14);
  color: #b91c1c;
}
.tag-warn {
  background: rgba(245, 158, 11, 0.2);
  color: #b45309;
}
.supply-chart {
  width: 100%;
  height: 220px;
}
.supply-legend {
  margin: 10px 0 0;
  font-size: 12px;
  color: #64748b;
}
</style>
