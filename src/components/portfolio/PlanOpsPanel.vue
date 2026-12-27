<template>
  <section v-if="visible" class="plan-ops-card">
    <div class="plan-ops-header">
      <div>
        <h3>计划执行操作</h3>
        <p class="muted">
          当前操作 plan：<code>{{ shortPlanId(planId) }}</code>
          · {{ planStatus || '-' }}
          · {{ executionModeLabel }}
        </p>
        <p class="plan-id-row">
          <span class="label">完整 plan_id</span>
          <code>{{ planId || '-' }}</code>
          <button type="button" class="link-button" :disabled="!planId" @click="copyPlanId">
            {{ copyLabel }}
          </button>
        </p>
      </div>
      <span class="funding-badge" :class="`mode-${executionVenue}`">
        {{ executionVenueLabel }}
      </span>
    </div>

    <p v-if="scoreSnapshotStale" class="watermark-warning">
      评分快照 {{ overlay?.score_snapshot_date || '-' }}，最新评分 {{ overlay?.latest_score_date || '-' }}
      <template v-if="overlay?.score_snapshot_age_days != null">（已过期 {{ overlay.score_snapshot_age_days }} 天）</template>
      · 排名与价格可能已变化，发布时将按最新价重算股数
    </p>

    <div v-if="isPaper" class="plan-ops-actions">
      <button
        type="button"
        :disabled="paperExecuteLoading || !canExecutePaperNow"
        :title="paperExecuteReadyText"
        @click="$emit('execute-paper')"
      >
        {{ paperExecuteLoading ? '执行中…' : '立即执行 Paper' }}
      </button>
      <span class="muted">{{ paperExecuteReadyText }}</span>
    </div>

    <div v-else class="plan-ops-actions">
      <select
        :value="selectedLiveAccountId"
        :disabled="Boolean(boundLiveAccountId)"
        @change="$emit('update:selectedLiveAccountId', $event.target.value)"
      >
        <option value="">请选择账户</option>
        <option v-for="account in liveAccountOptions" :key="account.id" :value="account.id">
          {{ account.label }}
        </option>
      </select>
      <span v-if="boundLiveAccountId" class="muted">
        该血缘已绑定此账户，不可切换
      </span>
      <div v-if="boundLiveAccountId && selectedLiveAccountId && selectedLiveAccountId !== boundLiveAccountId" class="warning-text">
        当前所选账户与血缘绑定账户不一致，发布会被拒绝
      </div>
      <div v-if="selectedLiveAccountNotReady" class="warning-text">
        账户未就绪：{{ selectedLiveAccountOption?.reason || '配置未完成' }}，发布会被拒绝
      </div>
      <template v-if="!hasPublishedLiveSignals">
        <!-- One entry point only: publish always goes through the repriced
             preview modal. A separate confirm button here could send live
             signals without anyone seeing the repriced order sheet. -->
        <button
          type="button"
          :disabled="livePublishLoading || !selectedLiveAccountId || !canPublishLiveSignals || selectedLiveAccountNotReady"
          @click="$emit('preview-publish')"
        >
          {{ livePublishLoading ? '预检中…' : '发布实盘信号' }}
        </button>
      </template>
      <template v-else>
        <input
          :value="remainderReason"
          class="reason-input"
          type="text"
          placeholder="补单原因（可选，写入审计日志）"
          @input="$emit('update:remainderReason', $event.target.value)"
        >
        <label
          class="partial-toggle"
          title="不勾：有一笔被风控拦下就整批不发；勾上：发通过的，跳过被拦的"
        >
          <input
            :checked="allowPartialRemainder"
            type="checkbox"
            @change="$emit('update:allowPartialRemainder', $event.target.checked)"
          >
          允许部分补单
        </label>
        <button
          type="button"
          title="按当前价重算每只票的缺口，只算不发"
          :disabled="remainderLoading || !selectedLiveAccountId || selectedLiveAccountNotReady"
          @click="$emit('preview-remainder')"
        >
          {{ remainderLoading ? '预检中…' : '补单预检' }}
        </button>
        <button
          type="button"
          title="真正写入 plan_topup 信号并交给 QMT 执行"
          :disabled="remainderLoading || !selectedLiveAccountId || !canConfirmRemainder || selectedLiveAccountNotReady"
          @click="$emit('confirm-remainder')"
        >
          确认补单
        </button>
        <span class="ops-hint">预检只算不发；确认补单才真发信号</span>
      </template>
    </div>

    <details v-if="!isPaper && hasPublishedLiveSignals" class="ops-help">
      <summary>补单的三个操作分别做什么？</summary>
      <ul>
        <li>
          <strong>补单预检</strong>：按当前价逐只重算缺口（计划目标 − 该血缘已持有），
          受单票预算和可用现金封顶、按整手取整，并跑一遍风控。只读，<strong>不下单</strong>。
        </li>
        <li>
          <strong>允许部分补单</strong>：被风控拦下一部分标的时怎么处理 ——
          不勾则<strong>全有或全无</strong>；勾上则发通过的、跳过被拦的。
          现金口径不明或账户级拦截，勾了也会整单拦住。
        </li>
        <li>
          <strong>确认补单</strong>：真正写入 <code>plan_topup</code> 信号交给 QMT 执行，
          并记录补单原因、操作人和被替换的原委托号。
        </li>
        <li>
          三者都只补原计划<strong>没成交的差额，不重新选股</strong>；
          该票还有在途委托时会自动跳过，不会重复发。
        </li>
      </ul>
    </details>

    <div class="plan-ops-actions cancel-plan-row">
      <button
        type="button"
        class="danger"
        :disabled="cancelPlanLoading || !canCancelCurrentPlan"
        :title="cancelPlanReadyText"
        @click="$emit('cancel-plan')"
      >
        {{ cancelPlanLoading ? '作废中…' : '作废当前计划' }}
      </button>
      <span class="muted">{{ cancelPlanReadyText }}</span>
    </div>

    <div v-if="pendingItems.length" class="pending-plan-items">
      <div class="pending-plan-header">
        <div>
          <h4>待发布/待执行计划标的</h4>
          <p class="muted">当前 approved plan 的目标列表；发布/执行前请确认买卖方向和目标股数。</p>
        </div>
        <div class="pending-plan-side">
          <div class="pending-plan-summary">
            <span class="tag-buy">买 {{ pendingSummary.buy }}</span>
            <span class="tag-sell">卖 {{ pendingSummary.sell }}</span>
            <span class="tag-hold">持有 {{ pendingSummary.hold }}</span>
          </div>
          <button
            type="button"
            class="secondary"
            :disabled="llmRiskLoading || !planId || !pendingItems.length"
            @click="$emit('rerun-llm-risk')"
          >
            {{ llmRiskLoading ? 'AI 风险/机会分析运行中…' : '运行 AI 风险/机会分析' }}
          </button>
        </div>
      </div>
      <p v-if="llmRiskSummary" class="llm-risk-summary" :class="`status-${llmRiskSummary.status || 'completed'}`">
        AI风险/机会：<template v-if="llmRiskSummary.source === 'ledger'">个股台账</template>
        <template v-else>{{ llmRiskStatusText(llmRiskSummary.status) }}</template>
        · {{ llmRiskSummary.industry_count || 0 }}行业 / {{ llmRiskSummary.symbol_count || 0 }}标的
        <span v-if="llmRiskSummary.status === 'completed_with_failures'"> · 部分行业失败，已展示可用结果</span>
      </p>
      <PlanItemsTable mode="pending" :items="pendingItems" :overlay="overlay" compact />
    </div>

    <div v-if="remainderPreview" class="risk-report">
      <p v-if="remainderCashUsageText" class="muted">{{ remainderCashUsageText }}</p>
      <p>
        可补 {{ remainderActionableCount }} 项，阻断 {{ remainderPreview.risk_report?.blocked_count ?? 0 }} 条
        <span v-if="remainderPreview.account_synced === false" class="warning-text">账户未同步持仓，无法补单</span>
      </p>
      <p v-if="remainderBlockers.length" class="warning-text">
        {{ remainderBlockers.slice(0, 8).join(' / ') }}
      </p>
      <p v-if="allowPartialRemainder && remainderSkipped.length" class="warning-text">
        部分补单：将补 {{ remainderPublishableCount }} 条，跳过 {{ remainderSkipped.length }} 条被拦标的（{{ remainderSkipped.map((row) => row.symbol).join('、') }}）
      </p>
      <div v-if="remainderRows.length" class="table-wrap compact risk-report-table">
        <table>
          <thead>
            <tr>
              <th>股票</th>
              <th>方向</th>
              <th>目标</th>
              <th>计划持仓</th>
              <th>缺口</th>
              <th>补单量</th>
              <th>预估金额</th>
              <th>说明</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="row in remainderRows" :key="row.symbol" :class="{ blocked: !row.actionable }">
              <td>{{ row.name || row.symbol }}</td>
              <td>{{ row.action || '-' }}</td>
              <td>{{ row.target_shares ?? '-' }}</td>
              <td :title="`账户聚合持仓：${row.account_current_shares ?? '-'}`">
                {{ row.baseline_current_shares ?? row.account_current_shares ?? '-' }}
              </td>
              <td>{{ row.gap_shares ?? 0 }}</td>
              <td>{{ row.topup_shares ?? 0 }}</td>
              <td>{{ money(row.estimated_amount) }}</td>
              <td class="risk-reasons">
                <span v-if="!row.reasons?.length">-</span>
                <span
                  v-for="reason in row.reasons"
                  v-else
                  :key="`${row.symbol}-${reason}`"
                  class="risk-chip"
                  :title="reason"
                >
                  {{ remainderReasonText(reason) }}
                </span>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  </section>
