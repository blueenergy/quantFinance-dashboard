<template>
  <section class="portfolio-board">
    <div class="board-toolbar">
      <div class="board-filters" role="group" aria-label="组合筛选">
        <button
          v-for="item in filters"
          :key="item.id"
          type="button"
          class="filter-chip"
          :class="{ active: activeFilter === item.id }"
          @click="activeFilter = item.id"
        >
          {{ item.label }}<span class="chip-count">{{ counts[item.id] }}</span>
        </button>
      </div>
      <div class="board-actions">
        <span v-if="loadedAt" class="updated-at">更新于 {{ loadedAt }}</span>
        <button type="button" class="refresh-btn" :disabled="loading" @click="$emit('refresh')">
          <span v-if="loading" class="spinner" />
          {{ loading ? '加载中…' : '刷新' }}
        </button>
      </div>
    </div>

    <p v-if="error" class="board-error">{{ error }}</p>

    <div v-if="!cards.length && loading" class="board-empty">正在加载组合卡片…</div>
    <div v-else-if="!cards.length" class="board-empty">当前没有可展示的组合。</div>
    <div v-else-if="!visibleCards.length" class="board-empty">该筛选下暂无组合。</div>
    <div v-else class="board-grid">
      <PortfolioCard
        v-for="card in visibleCards"
        :key="cardKey(card)"
        :card="card"
        :display-name="displayNames.get(cardKey(card)) || ''"
        @select="$emit('select', $event)"
      />
    </div>

    <p v-if="cards.length" class="board-note">
      绩效由当前血缘日频权益计算：最大回撤自初始本金起算，年化收益按自然日折算（不足 7 天显示 -），
      波动/Sharpe 按 252 交易日年化、无风险利率 0。
    </p>
  </section>
</template>

<script setup>
import { computed, ref } from 'vue'
import PortfolioCard from './PortfolioCard.vue'
import { resolveCardDisplayNames } from '../../utils/portfolioOverviewFormat'

const props = defineProps({
  cards: { type: Array, default: () => [] },
  loading: { type: Boolean, default: false },
  error: { type: String, default: '' },
  loadedAt: { type: String, default: '' },
})

defineEmits(['refresh', 'select'])

const filters = [
  { id: 'active', label: '活跃' },
  { id: 'all', label: '全部' },
  { id: 'live', label: '实盘' },
  { id: 'paper', label: '纸面' },
  { id: 'paused', label: '已暂停' },
]
// 默认只看活跃（未暂停）的血缘；已暂停默认隐藏，点「全部」或「已暂停」可见。
const activeFilter = ref('active')
const displayNames = computed(() => resolveCardDisplayNames(props.cards))

const counts = computed(() => ({
  active: props.cards.filter((card) => !card.paused).length,
  all: props.cards.length,
  live: props.cards.filter((card) => card.execution_venue === 'live').length,
  paper: props.cards.filter((card) => card.execution_venue === 'paper').length,
  paused: props.cards.filter((card) => card.paused).length,
}))

const visibleCards = computed(() => {
  let rows = props.cards.slice()
  if (activeFilter.value === 'active') {
    rows = rows.filter((card) => !card.paused)
  } else if (activeFilter.value === 'live') {
    rows = rows.filter((card) => card.execution_venue === 'live')
  } else if (activeFilter.value === 'paper') {
    rows = rows.filter((card) => card.execution_venue === 'paper')
  } else if (activeFilter.value === 'paused') {
    rows = rows.filter((card) => card.paused)
  }
  return rows.sort(compareCards)
})

function compareCards(left, right) {
  const venueRank = (card) => (card.execution_venue === 'live' ? 0 : 1)
  if (venueRank(left) !== venueRank(right)) return venueRank(left) - venueRank(right)
  const leftDate = String(left.last_base_date || '')
  const rightDate = String(right.last_base_date || '')
  if (leftDate !== rightDate) return rightDate.localeCompare(leftDate)
  return String(left.strategy_name || left.strategy_template_id || '')
    .localeCompare(String(right.strategy_name || right.strategy_template_id || ''), 'zh-CN')
}

function cardKey(card) {
  return `${card.strategy_template_id}:${card.params_hash}`
}
</script>

<style scoped>
.portfolio-board {
  margin-top: 10px;
}

.board-toolbar {
  align-items: center;
  display: flex;
  flex-wrap: wrap;
  gap: 10px 16px;
  justify-content: space-between;
  margin-bottom: 14px;
}

.board-filters {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.filter-chip {
  background: #fff;
  border: 1px solid #cbd5e1;
  border-radius: 999px;
  color: #334155;
  cursor: pointer;
  font-size: 12.5px;
  padding: 5px 12px;
}

.filter-chip:hover {
  border-color: #94a3b8;
}

.filter-chip.active {
  background: #111827;
  border-color: #111827;
  color: #fff;
}

.chip-count {
  margin-left: 6px;
  opacity: 0.7;
}

.board-actions {
  align-items: center;
  display: flex;
  gap: 10px;
}

.updated-at {
  color: #94a3b8;
  font-size: 12px;
}

.refresh-btn {
  align-items: center;
  background: #fff;
  border: 1px solid #111827;
  border-radius: 4px;
  color: #111827;
  cursor: pointer;
  display: inline-flex;
  font-weight: 500;
  gap: 6px;
  padding: 7px 12px;
}

.refresh-btn:disabled {
  border-color: #9ca3af;
  color: #6b7280;
  cursor: not-allowed;
}

.spinner {
  animation: spin 0.8s linear infinite;
  border: 2px solid #cbd5e1;
  border-radius: 50%;
  border-top-color: #4f46e5;
  height: 12px;
  width: 12px;
}

@keyframes spin {
  to { transform: rotate(360deg); }
}

.board-error {
  background: #fef2f2;
  border: 1px solid #fecaca;
  border-radius: 6px;
  color: #991b1b;
  font-size: 13px;
  margin: 0 0 12px;
  padding: 9px 12px;
}

.board-empty {
  color: #64748b;
  font-size: 13px;
  padding: 28px 0;
  text-align: center;
}

.board-grid {
  display: grid;
  gap: 14px;
  grid-template-columns: repeat(auto-fill, minmax(300px, 1fr));
}

.board-note {
  color: #94a3b8;
  font-size: 11.5px;
  line-height: 1.6;
  margin: 14px 0 0;
}

@media (max-width: 640px) {
  .board-grid {
    grid-template-columns: 1fr;
  }
}
</style>
