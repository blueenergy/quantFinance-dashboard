<template>
  <section class="chain-page" ref="pageRef" :class="{ 'is-fullscreen': isFullscreen }">
    <header class="chain-header">
      <div class="titles">
        <h2>{{ title }}</h2>
        <p class="muted">{{ summaryText }}</p>
      </div>
      <div class="controls">
        <select v-model="chainKey" class="chain-select" @change="onChainChange">
          <option
            v-for="chain in chains"
            :key="`${chain.chain}|${chain.version}`"
            :value="`${chain.chain}|${chain.version}`"
          >
            {{ chain.chain }} {{ chain.version }}
          </option>
        </select>
        <input v-model="query" type="search" placeholder="搜索节点 / 公司 / 代码" />
        <label><input v-model="onlyCovered" type="checkbox" /> 只看有公司的节点</label>
        <button class="ghost-btn" type="button" @click="toggleFullscreen">
          {{ isFullscreen ? '退出全屏' : '全屏' }}
        </button>
      </div>
      <div class="legend">
        <span v-for="(color, layer) in layerColors" :key="layer">
          <i class="dot" :style="{ background: color }"></i>L{{ layer }}
        </span>
        <span><i class="dot empty"></i>无公司节点</span>
      </div>
    </header>

    <div class="sim-bar">
      <span class="sim-title">事件模拟</span>
      <select
        v-if="chainEvents.length"
        v-model="selectedEventId"
        class="chain-select"
        @change="onEventPick"
      >
        <option value="">历史事件对照…</option>
        <option v-for="event in chainEvents" :key="event.event_id" :value="event.event_id">
          {{ event.name }}（{{ event.date }}）
        </option>
      </select>
      <select v-model="simNodeId" class="chain-select" @change="clearSimulation">
        <option value="">选择冲击节点</option>
        <option v-for="node in nodes" :key="node.id" :value="node.id">
          {{ node.name }} ({{ node.id }})
        </option>
      </select>
      <select v-model="simType" class="chain-select">
        <option value="supply">供给冲击</option>
        <option value="cost">成本冲击</option>
        <option value="price">价格冲击</option>
      </select>
      <label class="sim-shock">
        <input v-model.number="simShockPct" type="number" min="0.1" max="200" step="0.5" />
        %
      </label>
      <button class="ghost-btn primary" type="button" :disabled="!simNodeId || simLoading" @click="runSimulation">
        {{ simLoading ? '模拟中…' : '模拟' }}
      </button>
      <button v-if="simResult" class="ghost-btn" type="button" @click="clearSimulation">清除</button>
      <span v-if="simError" class="sim-error">{{ simError }}</span>
      <span v-if="simResult" class="sim-meta">
        到达 {{ simResult.nodes_reached }} 个节点 ·
        {{ simTypeLabel(simResult.shock_type) }} {{ formatPct(simResult.shock) }}
      </span>
      <span v-if="simResult" class="sim-legend">
        <i class="dot impact-pos"></i>受益
        <i class="dot impact-neg"></i>承压
      </span>
    </div>

    <div v-if="loading" class="state">产业链图谱加载中…</div>
    <div v-else-if="error" class="state error">{{ error }}</div>
    <div v-else-if="!payload" class="state">暂无产业链数据</div>

    <div v-else class="chain-body">
      <div class="canvas-wrap">
        <svg
          :width="width"
          :height="height"
          :viewBox="`0 0 ${width} ${height}`"
          @click="clearSelection"
        >
          <defs>
            <marker
              id="chain-arrow"
              viewBox="0 0 10 10"
              refX="9"
              refY="5"
              markerWidth="6"
              markerHeight="6"
              orient="auto"
            >
              <path d="M0,0 L10,5 L0,10 z" fill="#94a3b8" />
            </marker>
          </defs>

          <g>
            <path
              v-for="edge in edges"
              :key="`${edge.from}->${edge.to}`"
              :d="edgePath(edge)"
              fill="none"
              :stroke="edgeStroke(edge)"
              :stroke-width="edgeWidth(edge)"
              :stroke-dasharray="edge.relation === 'recycle_of' ? '5 4' : ''"
              marker-end="url(#chain-arrow)"
              :opacity="edgeOpacity(edge)"
            />
          </g>

          <g
            v-for="node in nodes"
            :key="node.id"
            :transform="`translate(${position(node).x},${position(node).y})`"
            class="chain-node"
            @click.stop="selectNode(node.id)"
          >
            <rect
              :width="NODE_W"
              :height="NODE_H"
              rx="8"
              :fill="nodeFill(node)"
              :stroke="node.covered ? layerColor(node.layer) : '#ef4444'"
              :stroke-width="nodeOpacity(node) > 0.5 ? 2 : 1"
              :stroke-dasharray="node.covered ? '' : '4 3'"
              :opacity="nodeOpacity(node)"
            />
            <text x="10" y="20" font-size="13" fill="#0f172a" :opacity="nodeOpacity(node)">
              {{ node.name }}
            </text>
            <text x="10" y="38" font-size="10" fill="#64748b" :opacity="nodeOpacity(node)">
              {{ node.companies.length }} 家 · {{ node.io_sector || '无部门' }}
            </text>
            <text
              v-if="nodeFutures(node.id).length"
              :x="NODE_W - 10"
              y="38"
              text-anchor="end"
              font-size="9"
              font-weight="600"
              :fill="nodeFutures(node.id)[0].pct_chg >= 0 ? '#b91c1c' : '#15803d'"
              :opacity="nodeOpacity(node)"
            >
              {{ nodeFutures(node.id)[0].name }} {{ formatFuturesPct(nodeFutures(node.id)[0].pct_chg) }}<tspan
                v-if="nodeFutures(node.id).length > 1"
                font-size="8"
              > +{{ nodeFutures(node.id).length - 1 }}</tspan>
            </text>
            <text
              v-if="simImpact(node.id) !== null"
              :x="NODE_W - 26"
              y="20"
              text-anchor="end"
              font-size="11"
              font-weight="600"
              :fill="simImpact(node.id) >= 0 ? '#b91c1c' : '#15803d'"
              :opacity="nodeOpacity(node)"
            >
              {{ formatPct(simImpact(node.id)) }}
            </text>
            <circle
              :cx="NODE_W - 14"
              cy="14"
              r="6"
              :fill="layerColor(node.layer)"
              :opacity="nodeOpacity(node)"
            />
          </g>
        </svg>
      </div>

      <aside class="detail-panel">
        <template v-if="simResult">
          <h3>事件模拟结果</h3>
          <p class="muted">
            冲击 {{ simResult.event_name }}（{{ simResult.event_node }}） ·
            {{ simTypeLabel(simResult.shock_type) }} {{ formatPct(simResult.shock) }} ·
            到达 {{ simResult.nodes_reached }} 个节点
          </p>

          <h4>按环节累计</h4>
          <div v-for="(value, stage) in simResult.by_stage" :key="`stage-${stage}`" class="impact-row">
            <span>{{ stage }}</span>
            <span :class="value >= 0 ? 'impact-pos-text' : 'impact-neg-text'">{{ formatPct(value) }}</span>
          </div>

          <template v-if="selectedEvent">
            <h4>模型 vs 实测（{{ selectedEvent.name }}）</h4>
            <table class="compare-table">
              <thead>
                <tr>
                  <th>环节</th>
                  <th>模型</th>
                  <th>实测 DiD</th>
                  <th>方向</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="row in comparisonRows" :key="`cmp-${row.stage}`">
                  <td>{{ row.stage }}</td>
                  <td :class="row.model >= 0 ? 'impact-pos-text' : 'impact-neg-text'">
                    {{ formatPct(row.model) }}
                  </td>
                  <td :class="row.realized >= 0 ? 'impact-pos-text' : 'impact-neg-text'">
                    {{ row.realized === null ? '-' : `${row.realized.toFixed(2)}pp` }}
                    <small v-if="row.n" class="muted">(n={{ row.n }})</small>
                  </td>
                  <td>
                    <span v-if="row.agree === null" class="muted">—</span>
                    <span v-else-if="row.agree" class="agree-yes">✓</span>
                    <span v-else class="agree-no">✗</span>
                  </td>
                </tr>
              </tbody>
            </table>
            <p class="muted hint">
              模型为节点累计冲击（相对值，pass-through 0.6）；实测为该环节公司平均 DiD（毛利率变化，pp）。
              两者量级不可直接比，只比方向。来源：{{ selectedEvent.realized_source || 'pilot report' }}。
            </p>
          </template>

          <div class="ai-block">
            <div class="ai-head">
              <h4>AI 解读</h4>
              <button
                class="ghost-btn primary"
                type="button"
                :disabled="interpretLoading"
                @click="runInterpretation"
              >
                {{ interpretLoading ? (interpretStage || '处理中…') : (interpretText ? '重新解读' : '用大白话解释') }}
              </button>
            </div>
            <p v-if="interpretError" class="sim-error">{{ interpretError }}</p>
            <div v-if="interpretText" class="ai-explain" v-html="explanationHtml"></div>
            <p v-if="interpretText && interpretMeta" class="muted hint">
              {{ interpretMeta }}{{ selectedEvent ? ' · 已对照历史实测，只比方向，不比幅度' : ' · 本次为假设冲击，没有历史实测对照' }}
            </p>
          </div>

          <h4>受影响节点（前 {{ topImpacts.length }}）</h4>
          <div
            v-for="row in topImpacts"
            :key="`impact-${row.node_id}`"
            class="impact-row clickable"
            :class="{ active: row.node_id === selectedId }"
            @click="selectNode(row.node_id)"
          >
            <span>{{ row.name }}<small class="muted"> · {{ row.stage }}</small></span>
            <span :class="row.impact >= 0 ? 'impact-pos-text' : 'impact-neg-text'">
              {{ formatPct(row.impact) }}
            </span>
          </div>
          <p class="muted hint">
            红=受益（涨价），绿=承压（成本上升）；浅色为传导衰减后的间接影响。再次点「清除」退出模拟。
          </p>
        </template>

        <template v-if="selectedNode">
          <h3>
            {{ selectedNode.name }}
            <span class="tag">{{ selectedNode.layer_name }}</span>
          </h3>
          <p class="muted">{{ selectedNode.id }} · {{ selectedNode.io_sector || '无部门' }}</p>

          <template v-if="selectedImpact">
            <h4>模拟冲击</h4>
            <p class="muted">
              影响 {{ formatPct(selectedImpact.impact) }} ·
              {{ selectedImpact.stage }} · 深度 {{ selectedImpact.depth }}
            </p>
            <div class="edge-row">路径：{{ selectedImpact.path.map(nodeName).join(' → ') }}</div>
          </template>

          <template v-if="selectedNodeFutures.length">
            <h4>关联期货（近 5 日异动）</h4>
            <div
              v-for="move in selectedNodeFutures"
              :key="`fut-${move.ts_code}-${move.trade_date}`"
              class="impact-row clickable"
              role="button"
              tabindex="0"
              @click="openFuturesKline(move.ts_code)"
              @keyup.enter="openFuturesKline(move.ts_code)"
            >
              <span>{{ move.name }}（{{ move.ts_code }}） · {{ move.trade_date }}<span
                v-if="move.move_days > 1"
                class="muted"
              > · 近5日异动 {{ move.move_days }} 次</span></span>
              <span :class="move.pct_chg >= 0 ? 'impact-pos-text' : 'impact-neg-text'">
                {{ formatFuturesPct(move.pct_chg) }}
              </span>
            </div>
            <p class="muted hint">来源 quant_data.fut_daily 商品期货主力日线；点击品种可跳到期货 K 线。</p>
          </template>

          <h4>公司映射（{{ selectedNode.companies.length }}）</h4>
          <div
            v-for="company in selectedNode.companies"
            :key="company.ts_code"
            class="company"
            :class="{ low: (company.confidence ?? 1) <= 0.7 }"
          >
            <div class="company-main">
              <span>{{ company.ts_code }} {{ company.name }}</span>
              <span class="company-conf" title="公司映射置信度">{{ formatConfidence(company.confidence) }}</span>
            </div>
            <div class="company-shares">
              <template v-if="hasShare(company)">
                <span v-if="sharePeriodLabel(company.profit_share_period || company.revenue_share_period)" class="muted">
                  {{ sharePeriodLabel(company.profit_share_period || company.revenue_share_period) }}
                </span>
                <span>收入 {{ formatShare(company.revenue_share) }}</span>
                <span>利润 {{ formatShare(company.profit_share) }}</span>
              </template>
              <span v-else class="muted">主营占比未填</span>
            </div>
          </div>
          <p v-if="!selectedNode.companies.length" class="muted">无公司映射</p>
          <p v-else class="muted hint">
            右列为映射置信度；收入/利润占比来自年报分部披露（利润为毛利口径，非净利润），未填表示暂无已回填的年报数据。
          </p>

          <h4>出边（{{ outgoing.length }}）</h4>
          <div v-for="edge in outgoing" :key="`out-${edge.to}`" class="edge-row">
            → {{ nodeName(edge.to) }} · w={{ formatWeight(edge.weight) }} · io={{ formatIo(edge.io) }}
          </div>
          <p v-if="!outgoing.length" class="muted">无出边</p>

          <h4>入边（{{ incoming.length }}）</h4>
          <div v-for="edge in incoming" :key="`in-${edge.from}`" class="edge-row">
            ← {{ nodeName(edge.from) }} · w={{ formatWeight(edge.weight) }}
          </div>
          <p v-if="!incoming.length" class="muted">无入边</p>

          <p class="muted hint">
            已高亮 {{ outgoing.length + incoming.length }} 条关联边；再次点击同一节点或空白处取消。
          </p>
        </template>
        <p v-else class="muted">点击节点查看公司映射与关联边。</p>
      </aside>
    </div>
  </section>