</template>

<script setup>
import { computed, ref } from 'vue'
import PlanItemsTable from './PlanItemsTable.vue'
import { money, remainderReasonText } from '../../composables/usePortfolioPlanFormat'
import { copyTextToClipboard } from '../../utils/clipboard'

const props = defineProps({
  visible: { type: Boolean, default: false },
  planId: { type: String, default: '' },
  planStatus: { type: String, default: '' },
  executionModeLabel: { type: String, default: '' },
  executionVenue: { type: String, default: '' },
  executionVenueLabel: { type: String, default: '' },
  overlay: { type: Object, default: null },
  scoreSnapshotStale: { type: Boolean, default: false },
  isPaper: { type: Boolean, default: false },
  canExecutePaperNow: { type: Boolean, default: false },
  paperExecuteReadyText: { type: String, default: '' },
  paperExecuteLoading: { type: Boolean, default: false },
  selectedLiveAccountId: { type: String, default: '' },
  boundLiveAccountId: { type: String, default: '' },
  liveAccountOptions: { type: Array, default: () => [] },
  canPublishLiveSignals: { type: Boolean, default: false },
  hasPublishedLiveSignals: { type: Boolean, default: false },
  livePublishLoading: { type: Boolean, default: false },
  livePublishBlockers: { type: Array, default: () => [] },
  allowPartialPublish: { type: Boolean, default: false },
  canCancelCurrentPlan: { type: Boolean, default: false },
  cancelPlanReadyText: { type: String, default: '' },
  cancelPlanLoading: { type: Boolean, default: false },
  pendingItems: { type: Array, default: () => [] },
  pendingSummary: { type: Object, default: () => ({ buy: 0, sell: 0, hold: 0 }) },
  llmRiskSummary: { type: Object, default: null },
  llmRiskLoading: { type: Boolean, default: false },
  remainderPreview: { type: Object, default: null },
  remainderRows: { type: Array, default: () => [] },
  remainderActionableCount: { type: Number, default: 0 },
  remainderBlockers: { type: Array, default: () => [] },
  remainderSkipped: { type: Array, default: () => [] },
  remainderPublishableCount: { type: Number, default: 0 },
  canConfirmRemainder: { type: Boolean, default: false },
  allowPartialRemainder: { type: Boolean, default: false },
  remainderLoading: { type: Boolean, default: false },
  remainderReason: { type: String, default: '' },
})

