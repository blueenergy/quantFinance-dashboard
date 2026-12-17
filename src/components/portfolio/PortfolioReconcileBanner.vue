<template>
  <section v-if="hasDrift" class="reconcile-banner is-drift">
    <div class="reconcile-head">
      <strong>{{ driftTitle }}</strong>
    </div>
    <p class="muted">
      <template v-if="lineageBookDiffs.length">
        各血缘账本合计比券商持仓多：可能是历史跨血缘卖出未归因，或某条血缘账本过期。
        下单前请确认，避免一键清仓动用其他策略的份额。
      </template>
      <template v-else>
        系统账本比券商实时持仓多：可能是券商端已卖出但成交尚未同步，或账本记了未成交的卖出。
        下单前请确认，避免卖出超过实际可卖数量。
      </template>
      <span v-if="reconcileData?.account_synced_at">
        · 券商同步于 {{ formatSyncedAt(reconcileData.account_synced_at) }}
      </span>
    </p>
    <div v-if="diffs.length" class="table-wrap">
      <table class="lineup-table">
        <thead>
          <tr>
            <th>代码</th>
            <th>名称</th>
            <th>账本股数</th>
            <th>券商股数</th>
            <th>差异</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="row in diffs" :key="row.symbol">
            <td>{{ row.symbol }}</td>
            <td>{{ row.name || '-' }}</td>
            <td>{{ row.ledger_shares }}</td>
            <td>{{ row.account_shares }}</td>
            <td :class="row.diff > 0 ? 'pos' : 'neg'">{{ formatShareDelta(row.diff) }}</td>
          </tr>
        </tbody>
      </table>
    </div>
    <div v-if="lineageBookDiffs.length" class="table-wrap">
      <p v-if="diffs.length" class="group-label">血缘合计差异</p>
      <table class="lineup-table">
        <thead>
          <tr>
            <th>代码</th>
            <th>名称</th>
            <th>血缘合计股数</th>
            <th>券商股数</th>
            <th>差异</th>
            <th>类型</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="row in lineageBookDiffs" :key="row.symbol">
            <td>{{ row.symbol }}</td>
            <td>{{ row.name || '-' }}</td>
            <td>{{ row.lineage_shares }}</td>
            <td>{{ row.account_shares }}</td>
            <td :class="row.diff > 0 ? 'pos' : 'neg'">{{ formatShareDelta(row.diff) }}</td>
            <td>{{ lineageKindLabel(row.kind) }}</td>
          </tr>
        </tbody>
      </table>
    </div>
  </section>
</template>

<script setup>
import { computed } from 'vue'
import { formatShareDelta } from '../../composables/usePortfolioPlanFormat'
import { formatSyncedAt } from '../../utils/portfolioOverviewFormat'

const props = defineProps({
  reconcileData: { type: Object, default: null },
})

// Only negative gaps alarm: the strategy ledger claims more shares than the
// broker actually holds. A broker position larger than the ledger is manual or
// outside shares and is intentionally not shown on the strategy overview.
const diffs = computed(() => props.reconcileData?.diffs || [])
const lineageBookDiffs = computed(() => props.reconcileData?.lineage_book_diffs || [])
const hasDrift = computed(() => diffs.value.length > 0 || lineageBookDiffs.value.length > 0)
const driftTitle = computed(() => (
  lineageBookDiffs.value.length && !diffs.value.length
    ? '⚠ 血缘账本合计与券商持仓不一致'
    : '⚠ 系统账本与券商实时持仓不一致'
))
const lineageKindLabel = (kind) => (
  kind === 'lineage_excess'
    ? '血缘多计'
    : kind || '-'
)
</script>

<style scoped>
.reconcile-banner {
  background: #f9fafb;
  border: 1px solid #d1d5db;
  border-radius: 10px;
  margin-bottom: 16px;
  padding: 14px 16px;
}

.reconcile-banner.is-drift {
  background: #fef2f2;
  border-color: #fca5a5;
}

.reconcile-head {
  align-items: center;
  display: flex;
  gap: 12px;
  justify-content: space-between;
  margin-bottom: 6px;
}

.reconcile-actions {
  align-items: center;
  display: flex;
  gap: 8px;
}

.toggle {
  background: transparent;
  border-color: #9ca3af;
  color: #374151;
  font-size: 13px;
  padding: 4px 8px;
}

.reconcile-head strong {
  color: #374151;
}

.reconcile-banner.is-drift .reconcile-head strong {
  color: #b91c1c;
}

.muted {
  color: #374151;
  font-size: 13px;
  margin: 0;
}

.table-wrap {
  background: #fff;
  border: 1px solid #d1d5db;
  border-radius: 8px;
  margin-top: 10px;
  overflow-x: auto;
}

.group-label {
  background: #f3f4f6;
  color: #374151;
  font-size: 13px;
  font-weight: 600;
  margin: 0;
  padding: 8px 12px;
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
  font-size: 13px;
  font-weight: 600;
}

tbody tr:hover td {
  background: #f9fafb;
}

.pos {
  color: #047857;
  font-weight: 600;
}

.neg {
  color: #b91c1c;
  font-weight: 600;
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

button:disabled {
  border-color: #9ca3af;
  color: #6b7280;
  cursor: not-allowed;
}
</style>