</template>

<script setup>
import { computed, inject, onBeforeUnmount, onMounted, ref } from 'vue'
import { getChain, getChainEvents, getChainList, getInterpretTask, interpretChain, simulateChain } from '../api/chain'
import { getCommodityMoves } from '../api/futures'

const pageRef = ref(null)
const isFullscreen = ref(false)
const shellSwitchTab = inject('shellSwitchTab', null)
const commodityMoves = ref([])

const NODE_W = 210
const NODE_H = 48
const GAP_Y = 66
const LAYER_GAP = 270
const MARGIN_X = 40
const MARGIN_Y = 60
const LAYER_COLORS = {
  0: '#f59e0b',
  1: '#3b82f6',
  2: '#10b981',
  3: '#8b5cf6',
  4: '#ef4444',
}

const payload = ref(null)
const chains = ref([])
const chainKey = ref('')
const loading = ref(false)
const error = ref('')
const query = ref('')
const onlyCovered = ref(false)
const selectedId = ref(null)

const simNodeId = ref('')
const simType = ref('supply')
const simShockPct = ref(5)
const simResult = ref(null)
const simLoading = ref(false)
const simError = ref('')
const chainEvents = ref([])
const selectedEventId = ref('')
const interpretText = ref('')
const interpretMeta = ref('')
const interpretStage = ref('')
const interpretLoading = ref(false)
const interpretError = ref('')
let interpretRun = 0
const SIM_META = { supply: '供给冲击', cost: '成本冲击', price: '价格冲击' }
const STAGE_ORDER = ['upstream', 'miner', 'smelter', 'supplier', 'fabricator']