const selectedLiveAccountOption = computed(() => (
  props.liveAccountOptions.find((account) => account.id === props.selectedLiveAccountId) || null
))
const selectedLiveAccountNotReady = computed(() => (
  Boolean(selectedLiveAccountOption.value && !selectedLiveAccountOption.value.ready)
))

const remainderCashUsageText = computed(() => {
  const preview = props.remainderPreview
  if (!preview) return ''
  const hasPlan =
    preview.plan_available_cash != null ||
    preview.lineage_book_cash != null ||
    preview.frozen_buy_cash != null
  const hasBroker = preview.broker_available_cash != null
  if (!hasPlan && !hasBroker) return ''
  const parts = []
  if (hasPlan) {
    const frozen =
      preview.frozen_buy_cash != null && Number(preview.frozen_buy_cash) > 0
        ? `，冻结 ${money(preview.frozen_buy_cash)}`
        : ''
    parts.push(
      `计划可用现金 ${money(preview.plan_available_cash ?? preview.available_cash)}（账本 ${money(preview.lineage_book_cash)}${frozen}）`,
    )
  }
  if (hasBroker) {
    parts.push(`账户可用现金 ${money(preview.broker_available_cash)}`)
  }
  return parts.join('；')
})

defineEmits([
  'execute-paper',
  'preview-publish',
  'preview-remainder',
  'confirm-remainder',
  'cancel-plan',
  'rerun-llm-risk',
  'update:selectedLiveAccountId',
  'update:remainderReason',
  'update:allowPartialRemainder',
])

