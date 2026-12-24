<template>
  <v-container fluid class="concept-follow-page pa-4">
    <div class="cf-paper">
      <header class="cf-head">
        <div class="cf-head-main">
          <h1 class="cf-h1">🧭 概念跟涨预测</h1>
          <p class="cf-sub">
            用 T 日盘中概念热度树，预测同概念全部成员在 T+1 开盘买入、收盘卖出的跟涨潜力；
            预测在 T 日盘后冻结，T+1 收盘数据入库后结算验证。规则基线 v1，非交易信号。
          </p>
        </div>
        <div class="cf-controls">
          <label class="cf-ctrl">
            <span>预测日</span>
            <select v-model="selectedDate" :disabled="loading || !availableDates.length" @change="loadPanel">
              <option v-if="!availableDates.length" value="">暂无预测</option>
              <option v-for="d in availableDates" :key="d" :value="d">{{ fmtDate(d) }}</option>
            </select>
          </label>
          <label class="cf-ctrl">
            <span>显示前</span>
            <select v-model.number="limit" :disabled="loading" @change="loadPanel">
              <option v-for="n in limitOptions" :key="n" :value="n">{{ n }} 只</option>
            </select>
          </label>
          <button type="button" class="cf-btn" :disabled="loading" @click="loadPanel">
            {{ loading ? '刷新中…' : '↻ 刷新' }}
          </button>
        </div>
      </header>

      <div v-if="errorMsg" class="cf-error" role="alert">
        <span>{{ errorMsg }}</span>
        <button type="button" class="cf-error-x" aria-label="关闭" @click="errorMsg = ''">×</button>
      </div>

      <div v-if="fallbackReason" class="cf-note cf-note--warn">{{ fallbackReason }}</div>

      <!-- 可靠性总览 -->
      <section class="cf-section">
        <div class="cf-section-head">
          <h2>规则验证可靠性</h2>
          <p class="cf-caption">
            T+1 开盘→收盘；超额 = 相对同概念成员等权均值。样本按已验证交易日累计，少于 20 日只作观察。
          </p>
        </div>
        <div v-if="reliability" class="cf-reliability">
          <div class="cf-rel-top">
            <span class="cf-stage" :class="stageClass">{{ reliability.stage_label }}</span>
            <span v-if="signalLabel" class="cf-signal" :class="`cf-signal--${reliability.signal}`">
              {{ signalLabel }}
            </span>
            <span class="cf-muted">
              预测 {{ reliability.prediction_days }} 日 · 已验证 {{ reliability.validated_days }} 日 ·
              累计样本 {{ reliability.total_sample_count }} 条
              <template v-if="reliability.top10_day_win_rate_pct != null">
                · Top10 跑赢候选池日胜率 {{ reliability.top10_day_win_rate_pct.toFixed(1) }}%
              </template>
            </span>
          </div>
          <div class="cf-kpi-grid">
            <div class="cf-kpi">
              <span class="cf-kpi-label">候选池等权</span>
              <strong :class="pctClass(reliability.pool?.avg_return_pct)">
                {{ fmtPct(reliability.pool?.avg_return_pct) }}
              </strong>
              <span class="cf-kpi-sub">
                上涨率 {{ fmtRate(reliability.pool?.hit_rate_pct) }} · 超额
                {{ fmtPct(reliability.pool?.avg_excess_pct) }}
              </span>
            </div>
            <div v-for="k in ['10', '20', '50']" :key="k" class="cf-kpi">
              <span class="cf-kpi-label">Top {{ k }}</span>
              <strong :class="pctClass(reliability.topk?.[k]?.avg_return_pct)">
                {{ fmtPct(reliability.topk?.[k]?.avg_return_pct) }}
              </strong>
              <span class="cf-kpi-sub">
                上涨率 {{ fmtRate(reliability.topk?.[k]?.hit_rate_pct) }} · 跑赢概念
                {{ fmtRate(reliability.topk?.[k]?.excess_win_rate_pct) }} ·
                相对池 {{ fmtPct(reliability.topk?.[k]?.excess_vs_pool_pct) }}
              </span>
            </div>
          </div>
          <p class="cf-disclaimer">{{ reliability.disclaimer }}</p>
        </div>
        <div v-else class="cf-empty">暂无验证汇总。</div>
      </section>

      <!-- 当日预测 -->
      <section v-if="prediction" class="cf-section">
        <div class="cf-section-head">
          <h2>{{ fmtDate(prediction.pred_date) }} 预测 · 候选池 {{ prediction.candidate_count }} 只</h2>
          <p class="cf-caption">
            T 日盘中热度树最后快照 {{ prediction.tree_snapshot_minute || '—' }}；
            生成 {{ fmtDateTime(prediction.generated_at) }}；
            成员日 {{ (prediction.membership_dates || []).join('、') || '—' }}。
            <template v-if="prediction.quotes_available === false">
              <span class="cf-warn-inline">当前快照缺实时板块行情，热度退化为涨停数/连板。</span>
            </template>
          </p>
        </div>

        <div v-if="excludedText" class="cf-note">
          剔除：{{ excludedText }}。候选池为入选概念全部可交易成员的并集，一只股票一行。
        </div>

        <div class="cf-concept-list">
          <div v-for="c in prediction.concepts" :key="c.code" class="cf-concept-card">
            <div class="cf-concept-name">{{ c.name }} <small>{{ c.code }}</small></div>
            <div class="cf-concept-meta">
              热度 {{ fmtNum(c.heat, 1) }} · {{ c.limit_up_count }} 家涨停 / 最高 {{ c.max_streak }} 板 ·
              成员 {{ c.eligible_count }}/{{ c.member_count }} · T日均值 {{ fmtPct(c.member_avg_pct_chg) }} ·
              成员日 {{ c.member_date || '—' }}
            </div>
          </div>
        </div>

        <div class="cf-table-wrap">
          <table class="cf-table">
            <thead>
              <tr>
                <th class="cf-num">#</th>
                <th>股票</th>
                <th>主概念</th>
                <th class="cf-num" title="概念热度 0-40 + 跟涨空间 0-30 + 流动性 0-20 + 概念内地位 0-10">总分</th>
                <th class="cf-num" title="概念热度 0-40">热度</th>
                <th class="cf-num" title="跟涨空间 0-30：相对概念均值滞后、追高/弱势惩罚">滞后</th>
                <th class="cf-num" title="流动性 0-20：T日成交额分位">流动</th>
                <th class="cf-num" title="概念内地位 0-10：已校验涨停/领涨">地位</th>
                <th class="cf-num">T日涨幅</th>
                <th class="cf-num">T日成交额</th>
                <th class="cf-col-reason">理由</th>
                <th class="cf-col-validation">
                  {{ validation ? `T+1 验证 (${fmtDate(validation.target_date)})` : 'T+1 验证' }}
                </th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="row in prediction.candidates" :key="row.symbol" :class="{ 'cf-row-top': row.rank <= 10 }">
                <td class="cf-num cf-rank">{{ row.rank }}</td>
                <td>
                  <div class="cf-stock-name">{{ row.name }}</div>
                  <div class="cf-code">{{ row.symbol }}</div>
                </td>
                <td>
                  <span class="cf-concept-tag">{{ row.primary_concept?.name || '—' }}</span>
                  <div v-if="(row.concepts || []).length > 1" class="cf-multi">
                    共 {{ row.concepts.length }} 个入选概念
                  </div>
                </td>
                <td class="cf-num cf-score">{{ fmtNum(row.score, 1) }}</td>
                <td class="cf-num">{{ fmtNum(row.score_components?.concept_heat, 1) }}</td>
                <td class="cf-num">{{ fmtNum(row.score_components?.lag, 1) }}</td>
                <td class="cf-num">{{ fmtNum(row.score_components?.liquidity, 1) }}</td>
                <td class="cf-num">{{ fmtNum(row.score_components?.role, 1) }}</td>
                <td class="cf-num" :class="pctClass(row.features?.t_pct_chg)">
                  {{ fmtPct(row.features?.t_pct_chg) }}
                  <span v-if="row.features?.was_limit_up_t" class="cf-limit-tag">涨停</span>
                </td>
                <td class="cf-num">{{ fmtAmountYi(row.features?.t_amount) }}</td>
                <td class="cf-col-reason">
                  <div v-for="(reason, i) in row.reasoning || []" :key="i" class="cf-reason-line">{{ reason }}</div>
                </td>
                <td class="cf-col-validation">
                  <template v-if="row.validation">
                    <div class="cf-val-ret" :class="pctClass(row.validation.t1_open_to_close_pct)">
                      {{ fmtPct(row.validation.t1_open_to_close_pct) }}
                    </div>
                    <div class="cf-val-sub" :class="pctClass(row.validation.concept_excess_pct)">
                      超额 {{ fmtPct(row.validation.concept_excess_pct) }}
                    </div>
                    <div class="cf-val-tags">
                      <span :class="row.validation.hit ? 'cf-tag-win' : 'cf-tag-loss'">
                        {{ row.validation.hit ? '上涨' : '下跌' }}
                      </span>
                      <span :class="row.validation.beat_concept ? 'cf-tag-win' : 'cf-tag-loss'">
                        {{ row.validation.beat_concept ? '跑赢概念' : '跑输概念' }}
                      </span>
                    </div>
                  </template>
                  <span v-else class="cf-pending">待 T+1 收盘验证</span>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <p class="cf-foot-note">
          验证目标：T+1 开盘买入 → 收盘卖出；同概念基准 = 候选池内该概念全部可交易成员等权；
          全市场基准 = 当日全部 Tushare EOD 股票等权。规则权重未经样本外调参。
        </p>
      </section>

      <div v-else-if="!loading" class="cf-empty cf-empty--page">
        {{ panelMessage || '暂无概念跟涨预测数据。' }}
      </div>

      <!-- 历史验证 -->
      <section v-if="historyRows.length" class="cf-section">
        <div class="cf-section-head">
          <h2>历史验证明细</h2>
          <p class="cf-caption">最近 {{ historyRows.length }} 个已验证预测日；与上方汇总同一口径。</p>
        </div>
        <div class="cf-table-wrap">
          <table class="cf-table cf-table--history">
            <thead>
              <tr>
                <th>预测日</th>
                <th>T+1 验证日</th>
                <th class="cf-num">样本</th>
                <th class="cf-num">候选池均值</th>
                <th class="cf-num">Top10 均值</th>
                <th class="cf-num">Top10 上涨率</th>
                <th class="cf-num">Top10 超额</th>
                <th class="cf-num">Top10 相对池</th>
                <th class="cf-num">Top10 跑赢概念率</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="h in historyRows" :key="h.pred_date">
                <td>{{ fmtDate(h.pred_date) }}</td>
                <td>{{ fmtDate(h.target_date) }}</td>
                <td class="cf-num">{{ h.valid_count ?? '—' }}</td>
                <td class="cf-num" :class="pctClass(h.pool_avg_return_pct)">{{ fmtPct(h.pool_avg_return_pct) }}</td>
                <td class="cf-num" :class="pctClass(h.top10_avg_return_pct)">{{ fmtPct(h.top10_avg_return_pct) }}</td>
                <td class="cf-num">{{ fmtRate(h.top10_hit_rate_pct) }}</td>
                <td class="cf-num" :class="pctClass(h.top10_avg_excess_pct)">{{ fmtPct(h.top10_avg_excess_pct) }}</td>
                <td class="cf-num" :class="pctClass(h.top10_excess_vs_pool_pct)">{{ fmtPct(h.top10_excess_vs_pool_pct) }}</td>
                <td class="cf-num">{{ fmtRate(h.top10_excess_win_rate_pct) }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    </div>
  </v-container>
</template>

<script setup>
import { computed, onMounted, ref } from 'vue'
import { getConceptFollowPanel } from '../api/conceptFollow'

const loading = ref(false)
const errorMsg = ref('')
const selectedDate = ref('')
const limit = ref(100)
const limitOptions = [50, 100, 200]
const availableDates = ref([])
const prediction = ref(null)
const validation = ref(null)
const reliability = ref(null)
const fallbackReason = ref('')
const panelMessage = ref('')

let loadSeq = 0

const historyRows = computed(() => (reliability.value?.history || []).slice(0, 30))
const excludedText = computed(() => {
  const ex = prediction.value?.excluded || {}
  const labels = { st: 'ST/退市', no_price: '无有效T日价格', suspended: '停牌', no_member: '无成员数据' }
  return Object.entries(labels)
    .filter(([k]) => Number(ex[k] || 0) > 0)
    .map(([k, label]) => `${label} ${ex[k]} 条`)
    .join('，')
})
const signalLabel = computed(() => {
  const s = reliability.value?.signal
  if (s === 'positive') return '初步：Top10 有正超额'
  if (s === 'not_supported') return '初步：Top10 未见超额'
  if (s === 'neutral') return '初步：中性'
  return ''
})
const stageClass = computed(() => `cf-stage--${reliability.value?.stage || 'no_data'}`)

function num(v) {
  const n = Number(v)
  return Number.isFinite(n) ? n : null
}

function fmtNum(v, digits = 2) {
  const n = num(v)
  return n == null ? '—' : n.toFixed(digits)
}

function fmtPct(v, digits = 2) {
  const n = num(v)
  if (n == null) return '—'
  return `${n >= 0 ? '+' : ''}${n.toFixed(digits)}%`
}

function fmtRate(v, digits = 1) {
  const n = num(v)
  return n == null ? '—' : `${n.toFixed(digits)}%`
}

/** volume_price.amount 单位千元 */
function fmtAmountYi(v) {
  const n = num(v)
  if (n == null) return '—'
  return `${(n / 1e5).toFixed(2)} 亿`
}

function fmtDate(v) {
  const s = String(v || '')
  if (s.length === 8) return `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}`
  return s || '—'
}

function fmtDateTime(v) {
  const s = String(v || '')
  if (!s) return '—'
  return s.replace('T', ' ').slice(5, 16)
}

function pctClass(v) {
  const n = num(v)
  if (n == null) return ''
  if (n > 0) return 'cf-up'
  if (n < 0) return 'cf-down'
  return ''
}

async function loadPanel() {
  const seq = ++loadSeq
  loading.value = true
  errorMsg.value = ''
  try {
    const params = { limit: limit.value }
    if (selectedDate.value) params.date = selectedDate.value
    const body = await getConceptFollowPanel(params)
    if (seq !== loadSeq) return
    if (!body?.success) {
      errorMsg.value = body?.error || body?.detail || '加载失败'
      prediction.value = null
      validation.value = null
      return
    }
    availableDates.value = Array.isArray(body.available_dates) ? body.available_dates : []
    prediction.value = body.prediction || null
    validation.value = body.validation || null
    reliability.value = body.reliability || null
    fallbackReason.value = body.fallback_reason || ''
    panelMessage.value = body.message || ''
    if (body.trade_date && body.prediction) {
      if (!selectedDate.value || !availableDates.value.includes(selectedDate.value)) {
        selectedDate.value = body.trade_date
      }
    }
  } catch (e) {
    if (seq !== loadSeq) return
    const msg = e.response?.data?.detail || e.message || String(e)
    errorMsg.value = typeof msg === 'string' ? msg : '请求失败'
  } finally {
    if (seq === loadSeq) loading.value = false
  }
}

onMounted(() => {
  void loadPanel()
})
</script>

<style scoped>
.concept-follow-page {
  color: #24211d;
}
.cf-paper {
  max-width: 1500px;
  margin: 0 auto;
  padding: 22px 24px 36px;
  background: #fbf8f1;
  border: 1px solid #e5dccb;
  border-radius: 14px;
}
.cf-head {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: flex-start;
  gap: 16px;
  padding-bottom: 14px;
  border-bottom: 1px dashed #ded3bf;
}
.cf-h1 {
  margin: 0 0 6px;
  font-size: 24px;
  color: #2d2417;
}
.cf-sub {
  margin: 0;
  max-width: 760px;
  font-size: 13px;
  line-height: 1.65;
  color: #6f6556;
}
.cf-controls {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  gap: 10px;
}
.cf-ctrl {
  display: flex;
  flex-direction: column;
  gap: 4px;
  font-size: 12px;
  color: #7b6c56;
}
.cf-ctrl select {
  min-width: 130px;
  padding: 6px 8px;
  border: 1px solid #d7c9b0;
  border-radius: 8px;
  background: #fffdf8;
  color: #2d2417;
  font-size: 13px;
}
.cf-btn {
  height: 34px;
  padding: 0 14px;
  border: 1px solid #cdbb9a;
  border-radius: 8px;
  background: #fffdf8;
  color: #4b3b22;
  font-size: 13px;
  cursor: pointer;
}
.cf-btn:disabled {
  opacity: 0.55;
  cursor: default;
}
.cf-error {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-top: 12px;
  padding: 8px 12px;
  border-radius: 8px;
  background: #fbe9e7;
  color: #a33527;
  font-size: 13px;
}
.cf-error-x {
  border: 0;
  background: transparent;
  color: inherit;
  font-size: 16px;
  cursor: pointer;
}
.cf-note {
  margin-top: 10px;
  padding: 7px 11px;
  border-radius: 8px;
  background: #f4efe3;
  color: #6d604d;
  font-size: 12px;
  line-height: 1.55;
}
.cf-note--warn {
  background: #fdf1df;
  color: #8a5a16;
}
.cf-warn-inline {
  color: #a05a19;
  font-weight: 600;
}
.cf-section {
  margin-top: 20px;
}
.cf-section-head {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 8px 14px;
  margin-bottom: 10px;
}
.cf-section-head h2 {
  margin: 0;
  font-size: 17px;
  color: #3a2f20;
}
.cf-caption {
  margin: 0;
  font-size: 12px;
  color: #8a7a63;
  line-height: 1.5;
}
.cf-reliability {
  padding: 12px 14px;
  border: 1px solid #e6dbc7;
  border-radius: 12px;
  background: #fffdf8;
}
.cf-rel-top {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  margin-bottom: 10px;
}
.cf-stage,
.cf-signal {
  display: inline-block;
  padding: 3px 9px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 600;
}
.cf-stage--no_data,
.cf-stage--insufficient {
  background: #f2ebe0;
  color: #7b6a52;
}
.cf-stage--observing {
  background: #fff2d6;
  color: #8a5a16;
}
.cf-stage--preliminary {
  background: #e6f2e6;
  color: #2e6a3d;
}
.cf-signal--positive {
  background: #e1f2e4;
  color: #24673a;
}
.cf-signal--not_supported {
  background: #fbe5e1;
  color: #a13a2c;
}
.cf-signal--neutral {
  background: #eee9df;
  color: #6f6556;
}
.cf-muted {
  font-size: 12px;
  color: #7d6f5b;
}
.cf-kpi-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(180px, 1fr));
  gap: 10px;
  margin-bottom: 8px;
}
.cf-kpi {
  display: flex;
  flex-direction: column;
  gap: 3px;
  padding: 10px 12px;
  border: 1px solid #eadfce;
  border-radius: 10px;
  background: #faf5ea;
}
.cf-kpi-label {
  font-size: 12px;
  color: #81725c;
}
.cf-kpi strong {
  font-size: 20px;
  font-variant-numeric: tabular-nums;
}
.cf-kpi-sub {
  font-size: 11px;
  line-height: 1.45;
  color: #8e7f69;
}
.cf-disclaimer {
  margin: 8px 0 0;
  font-size: 11px;
  line-height: 1.55;
  color: #988871;
}
.cf-concept-list {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin: 10px 0;
}
.cf-concept-card {
  padding: 8px 10px;
  border: 1px solid #e7dcc8;
  border-radius: 9px;
  background: #fffdf8;
}
.cf-concept-name {
  font-size: 13px;
  font-weight: 600;
  color: #3a2f20;
}
.cf-concept-name small {
  font-weight: 400;
  color: #95856e;
}
.cf-concept-meta {
  margin-top: 2px;
  font-size: 11px;
  color: #897a64;
}
.cf-table-wrap {
  overflow-x: auto;
  border: 1px solid #e6dbc8;
  border-radius: 10px;
  background: #fffdf8;
}
.cf-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 12px;
}
.cf-table th {
  position: sticky;
  top: 0;
  z-index: 1;
  padding: 8px 7px;
  border-bottom: 1px solid #e1d4be;
  background: #f6f0e4;
  color: #6f604b;
  font-weight: 600;
  text-align: left;
  white-space: nowrap;
}
.cf-table td {
  padding: 7px 7px;
  border-bottom: 1px solid #f0e8da;
  vertical-align: top;
}
.cf-table tbody tr:last-child td {
  border-bottom: 0;
}
.cf-row-top td {
  background: #fffaf0;
}
.cf-num {
  text-align: right;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}