const nodes = computed(() => payload.value?.nodes || [])
const edges = computed(() => payload.value?.edges || [])
const currentChain = computed(() => (chainKey.value.split('|')[0] || ''))
const byId = computed(() => {
  const map = {}
  nodes.value.forEach((node) => { map[node.id] = node })
  return map
})
const nodeFuturesMap = computed(() => {
  const map = {}
  const chain = currentChain.value
  if (!chain) return map
  commodityMoves.value.forEach((move) => {
    const link = move.chain_link
    if (!link || link.chain !== chain || !link.node_id) return
    if (!map[link.node_id]) map[link.node_id] = []
    map[link.node_id].push(move)
  })
  return map
})
function nodeFutures(nodeId) {
  return nodeFuturesMap.value[nodeId] || []
}
const selectedNodeFutures = computed(() => (
  selectedId.value ? nodeFutures(selectedId.value) : []
))
const layerColors = LAYER_COLORS

const positions = computed(() => {
  const counters = {}
  const map = {}
  nodes.value.forEach((node) => {
    const index = counters[node.layer] || 0
    counters[node.layer] = index + 1
    map[node.id] = {
      x: MARGIN_X + node.layer * LAYER_GAP,
      y: MARGIN_Y + index * GAP_Y,
    }
  })
  return map
})

