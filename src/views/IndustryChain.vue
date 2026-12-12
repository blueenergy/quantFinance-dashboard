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
              :stroke="edge.relation === 'recycle_of' ? '#ef4444' : '#94a3b8'"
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
              fill="#ffffff"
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
        <template v-if="selectedNode">
          <h3>
            {{ selectedNode.name }}
            <span class="tag">{{ selectedNode.layer_name }}</span>
          </h3>
          <p class="muted">{{ selectedNode.id }} · {{ selectedNode.io_sector || '无部门' }}</p>

          <h4>公司映射（{{ selectedNode.companies.length }}）</h4>
          <div
            v-for="company in selectedNode.companies"
            :key="company.ts_code"
            class="company"
            :class="{ low: (company.confidence ?? 1) <= 0.7 }"
          >
            <span>{{ company.ts_code }} {{ company.name }}</span>
            <span>{{ formatConfidence(company.confidence) }}</span>
          </div>
          <p v-if="!selectedNode.companies.length" class="muted">无公司映射</p>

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
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { getChain, getChainList } from '../api/chain'

const pageRef = ref(null)
const isFullscreen = ref(false)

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

const nodes = computed(() => payload.value?.nodes || [])
const edges = computed(() => payload.value?.edges || [])
const byId = computed(() => {
  const map = {}
  nodes.value.forEach((node) => { map[node.id] = node })
  return map
})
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

function formatConfidence(value) {
  return value == null ? '-' : Number(value).toFixed(2)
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
  } catch (loadError) {
    error.value = loadError?.message || '产业链数据加载失败'
  } finally {
    loading.value = false
  }
}

async function onChainChange() {
  const [chain, version] = chainKey.value.split('|')
  if (!chain || !version) return
  loading.value = true
  error.value = ''
  selectedId.value = null
  try {
    payload.value = await getChain(chain, version)
  } catch (loadError) {
    error.value = loadError?.message || '产业链数据加载失败'
  } finally {
    loading.value = false
  }
}

onMounted(() => {
  document.addEventListener('fullscreenchange', syncFullscreen)
  load()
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
  display: flex;
  justify-content: space-between;
  padding: 4px 0;
  border-bottom: 1px dashed #e2e8f0;
  font-size: 12px;
  color: #0f172a;
}
.company.low {
  color: #b45309;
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
</style>