const copyState = ref('')
let copyTimer = null
const copyLabel = computed(() => {
  if (copyState.value === 'ok') return '已复制 ✓'
  if (copyState.value === 'fail') return '复制失败'
  return '复制'
})

async function copyPlanId() {
  if (!props.planId) return
  const ok = await copyTextToClipboard(props.planId)
  copyState.value = ok ? 'ok' : 'fail'
  if (copyTimer) clearTimeout(copyTimer)
  copyTimer = setTimeout(() => { copyState.value = '' }, 2000)
}

function shortPlanId(planId) {
  const text = String(planId || '')
  if (!text) return '-'
  if (text.length <= 28) return text
  return `${text.slice(0, 18)}…${text.slice(-8)}`
}

function llmRiskStatusText(status) {
  if (status === 'completed_with_failures') return '部分完成'
  if (status === 'failed') return '失败'
  if (status === 'running') return '运行中'
  return '完成'
}
</script>

<style scoped>
.plan-ops-card {
  background: #fff;
  border: 1px solid #cbd5e1;
  border-radius: 8px;
  margin-bottom: 16px;
  padding: 14px 16px;
}

.plan-ops-header {
  align-items: flex-start;
  display: flex;
  gap: 12px;
  justify-content: space-between;
  margin-bottom: 12px;
}

.plan-ops-header h3 {
  color: #111827;
  font-size: 15px;
  margin: 0 0 4px;
}

.muted {
  color: #374151;
  font-size: 13px;
  margin: 0;
}

.ops-hint {
  color: #64748b;
  font-size: 12px;
}

.ops-help {
  border-top: 1px dashed #cbd5e1;
  color: #374151;
  font-size: 12px;
  margin-top: 4px;
  padding-top: 8px;
}

.ops-help summary {
  color: #2563eb;
  cursor: pointer;
  font-weight: 600;
}

.ops-help ul {
  line-height: 1.6;
  margin: 6px 0 0;
  padding-left: 18px;
}

.ops-help li {
  margin-bottom: 4px;
}

.plan-id-row {
  align-items: center;
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin: 6px 0 0;
}

.plan-id-row .label {
  color: #64748b;
  font-size: 12px;
  font-weight: 600;
}

.plan-id-row code {
  background: #f8fafc;
  border: 1px solid #cbd5e1;
  border-radius: 4px;
  color: #0f172a;
  font-size: 12px;
  padding: 2px 6px;
}

.link-button {
  background: transparent;
  border: 0;
  color: #2563eb;
  cursor: pointer;
  font-size: 12px;
  padding: 2px 4px;
}