const width = computed(() => {
  const maxLayer = Math.max(0, ...nodes.value.map((node) => node.layer))
  return MARGIN_X * 2 + maxLayer * LAYER_GAP + NODE_W
})

const height = computed(() => {
  const counts = {}
  nodes.value.forEach((node) => { counts[node.layer] = (counts[node.layer] || 0) + 1 })
  const maxCount = Math.max(1, ...Object.values(counts))
  return MARGIN_Y * 2 + maxCount * GAP_Y
})

const title = computed(() => (
  payload.value ? `${payload.value.chain} ${payload.value.version} 产业链图谱` : '产业链图谱'
))

const summaryText = computed(() => {
  const summary = payload.value?.summary
  if (!summary) return ''
  return `${summary.nodes} 节点 · ${summary.edges} 边 · ${summary.companies} 家公司 · 空节点 ${summary.empty_nodes} · 低置信度映射 ${summary.low_confidence}`
})

const selectedNode = computed(() => (
  selectedId.value ? byId.value[selectedId.value] || null : null
))

const neighbors = computed(() => {
  const result = new Set()
  if (!selectedId.value) return result
  edges.value.forEach((edge) => {
    if (edge.from === selectedId.value || edge.to === selectedId.value) {
      result.add(edge.from)
      result.add(edge.to)
    }
  })
  result.delete(selectedId.value)
  return result
})

const outgoing = computed(() => (
  selectedId.value ? edges.value.filter((edge) => edge.from === selectedId.value) : []
))
const incoming = computed(() => (
  selectedId.value ? edges.value.filter((edge) => edge.to === selectedId.value) : []
))