.cf-rank {
  color: #8f7d61;
  font-weight: 600;
}
.cf-stock-name {
  font-weight: 600;
  white-space: nowrap;
}
.cf-code {
  margin-top: 1px;
  color: #93846f;
  font-size: 11px;
}
.cf-concept-tag {
  display: inline-block;
  padding: 2px 6px;
  border-radius: 6px;
  background: #f1e9d8;
  color: #5c4c35;
  white-space: nowrap;
}
.cf-multi {
  margin-top: 3px;
  color: #978771;
  font-size: 11px;
}
.cf-score {
  font-weight: 700;
  color: #3a2e1d;
}
.cf-limit-tag {
  display: inline-block;
  margin-left: 4px;
  padding: 1px 4px;
  border-radius: 4px;
  background: #f6ded8;
  color: #a33a2b;
  font-size: 10px;
}
.cf-col-reason {
  min-width: 250px;
  max-width: 360px;
  line-height: 1.55;
  color: #6f6250;
}
.cf-reason-line + .cf-reason-line {
  margin-top: 2px;
}
.cf-col-validation {
  min-width: 120px;
  white-space: nowrap;
}
.cf-val-ret {
  font-weight: 700;
  font-size: 13px;
}
.cf-val-sub {
  margin-top: 2px;
  font-size: 11px;
}
.cf-val-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  margin-top: 4px;
}
.cf-tag-win,
.cf-tag-loss {
  padding: 1px 5px;
  border-radius: 4px;
  font-size: 10px;
}
.cf-tag-win {
  background: #e4f2e5;
  color: #2d6b3e;
}
.cf-tag-loss {
  background: #fbe6e2;
  color: #a13d2f;
}
.cf-pending {
  color: #9a8b74;
  font-size: 11px;
}
.cf-up {
  color: #b3342c;
}
.cf-down {
  color: #2c7a4b;
}
.cf-empty {
  padding: 18px 12px;
  border: 1px dashed #dccfba;
  border-radius: 10px;
  color: #8c7c65;
  font-size: 13px;
  text-align: center;
}
.cf-empty--page {
  margin-top: 20px;
}
.cf-table--history td,
.cf-table--history th {
  padding: 6px 8px;
}
.cf-foot-note {
  margin: 8px 0 0;
  font-size: 11px;
  line-height: 1.55;
  color: #9a8a73;
}
@media (max-width: 900px) {
  .cf-paper {
    padding: 16px 16px 28px;
  }
  .cf-kpi-grid {
    grid-template-columns: repeat(2, minmax(140px, 1fr));
  }
}
@media (max-width: 600px) {
  .concept-follow-page {
    padding-left: 16px;
    padding-right: 16px;
  }
  .cf-kpi-grid {
    grid-template-columns: 1fr;
  }
}
</style>