.funding-badge {
  border-radius: 999px;
  font-size: 12px;
  font-weight: 600;
  padding: 4px 10px;
}

.funding-badge.mode-live {
  background: #dbeafe;
  color: #1d4ed8;
}

.funding-badge.mode-paper {
  background: #ecfdf5;
  color: #047857;
}

.watermark-warning {
  color: #9a6700;
  font-size: 13px;
}

.plan-ops-actions {
  align-items: center;
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
}

.plan-ops-actions select,
.plan-ops-actions input {
  border: 1px solid #111827;
  border-radius: 4px;
  color: #111827;
  min-height: 36px;
  padding: 8px 10px;
}

.reason-input {
  min-width: 220px;
}

.partial-toggle {
  align-items: center;
  color: #334155;
  display: flex;
  font-size: 13px;
  gap: 6px;
  white-space: nowrap;
}

.cancel-plan-row {
  margin-top: 10px;
}

.pending-plan-items {
  background: #f8fafc;
  border: 1px solid #d1d5db;
  border-radius: 8px;
  margin-top: 12px;
  padding: 12px;
}

.pending-plan-header {
  align-items: flex-start;
  display: flex;
  gap: 12px;
  justify-content: space-between;
  margin-bottom: 10px;
}

.pending-plan-header h4 {
  color: #111827;
  font-size: 14px;
  margin: 0 0 4px;
}

.pending-plan-summary {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.pending-plan-side {
  align-items: flex-end;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.pending-plan-summary span {
  border-radius: 999px;
  color: #fff;
  font-size: 12px;
  font-weight: 700;
  padding: 2px 8px;
  white-space: nowrap;
}

.pending-plan-summary .tag-buy {
  background: #dc2626;
}

.pending-plan-summary .tag-sell {
  background: #16a34a;
}

.pending-plan-summary .tag-hold {
  background: #64748b;
}

.llm-risk-summary {
  background: #eef2ff;
  border: 1px solid #818cf8;
  border-radius: 6px;
  color: #3730a3;
  font-size: 12px;
  font-weight: 600;
  margin: 8px 0;
  padding: 6px 8px;
}

.llm-risk-summary.status-completed_with_failures {
  background: #fffbeb;
  border-color: #f59e0b;
  color: #92400e;
}

.llm-risk-summary.status-failed {
  background: #fef2f2;
  border-color: #f87171;
  color: #991b1b;
}

.risk-report {
  background: #f8fafc;
  border: 1px solid #d1d5db;
  border-radius: 8px;
  margin-top: 12px;
  padding: 12px;
}

.risk-report p {
  margin: 0 0 8px;
}

.warning-text {
  color: #b45309;
  font-size: 13px;
}

.table-wrap {
  background: #fff;
  border: 1px solid #d1d5db;
  border-radius: 8px;
  overflow-x: auto;
}

.table-wrap.compact table {
  font-size: 13px;
}

table {
  border-collapse: collapse;
  width: 100%;
}

th,
td {
  border-bottom: 1px solid #e5e7eb;
  color: #111827;
  padding: 10px 12px;
  text-align: left;
}

th {
  background: #f3f4f6;
  color: #111827;
  font-size: 13px;
  font-weight: 600;
}

tbody tr:hover td {
  background: #f9fafb;
}

.risk-chip {
  background: #fee2e2;
  border: 1px solid #fca5a5;
  border-radius: 4px;
  color: #991b1b;
  display: inline-block;
  font-size: 11px;
  margin-right: 4px;
  padding: 1px 4px;
}

tr.blocked {
  background: #fff5f5;
}

button {
  background: #fff;
  border: 1px solid #111827;
  border-radius: 4px;
  color: #111827;
  cursor: pointer;
  font-weight: 500;
  padding: 8px 10px;
}

button.danger {
  background: #dc2626;
  border-color: #dc2626;
  color: #fff;
}

button:disabled {
  border-color: #9ca3af;
  color: #6b7280;
  cursor: not-allowed;
  opacity: 1;
}
</style>