const impactById = computed(() => {
  const map = {}
  ;(simResult.value?.impacts || []).forEach((row) => { map[row.node_id] = row })
  return map
})
const maxAbsImpact = computed(() => {
  const values = (simResult.value?.impacts || []).map((row) => Math.abs(row.impact))
  return values.length ? Math.max(...values) : 0
})
const topImpacts = computed(() => {
  const eventNode = simResult.value?.event_node
  return (simResult.value?.impacts || [])
    .filter((row) => row.node_id !== eventNode)
    .slice(0, 10)
})
const selectedImpact = computed(() => (
  selectedId.value ? impactById.value[selectedId.value] || null : null
))
const selectedEvent = computed(() => (
  chainEvents.value.find((event) => event.event_id === selectedEventId.value) || null
))
const comparisonRows = computed(() => {
  const event = selectedEvent.value
  if (!event || !simResult.value) return []
  const model = simResult.value.by_stage || {}
  const realized = event.realized_by_stage || {}
  const counts = event.realized_n || {}
  const stages = STAGE_ORDER.filter(
    (stage) => stage in model || stage in realized,
  )
  return stages.map((stage) => {
    const modelValue = model[stage]
    const realizedValue = realized[stage]
    let agree = null
    if (modelValue !== undefined && realizedValue !== undefined && realizedValue !== null) {
      agree = Math.sign(modelValue) === Math.sign(realizedValue)
        || (modelValue === 0 && realizedValue === 0)
    }
    return {
      stage,
      model: modelValue ?? 0,
      realized: realizedValue === undefined ? null : realizedValue,
      n: counts[stage] || 0,
      agree,
    }
  })
})

const explanationHtml = computed(() => formatExplanation(interpretText.value))

function formatExplanation(text) {
  if (!text) return ''
  const escaped = text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
  return escaped
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/\n/g, '<br>')
}

function simImpact(nodeId) {
  const row = impactById.value[nodeId]
  return row ? row.impact : null
}

function nodeFill(node) {
  const value = simImpact(node.id)
  if (value === null || !maxAbsImpact.value) return '#ffffff'
  const strength = Math.min(1, Math.abs(value) / maxAbsImpact.value)
  const alpha = 0.12 + strength * 0.5
  return value >= 0 ? `rgba(220, 38, 38, ${alpha})` : `rgba(22, 163, 74, ${alpha})`
}

function simTypeLabel(value) {
  return SIM_META[value] || value
}

function formatPct(value) {
  if (value === null || value === undefined) return '-'
  const pct = value * 100
  return `${pct >= 0 ? '+' : ''}${pct.toFixed(2)}%`
}

function formatFuturesPct(value) {
  if (value === null || value === undefined || Number.isNaN(Number(value))) return '-'
  const pct = Number(value)
  return `${pct >= 0 ? '+' : ''}${pct.toFixed(2)}%`
}

function openFuturesKline(tsCode) {
  if (!tsCode) return
  try {
    sessionStorage.setItem('futuresKlinePreselect', tsCode)
  } catch {
    // sessionStorage may be unavailable in private mode; still switch tab.
  }
  if (shellSwitchTab) shellSwitchTab('futures-kline')
}

async function loadCommodityMoves() {
  try {
    const body = await getCommodityMoves({ lookback_days: 5, move_threshold_pct: 3, top_n: 20 })
    commodityMoves.value = Array.isArray(body?.moves) ? body.moves : []
  } catch {
    commodityMoves.value = []
  }
}

function position(node) {
  return positions.value[node.id] || { x: 0, y: 0 }
}

function layerColor(layer) {
  return LAYER_COLORS[layer] || '#64748b'
}

function nodeName(nodeId) {
  return byId.value[nodeId]?.name || nodeId
}

function searchMatches(node) {
  const raw = query.value.trim()
  if (!raw) return true
  const lower = raw.toLowerCase()
  return (
    node.id.toLowerCase().includes(lower)
    || (node.name || '').includes(raw)
    || node.companies.some((company) => (
      (company.name || '').includes(raw)
      || (company.ts_code || '').toLowerCase().includes(lower)
    ))
  )
}

function nodeOpacity(node) {
  if (!searchMatches(node)) return 0.12
  if (onlyCovered.value && !node.covered) return 0.12
  if (selectedId.value && node.id !== selectedId.value && !neighbors.value.has(node.id)) {
    return 0.12
  }
  return 1
}

function edgeIncident(edge) {
  return Boolean(selectedId.value)
    && (edge.from === selectedId.value || edge.to === selectedId.value)
}

function edgeOpacity(edge) {
  if (edgeIncident(edge)) return 0.95
  if (selectedId.value) return 0.05
  const from = byId.value[edge.from]
  const to = byId.value[edge.to]
  const raw = query.value.trim()
  const matches = !raw
    || (from && ((from.name || '').includes(raw) || from.id.toLowerCase().includes(raw.toLowerCase())))
    || (to && ((to.name || '').includes(raw) || to.id.toLowerCase().includes(raw.toLowerCase())))
  const coveredOk = !onlyCovered.value || (from?.covered || to?.covered)
  return matches && coveredOk ? 0.55 : 0.05
}

function edgeWidth(edge) {
  const base = 1 + (edge.weight || 0) * 3
  return edgeIncident(edge) ? Math.max(2.5, base * 1.8) : base
}

function edgePath(edge) {
  const from = position(byId.value[edge.from])
  const to = position(byId.value[edge.to])
  const x1 = from.x + NODE_W
  const y1 = from.y + NODE_H / 2
  const x2 = to.x
  const y2 = to.y + NODE_H / 2
  const dx = Math.max(40, (x2 - x1) / 2)
  return `M ${x1} ${y1} C ${x1 + dx} ${y1}, ${x2 - dx} ${y2}, ${x2} ${y2}`
}

function selectNode(nodeId) {
  selectedId.value = selectedId.value === nodeId ? null : nodeId
}

function clearSelection() {
  selectedId.value = null
}

function edgeStroke(edge) {
  if (edge.relation === 'recycle_of') return '#ef4444'
  const targetImpact = simImpact(edge.to)
  if (simResult.value && targetImpact !== null) {
    return targetImpact >= 0 ? '#dc2626' : '#16a34a'
  }
  return '#94a3b8'
}

function clearSimulation() {
  simResult.value = null
  simError.value = ''
  selectedEventId.value = ''
  interpretText.value = ''
  interpretMeta.value = ''
  interpretStage.value = ''
  interpretError.value = ''
  interpretRun += 1
  interpretLoading.value = false
}

function clearInterpretation() {
  interpretText.value = ''
  interpretMeta.value = ''
  interpretStage.value = ''
  interpretError.value = ''
  interpretRun += 1
  interpretLoading.value = false
}

async function runInterpretation() {
  if (!simResult.value) return
  const [chain, version] = chainKey.value.split('|')
  if (!chain) return
  const run = ++interpretRun
  interpretLoading.value = true
  interpretError.value = ''
  interpretText.value = ''
  interpretMeta.value = ''
  interpretStage.value = '提交中…'
  try {
    const task = await interpretChain(chain, version, {
      node_id: simResult.value.event_node,
      shock: simResult.value.shock,
      shock_type: simResult.value.shock_type,
      pass_through: simResult.value.pass_through || 0.6,
      max_depth: 6,
      event_id: selectedEventId.value || null,
    })
    const taskId = task?.task_id
    if (!taskId) throw new Error('解读任务创建失败')
    const result = await waitForInterpretation(taskId, run)
    if (run !== interpretRun || !result) return
    const explanation = result?.explanation || ''
    if (!explanation) throw new Error('AI 没有返回可读的解读内容')
    interpretText.value = explanation
    interpretMeta.value = result?.model || ''
  } catch (interpretFailure) {
    if (run !== interpretRun) return
    interpretText.value = ''
    interpretMeta.value = ''
    interpretError.value = interpretFailure?.message || 'AI 解读失败'
  } finally {
    if (run === interpretRun) {
      interpretLoading.value = false
      interpretStage.value = ''
    }
  }
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

async function waitForInterpretation(taskId, run) {
  const started = Date.now()
  while (Date.now() - started < 120000) {
    if (run !== interpretRun) return null
    const detail = await getInterpretTask(taskId)
    const status = detail?.task_meta?.status || ''
    if (status === 'completed' || status === 'completed_with_parse_error') {
      return detail?.base_result || null
    }
    if (status === 'failed') {
      throw new Error(detail?.task_meta?.error || 'AI 解读失败')
    }
    interpretStage.value = status === 'processing' ? '生成中…' : '排队中…'
    await sleep(2000)
  }
  throw new Error('AI 解读超时，请稍后重试')
}

async function onEventPick() {
  const event = selectedEvent.value
  if (!event) {
    clearSimulation()
    return
  }
  simNodeId.value = event.shocked_node
  simType.value = event.shock_type || 'supply'
  simShockPct.value = Math.round((event.shock || 0) * 10000) / 100
  await runSimulation()
}

async function runSimulation() {
  if (!simNodeId.value) return
  const [chain, version] = chainKey.value.split('|')
  if (!chain) return
  simLoading.value = true
  simError.value = ''
  clearInterpretation()
  try {
    const shock = Number(simShockPct.value) / 100
    if (!Number.isFinite(shock) || shock <= 0) {
      throw new Error('冲击幅度需大于 0')
    }
    simResult.value = await simulateChain(chain, version, {
      node_id: simNodeId.value,
      shock,
      shock_type: simType.value,
      pass_through: 0.6,
      max_depth: 6,
    })
  } catch (simFailure) {
    simResult.value = null
    simError.value = simFailure?.message || '模拟失败'
  } finally {
    simLoading.value = false
  }
}

function formatConfidence(value) {
  return value == null ? '-' : Number(value).toFixed(2)
}

function hasShare(company) {
  return company.revenue_share != null || company.profit_share != null
}

function formatShare(value) {
  if (value === null || value === undefined) return '—'
  return `${(Number(value) * 100).toFixed(2)}%`
}

function sharePeriodLabel(period) {
  if (!period) return ''
  const text = String(period)
  if (/^\d{8}$/.test(text)) {
    const year = text.slice(0, 4)
    const monthDay = text.slice(4)
    if (monthDay === '1231') return `${year} 年报`
    if (monthDay === '0630') return `${year} 中报`
    if (monthDay === '0930') return `${year} 三季报`
    if (monthDay === '0331') return `${year} 一季报`
    return `${year} 财报`
  }
  return text
}

function formatWeight(value) {
  return value == null ? '-' : Number(value).toFixed(2)
}

function formatIo(value) {
  return value == null ? '-' : Number(value).toFixed(4)
}

function syncFullscreen() {
  isFullscreen.value = Boolean(document.fullscreenElement)
}

async function toggleFullscreen() {
  try {
    if (document.fullscreenElement) {
      await document.exitFullscreen()
      return
    }
    if (pageRef.value?.requestFullscreen) {
      await pageRef.value.requestFullscreen()
      return
    }
  } catch {
    // Fall through to the CSS overlay when the API is unavailable/denied.
  }
  isFullscreen.value = !isFullscreen.value
}

async function load() {
  loading.value = true
  error.value = ''
  try {
    const list = await getChainList()
    chains.value = Array.isArray(list) ? list : []
    if (!chains.value.length) {
      payload.value = null
      return
    }
    const first = chains.value[0]
    chainKey.value = `${first.chain}|${first.version}`
    payload.value = await getChain(first.chain, first.version)
    await loadEvents(first.chain, first.version)
  } catch (loadError) {
    error.value = loadError?.message || '产业链数据加载失败'
  } finally {
    loading.value = false
  }
}

async function loadEvents(chain, version) {
  try {
    const result = await getChainEvents(chain, version)
    chainEvents.value = result?.events || []
  } catch {
    chainEvents.value = []
  }
}

async function onChainChange() {
  const [chain, version] = chainKey.value.split('|')
  if (!chain || !version) return
  loading.value = true
  error.value = ''
  selectedId.value = null
  simNodeId.value = ''
  chainEvents.value = []
  clearSimulation()
  try {
    payload.value = await getChain(chain, version)
    await loadEvents(chain, version)
  } catch (loadError) {
    error.value = loadError?.message || '产业链数据加载失败'
  } finally {
    loading.value = false
  }
}

onMounted(() => {
  document.addEventListener('fullscreenchange', syncFullscreen)
  load()
  loadCommodityMoves()
})

onBeforeUnmount(() => {
  document.removeEventListener('fullscreenchange', syncFullscreen)
  if (document.fullscreenElement) {
    document.exitFullscreen().catch(() => {})
  }
})
</script>

<style scoped>
.chain-page {
  padding: 16px 20px 24px;
  background: #f8fafc;
  min-height: 100%;
}
.chain-header {
  background: #ffffff;
  border: 1px solid #e2e8f0;
  border-radius: 10px;
  padding: 14px 18px;
}
.titles h2 {
  margin: 0 0 4px;
  font-size: 18px;
  color: #0f172a;
}
.muted {
  color: #64748b;
  font-size: 12px;
  margin: 0;
}
.controls {
  display: flex;
  gap: 16px;
  align-items: center;
  margin-top: 10px;
  flex-wrap: wrap;
}
.controls input[type='search'] {
  width: 260px;
  padding: 6px 10px;
  border: 1px solid #e2e8f0;
  border-radius: 6px;
  font-size: 13px;
}
.chain-select {
  padding: 6px 10px;
  border: 1px solid #e2e8f0;
  border-radius: 6px;
  font-size: 13px;
  background: #ffffff;
  color: #0f172a;
}
.ghost-btn {
  padding: 6px 12px;
  border: 1px solid #e2e8f0;
  border-radius: 6px;
  background: #ffffff;
  color: #0f172a;
  font-size: 13px;
  cursor: pointer;
}
.ghost-btn:hover {
  border-color: #94a3b8;
}
.chain-page:fullscreen {
  background: #f8fafc;
  overflow: auto;
}
.chain-page.is-fullscreen {
  position: fixed;
  inset: 0;
  z-index: 2000;
  overflow: auto;
}
.chain-page:fullscreen .chain-body,
.chain-page.is-fullscreen .chain-body {
  min-height: calc(100vh - 150px);
}
.chain-page:fullscreen .canvas-wrap,
.chain-page.is-fullscreen .canvas-wrap {
  min-height: calc(100vh - 190px);
}
.chain-page:fullscreen .detail-panel,
.chain-page.is-fullscreen .detail-panel {
  max-height: calc(100vh - 190px);
}
.controls label {
  font-size: 13px;
  color: #64748b;
}
.legend {
  display: flex;
  gap: 12px;
  margin-top: 8px;
  font-size: 12px;
  color: #64748b;
  flex-wrap: wrap;
}
.legend span {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}
.dot {
  width: 10px;
  height: 10px;
  border-radius: 3px;
  display: inline-block;
}
.dot.empty {
  background: #ffffff;
  border: 1.5px dashed #ef4444;
}
.state {
  padding: 32px;
  color: #64748b;
}
.state.error {
  color: #b91c1c;
}
.chain-body {
  display: flex;
  gap: 16px;
  margin-top: 16px;
  align-items: flex-start;
}
.canvas-wrap {
  flex: 1;
  overflow: auto;
  background: #ffffff;
  border: 1px solid #e2e8f0;
  border-radius: 10px;
}
.chain-node {
  cursor: pointer;
}
.detail-panel {
  width: 340px;
  flex: none;
  background: #ffffff;
  border: 1px solid #e2e8f0;
  border-radius: 10px;
  padding: 14px;
  max-height: 72vh;
  overflow: auto;
}
.detail-panel h3 {
  margin: 0 0 6px;
  font-size: 15px;
  color: #0f172a;
}
.detail-panel h4 {
  margin: 14px 0 6px;
  font-size: 12px;
  color: #334155;
}
.tag {
  display: inline-block;
  margin-left: 6px;
  padding: 0 6px;
  border-radius: 4px;
  font-size: 11px;
  background: #eef2ff;
  color: #4338ca;
}
.company {
  padding: 6px 0;
  border-bottom: 1px dashed #e2e8f0;
  font-size: 12px;
  color: #0f172a;
}
.company-main {
  display: flex;
  justify-content: space-between;
  gap: 8px;
}
.company-conf {
  flex: none;
  color: #475569;
}
.company.low {
  color: #b45309;
}
.company.low .company-conf {
  color: #b45309;
}
.company-shares {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 3px;
  font-size: 11px;
  color: #475569;
}
.edge-row {
  font-size: 12px;
  padding: 4px 0;
  border-bottom: 1px dashed #e2e8f0;
  color: #334155;
}
.hint {
  margin-top: 12px;
}
.sim-bar {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-top: 10px;
  padding: 10px 14px;
  background: #ffffff;
  border: 1px solid #e2e8f0;
  border-radius: 10px;
  flex-wrap: wrap;
}
.sim-title {
  font-size: 13px;
  font-weight: 600;
  color: #0f172a;
}
.sim-shock {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 13px;
  color: #475569;
}
.sim-shock input {
  width: 76px;
  padding: 5px 8px;
  border: 1px solid #e2e8f0;
  border-radius: 6px;
  font-size: 13px;
}
.ghost-btn.primary {
  border-color: #2563eb;
  color: #ffffff;
  background: #2563eb;
}
.ghost-btn.primary:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}
.sim-error {
  font-size: 12px;
  color: #b91c1c;
}
.sim-meta {
  font-size: 12px;
  color: #64748b;
}
.sim-legend {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  color: #64748b;
}
.dot.impact-pos {
  background: #dc2626;
}
.dot.impact-neg {
  background: #16a34a;
}
.impact-row {
  display: flex;
  justify-content: space-between;
  gap: 8px;
  padding: 4px 0;
  border-bottom: 1px dashed #e2e8f0;
  font-size: 12px;
  color: #0f172a;
}
.impact-row.clickable {
  cursor: pointer;
}
.impact-row.clickable:hover {
  background: #f1f5f9;
}
.impact-row.active {
  background: #eef2ff;
}
.impact-pos-text {
  color: #b91c1c;
  font-weight: 600;
}
.impact-neg-text {
  color: #15803d;
  font-weight: 600;
}
.ai-block {
  margin-top: 14px;
  padding: 10px 12px;
  border: 1px solid #dbeafe;
  border-radius: 8px;
  background: #f8fbff;
}
.ai-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}
.ai-head h4 {
  margin: 0;
}
.ai-explain {
  margin-top: 8px;
  font-size: 13px;
  line-height: 1.75;
  color: #1e293b;
}
.ai-explain strong {
  color: #0f172a;
}
.compare-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 12px;
}
.compare-table th {
  text-align: left;
  font-weight: 600;
  color: #475569;
  padding: 4px 6px 4px 0;
  border-bottom: 1px solid #e2e8f0;
}
.compare-table td {
  padding: 4px 6px 4px 0;
  border-bottom: 1px dashed #e2e8f0;
}
.agree-yes {
  color: #15803d;
  font-weight: 700;
}
.agree-no {
  color: #b91c1c;
  font-weight: 700;
}
</style>
