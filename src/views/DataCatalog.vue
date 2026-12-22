<template>
  <section class="data-catalog">
    <header class="dc-hero">
      <div class="dc-hero-copy">
        <span class="dc-eyebrow">Data Catalog</span>
        <h1>🗂️ 数据目录</h1>
        <p class="dc-subtitle">
          系统里有哪些数据集合、各自是做什么的、谁在写、谁在读、能活多久。
          文档数 / 大小由 P1 夜间快照提供，不承诺实时。
        </p>
      </div>
      <div class="dc-hero-actions">
        <span class="dc-snapshot" :title="'夜间快照时间：' + runtimeLabel">
          <span class="dc-snapshot-dot" aria-hidden="true"></span>
          运行态 {{ runtimeLabel }}
        </span>
        <button type="button" class="dc-btn" :disabled="loading" @click="refresh">
          {{ loading ? '刷新中…' : '刷新' }}
        </button>
        <button
          v-if="isAdmin"
          type="button"
          class="dc-btn"
          :class="{ 'is-active': showGovernance }"
          @click="toggleGovernance"
        >
          {{ showGovernance ? '返回目录' : '治理视图' }}
        </button>
      </div>
    </header>

    <p v-if="errorMessage" class="dc-alert">{{ errorMessage }}</p>

    <template v-if="!showGovernance">
      <section class="dc-stats">
        <div class="dc-stat">
          <span class="dc-stat-label">目录集合</span>
          <span class="dc-stat-value">{{ catalogSize }}</span>
        </div>
        <div class="dc-stat">
          <span class="dc-stat-label">当前筛选</span>
          <span class="dc-stat-value">{{ total }}</span>
        </div>
        <div class="dc-stat">
          <span class="dc-stat-label">数据库</span>
          <span class="dc-stat-value">{{ databases.length }}</span>
        </div>
        <div class="dc-stat">
          <span class="dc-stat-label">运行态统计</span>
          <span class="dc-stat-value dc-stat-value--time">{{ runtimeLabel }}</span>
        </div>
      </section>

      <section class="dc-toolbar" aria-label="筛选条件">
        <label class="dc-search">
          <span class="dc-search-icon" aria-hidden="true">🔍</span>
          <input
            v-model.trim="filters.q"
            type="search"
            placeholder="搜索集合名 / 标题 / 字段 / 用途"
            @input="onSearchInput"
            @keyup.enter="runSearch"
          />
          <button
            v-if="filters.q"
            type="button"
            class="dc-search-clear"
            aria-label="清空搜索"
            @click="clearSearch"
          >×</button>
        </label>

        <div class="dc-select-group">
          <label class="dc-select">
            <span>域</span>
            <select v-model="filters.domain" @change="loadList">
              <option value="">全部</option>
              <option v-for="domain in domainOptions" :key="domain" :value="domain">
                {{ domainLabel(domain) }}
              </option>
            </select>
          </label>
          <label class="dc-select">
            <span>层</span>
            <select v-model="filters.layer" @change="loadList">
              <option value="">全部</option>
              <option v-for="layer in layerOptions" :key="layer" :value="layer">
                {{ layerLabel(layer) }}
              </option>
            </select>
          </label>
          <label class="dc-select">
            <span>状态</span>
            <select v-model="filters.status" @change="loadList">
              <option value="">全部</option>
              <option v-for="status in statusOptions" :key="status" :value="status">
                {{ statusLabel(status) }}
              </option>
            </select>
          </label>
        </div>

        <button
          v-if="hasActiveFilters"
          type="button"
          class="dc-btn dc-btn--ghost"
          @click="resetFilters"
        >重置筛选</button>
      </section>

      <div class="dc-layout">
        <section class="dc-list-panel">
          <header class="dc-list-head">
            <div class="dc-list-heading">
              <h2>数据集合</h2>
              <p class="dc-muted">
                共 {{ total }} 个，当前显示 {{ items.length }} 个
                <span v-if="loading"> · 正在更新…</span>
              </p>
            </div>
            <div class="dc-db-tabs" role="tablist" aria-label="按数据库筛选">
              <button
                type="button"
                role="tab"
                :aria-selected="!filters.database"
                :class="{ active: !filters.database }"
                @click="setDatabase('')"
              >
                全部 <b>{{ catalogSize }}</b>
              </button>
              <button
                v-for="db in databases"
                :key="db.key"
                type="button"
                role="tab"
                :aria-selected="filters.database === db.key"
                :class="{ active: filters.database === db.key }"
                @click="setDatabase(db.key)"
              >
                {{ db.key }} <b>{{ db.collection_count }}</b>
              </button>
            </div>
          </header>

          <div v-if="loading && !items.length" class="dc-state">
            <span class="dc-spinner" aria-hidden="true"></span>
            正在加载目录…
          </div>
          <p v-else-if="!items.length" class="dc-state">
            没有匹配的集合，试试调整筛选条件。
          </p>
          <div v-else class="dc-groups">
            <section v-for="group in groupedItems" :key="group.database" class="dc-group">
              <header class="dc-group-head">
                <div class="dc-group-title">
                  <span class="dc-db-name">{{ group.database }}</span>
                  <span v-if="databaseTitle(group.database)" class="dc-db-title">
                    {{ databaseTitle(group.database) }}
                  </span>
                </div>
                <span class="dc-group-count">{{ group.items.length }} 个集合</span>
              </header>
              <ul class="dc-rows">
                <li v-for="row in group.items" :key="row.key">
                  <button
                    type="button"
                    class="dc-row"
                    :class="{ selected: selectedEntry && selectedEntry.key === row.key }"
                    @click="openDetail(row)"
                  >
                    <span class="dc-row-main">
                      <span class="dc-row-top">
                        <span class="dc-row-title">{{ row.title }}</span>
                        <span class="dc-pill" :class="statusClass(row.status)">
                          {{ statusLabel(row.status) }}
                        </span>
                      </span>
                      <span class="dc-row-desc">{{ row.description }}</span>
                      <span class="dc-row-meta">
                        <code>{{ row.collection }}</code>
                        <span>{{ domainLabel(row.domain) }}</span>
                        <span>{{ layerLabel(row.layer) }}</span>
                        <span v-if="row.field_count">{{ row.field_count }} 个字段</span>
                        <span v-if="row.owner?.repo">{{ row.owner.repo }}</span>
                      </span>
                    </span>
                    <span class="dc-row-stats">
                      <span class="dc-stat-pair">
                        <b>{{ row.runtime ? formatNumber(row.runtime.doc_count) : '—' }}</b>
                        <em>文档</em>
                      </span>
                      <span class="dc-stat-pair">
                        <b>{{ row.runtime ? formatBytes(row.runtime.data_size_bytes) : '—' }}</b>
                        <em>大小</em>
                      </span>
                      <span class="dc-stat-pair dc-stat-pair--range">
                        <b>{{ dateRangeLabel(row.runtime) }}</b>
                        <em>日期范围</em>
                      </span>
                      <span
                        v-if="row.runtime"
                        class="dc-pill dc-pill--drift"
                        :class="driftClass(row.runtime.drift_status)"
                      >{{ driftLabel(row.runtime.drift_status) }}</span>
                      <span v-else class="dc-pill dc-pill--muted">无快照</span>
                    </span>
                  </button>
                </li>
              </ul>
            </section>
          </div>
          <p v-if="total > items.length" class="dc-note">
            只显示前 {{ items.length }} 个；请用筛选缩小范围。
          </p>
        </section>

        <div
          v-if="selectedEntry"
          class="dc-detail-backdrop"
          @click="selectedEntry = null"
        />
        <aside class="dc-detail" :class="{ 'has-selection': selectedEntry }">
          <template v-if="selectedEntry">
            <header class="dc-detail-head">
              <div class="dc-detail-top">
                <div class="dc-detail-tags">
                  <span class="dc-db-chip">{{ selectedEntry.database }}</span>
                  <span class="dc-pill" :class="statusClass(selectedEntry.status)">
                    {{ statusLabel(selectedEntry.status) }}
                  </span>
                  <span v-if="detailLoading" class="dc-muted">加载中…</span>
                </div>
                <button
                  type="button"
                  class="dc-close"
                  aria-label="收起详情"
                  @click="selectedEntry = null"
                >✕</button>
              </div>
              <h2>{{ selectedEntry.title }}</h2>
              <code class="dc-detail-key">{{ selectedEntry.key }}</code>
            </header>

            <div class="dc-detail-body">
              <p class="dc-detail-desc">{{ selectedEntry.description }}</p>

              <div class="dc-used-for">
                <span class="dc-used-label">用途</span>
                <p>{{ selectedEntry.used_for || '—' }}</p>
              </div>

              <div class="dc-meta-grid">
                <div class="dc-meta-item">
                  <span class="dc-meta-label">所有者</span>
                  <span class="dc-meta-value">{{ ownerRepo(selectedEntry) }}</span>
                </div>
                <div class="dc-meta-item">
                  <span class="dc-meta-label">域 / 层</span>
                  <span class="dc-meta-value">
                    {{ domainLabel(selectedEntry.domain) }} / {{ layerLabel(selectedEntry.layer) }}
                  </span>
                </div>
                <div class="dc-meta-item">
                  <span class="dc-meta-label">粒度</span>
                  <span class="dc-meta-value">{{ selectedEntry.grain || '—' }}</span>
                </div>
                <div class="dc-meta-item">
                  <span class="dc-meta-label">日期字段</span>
                  <span class="dc-meta-value">
                    {{ selectedEntry.date_field || '—' }}（{{ selectedEntry.date_kind || '—' }}）
                  </span>
                </div>
                <div class="dc-meta-item">
                  <span class="dc-meta-label">保留策略</span>
                  <span class="dc-meta-value">{{ retentionLabel(selectedEntry.retention) }}</span>
                </div>
                <div class="dc-meta-item">
                  <span class="dc-meta-label">敏感级别</span>
                  <span class="dc-meta-value">{{ selectedEntry.sensitivity || '—' }}</span>
                </div>
                <div class="dc-meta-item">
                  <span class="dc-meta-label">审阅</span>
                  <span class="dc-meta-value">{{ reviewLabel(selectedEntry.reviewed) }}</span>
                </div>
              </div>

              <section v-if="selectedEntry.caveats?.length" class="dc-section">
                <h3>口径与坑</h3>
                <ul class="dc-caveats">
                  <li v-for="caveat in selectedEntry.caveats" :key="caveat">{{ caveat }}</li>
                </ul>
              </section>

              <section v-if="selectedEntry.fields?.length" class="dc-section">
                <h3>关键字段</h3>
                <div class="dc-table-wrap">
                  <table class="dc-table">
                    <thead>
                      <tr><th>字段</th><th>类型</th><th>单位</th><th>含义</th></tr>
                    </thead>
                    <tbody>
                      <tr v-for="field in selectedEntry.fields" :key="field.name">
                        <td><code>{{ field.name }}</code></td>
                        <td>{{ field.type || '—' }}</td>
                        <td>{{ field.unit || '—' }}</td>
                        <td>{{ field.meaning }}</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </section>

              <section class="dc-section">
                <h3>来源与去向</h3>
                <div class="dc-lineage-grid">
                  <div class="dc-lineage-col">
                    <span class="dc-meta-label">生产管线</span>
                    <ul v-if="detail.pipelines?.length" class="dc-plain-list">
                      <li v-for="pipeline in detail.pipelines" :key="pipeline.id">
                        <strong>{{ pipeline.label || pipeline.id }}</strong>
                        <span class="dc-muted"> · {{ pipeline.id }}</span>
                        <div v-if="pipeline.schedule_hint" class="dc-muted">
                          {{ pipeline.schedule_hint }}
                        </div>
                      </li>
                    </ul>
                    <span v-else class="dc-muted">未登记 pipeline</span>
                  </div>
                  <div class="dc-lineage-col">
                    <span class="dc-meta-label">消费方</span>
                    <ul v-if="consumerRepos.length" class="dc-plain-list">
                      <li v-for="repo in consumerRepos" :key="repo">{{ repo }}</li>
                    </ul>
                    <span v-else class="dc-muted">未登记消费方</span>
                  </div>
                </div>
              </section>

              <section v-if="detail.runtime" class="dc-section">
                <h3>运行态（夜间快照）</h3>
                <p class="dc-muted dc-runtime-time">截至 {{ detail.runtime.captured_at }}</p>
                <div class="dc-runtime-grid">
                  <div class="dc-runtime-item">
                    <span class="dc-meta-label">文档数</span>
                    <span class="dc-runtime-value">{{ formatNumber(detail.runtime.doc_count) }}</span>
                  </div>
                  <div class="dc-runtime-item">
                    <span class="dc-meta-label">数据大小</span>
                    <span class="dc-runtime-value">{{ formatBytes(detail.runtime.data_size_bytes) }}</span>
                  </div>
                  <div class="dc-runtime-item">
                    <span class="dc-meta-label">索引数</span>
                    <span class="dc-runtime-value">{{ detail.runtime.index_count ?? '—' }}</span>
                  </div>
                  <div class="dc-runtime-item">
                    <span class="dc-meta-label">起始日期</span>
                    <span class="dc-runtime-value">{{ detail.runtime.earliest_date || '—' }}</span>
                  </div>
                  <div class="dc-runtime-item">
                    <span class="dc-meta-label">最新日期</span>
                    <span class="dc-runtime-value">{{ detail.runtime.latest_date || '—' }}</span>
                  </div>
                  <div class="dc-runtime-item">
                    <span class="dc-meta-label">校验</span>
                    <span class="dc-runtime-value">{{ driftLabel(detail.runtime.drift_status) }}</span>
                  </div>
                </div>
                <p v-if="detail.runtime.drift_reasons?.length" class="dc-muted">
                  校验提示：{{ detail.runtime.drift_reasons.join(' / ') }}
                </p>
              </section>
              <p v-else class="dc-muted dc-runtime-note">
                {{ detail.runtime_note || 'P1 夜间快照尚未生成。' }}
              </p>
            </div>
          </template>

          <div v-else class="dc-detail-empty">
            <span class="dc-empty-icon" aria-hidden="true">🗂️</span>
            <h3>选择一个集合</h3>
            <p>点击左侧任意集合，在这里查看它的口径、字段、来源与运行态。</p>
          </div>
        </aside>
      </div>
    </template>

    <section v-else class="dc-governance">
      <div class="dc-gov-head">
        <div>
          <h2>治理视图</h2>
          <p class="dc-subtitle">未知 / 缺失集合、实验库到期与未纳管数据库</p>
        </div>
        <button type="button" class="dc-btn" @click="loadGovernance">刷新治理数据</button>
      </div>

      <section class="dc-stats dc-stats--gov">
        <div class="dc-stat">
          <span class="dc-stat-label">未知集合</span>
          <span class="dc-stat-value">{{ governance.unknown_collections?.length || 0 }}</span>
        </div>
        <div class="dc-stat">
          <span class="dc-stat-label">缺失集合</span>
          <span class="dc-stat-value">{{ governance.missing_collections?.length || 0 }}</span>
        </div>
        <div class="dc-stat">
          <span class="dc-stat-label">实验集合</span>
          <span class="dc-stat-value">{{ governance.experiments?.length || 0 }}</span>
        </div>
        <div class="dc-stat">
          <span class="dc-stat-label">目录校验错误</span>
          <span class="dc-stat-value">{{ governance.catalog_errors?.length || 0 }}</span>
        </div>
        <div class="dc-stat">
          <span class="dc-stat-label">清理 / 复查候选</span>
          <span class="dc-stat-value">{{ governance.cleanup_candidates?.total || 0 }}</span>
        </div>
      </section>

      <p v-if="governance.database_error" class="dc-alert">{{ governance.database_error }}</p>

      <div class="dc-gov-grid">
        <section class="dc-card">
          <header class="dc-card-head">
            <h3>未知集合</h3>
            <span class="dc-muted">Mongo 有、目录无</span>
          </header>
          <ul v-if="governance.unknown_collections?.length" class="dc-chip-list">
            <li v-for="row in governance.unknown_collections?.slice(0, 30)" :key="row.key">
              <code>{{ row.key }}</code>
            </li>
          </ul>
          <p v-else class="dc-muted">无。</p>
          <p v-if="(governance.unknown_collections?.length || 0) > 30" class="dc-note">
            仅显示前 30 个，共 {{ governance.unknown_collections.length }} 个。
          </p>
        </section>

        <section class="dc-card">
          <header class="dc-card-head">
            <h3>缺失集合</h3>
            <span class="dc-muted">目录有、Mongo 无</span>
          </header>
          <ul v-if="governance.missing_collections?.length" class="dc-chip-list">
            <li v-for="key in governance.missing_collections" :key="key">
              <code>{{ key }}</code>
            </li>
          </ul>
          <p v-else class="dc-muted">无。</p>
        </section>
      </div>

      <section class="dc-card">
        <header class="dc-card-head">
          <h3>清理 / 复查候选</h3>
          <span class="dc-muted">只提案，不自动删除</span>
        </header>
        <div class="dc-table-wrap">
          <table class="dc-table">
            <thead>
              <tr><th>集合</th><th>文档数</th><th>大小</th><th>原因</th><th>置信</th><th>最后写入</th></tr>
            </thead>
            <tbody>
              <tr v-for="row in governance.cleanup_candidates?.candidates" :key="row.key">
                <td><code>{{ row.key }}</code></td>
                <td>{{ formatNumber(row.estimated_docs) }}</td>
                <td>{{ formatBytes(row.size_bytes) }}</td>
                <td>{{ (row.reasons || []).join(' / ') }}</td>
                <td><span class="dc-pill" :class="row.confidence">{{ row.confidence }}</span></td>
                <td>{{ row.last_write_at || '—' }}</td>
              </tr>
            </tbody>
          </table>
        </div>
        <p v-if="!governance.cleanup_candidates?.candidates?.length" class="dc-muted">
          暂无高置信清理候选。
        </p>
      </section>

      <section class="dc-card">
        <header class="dc-card-head">
          <h3>实验库（quant_experiment）</h3>
        </header>
        <div class="dc-table-wrap">
          <table class="dc-table">
            <thead>
              <tr><th>集合</th><th>所有者</th><th>状态</th><th>到期</th><th>剩余</th></tr>
            </thead>
            <tbody>
              <tr v-for="row in governance.experiments" :key="row.collection">
                <td><code>{{ row.collection }}</code></td>
                <td>{{ row.owner?.repo || '—' }}</td>
                <td>{{ row.status || '—' }}</td>
                <td>{{ row.expires_at || '—' }}</td>
                <td>
                  <span class="dc-pill" :class="{ expired: row.expired, soon: row.expiring_soon }">
                    {{ row.expired ? '已过期' : `${row.days_left} 天` }}
                  </span>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <p v-if="!governance.experiments?.length" class="dc-muted">暂无实验集合。</p>
      </section>

      <section class="dc-card">
        <header class="dc-card-head">
          <h3>数据库范围</h3>
        </header>
        <ul class="dc-chip-list">
          <li v-for="db in governance.databases" :key="db.name">
            <code>{{ db.name }}</code>
            <span class="dc-muted"> · {{ db.scope }}</span>
          </li>
        </ul>
      </section>
    </section>
  </section>
</template>

<script setup>
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import {
  getCatalogEntry,
  getCatalogGovernance,
  listCatalogDatabases,
  listDataCatalog,
} from '../api/dataCatalog'
import { setAssistantTabDetails } from '../utils/assistantContext.js'

const props = defineProps({
  currentUser: { type: Object, default: null },
})

const DOMAIN_OPTIONS = [
  'market', 'financial', 'index', 'etf', 'sector', 'fund', 'ownership',
  'ml', 'ops', 'reference', 'other',
]
const LAYER_OPTIONS = ['raw', 'derived', 'feature', 'reference', 'ops', 'ml']
const STATUS_OPTIONS = ['active', 'frozen', 'deprecated', 'experiment', 'cleanup_candidate', 'unreviewed']

const items = ref([])
const databases = ref([])
const catalogSize = ref(0)
const total = ref(0)
const loading = ref(false)
const errorMessage = ref('')
const selectedEntry = ref(null)
const detail = ref({})
const detailLoading = ref(false)
const showGovernance = ref(false)
const governance = ref({})

const filters = ref({
  database: '',
  domain: '',
  layer: '',
  status: '',
  q: '',
})

let searchTimer = null

const isAdmin = computed(() => props.currentUser?.is_admin === true)
const domainOptions = DOMAIN_OPTIONS
const layerOptions = LAYER_OPTIONS
const statusOptions = STATUS_OPTIONS
const runtimeCapturedAt = ref(null)
const runtimeLabel = computed(() =>
  runtimeCapturedAt.value ? formatSnapshotTime(runtimeCapturedAt.value) : 'P1 待接入',
)
const consumerRepos = computed(() => selectedEntry.value?.consumers?.repos || [])

const databaseMeta = computed(() => {
  const map = {}
  for (const db of databases.value) {
    if (db?.key) map[db.key] = db
  }
  return map
})

const groupedItems = computed(() => {
  const groups = []
  const byDatabase = new Map()
  for (const row of items.value) {
    const database = row.database || 'other'
    let group = byDatabase.get(database)
    if (!group) {
      group = { database, items: [] }
      byDatabase.set(database, group)
      groups.push(group)
    }
    group.items.push(row)
  }
  return groups
})

const hasActiveFilters = computed(() => Boolean(
  filters.value.database
  || filters.value.domain
  || filters.value.layer
  || filters.value.status
  || filters.value.q,
))

const labels = {
  market: '行情', financial: '财务', index: '指数', etf: 'ETF',
  sector: '板块', fund: '基金', ownership: '股东', ml: '模型',
  ops: '运维', reference: '参考', other: '其他',
  raw: '原始', derived: '派生', feature: '特征', reference_layer: '参考',
  ops_layer: '运维', ml_layer: '模型', experiment: '实验',
  active: '运行中', frozen: '冻结', deprecated: '已弃用',
  cleanup_candidate: '待清理', unreviewed: '未审阅',
}

function domainLabel(value) {
  return labels[value] || value || '—'
}
function layerLabel(value) {
  return labels[value] || (value === 'reference' ? '参考' : value === 'ml' ? '模型' : value === 'ops' ? '运维' : value || '—')
}
function statusLabel(value) {
  return labels[value] || value || '—'
}
function ownerRepo(row) {
  return row?.owner?.repo || '未认领'
}
function reviewLabel(reviewed) {
  if (!reviewed) return '未审阅'
  return reviewed.by === 'human' ? `人工 ${reviewed.at || ''}` : `草稿 ${reviewed.at || ''}`
}
function retentionLabel(retention) {
  if (!retention) return '—'
  const kind = {
    permanent: '永久', rolling: '滚动', ttl: 'TTL', one_off: '一次性',
    latest_only: '仅最新', undecided: '待定',
  }[retention.kind] || retention.kind
  return retention.note ? `${kind}（${retention.note}）` : kind
}
function driftLabel(status) {
  return { ok: '正常', warn: '提示', error: '异常' }[status] || status || '—'
}
function driftClass(status) {
  return { ok: status === 'ok', warning: status === 'warn', error: status === 'error' }
}
function formatSnapshotTime(value) {
  if (!value) return '未生成'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return String(value)
  const pad = (part) => String(part).padStart(2, '0')
  return `${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`
}
function statusClass(status) {
  return {
    active: status === 'active', frozen: status === 'frozen', deprecated: status === 'deprecated',
    experiment: status === 'experiment', cleanup: status === 'cleanup_candidate',
    unreviewed: status === 'unreviewed',
  }
}
function dateRangeLabel(runtime) {
  const start = runtime?.earliest_date
  const end = runtime?.latest_date
  if (start && end) return `${start} ~ ${end}`
  return end || start || '—'
}
function formatNumber(value) {
  return typeof value === 'number' ? value.toLocaleString('zh-CN') : '—'
}
function formatBytes(value) {
  if (typeof value !== 'number') return '—'
  const units = ['B', 'KB', 'MB', 'GB', 'TB']
  let size = value
  let index = 0
  while (size >= 1024 && index < units.length - 1) {
    size /= 1024
    index += 1
  }
  return `${size.toFixed(index === 0 ? 0 : 1)} ${units[index]}`
}
function databaseTitle(key) {
  return databaseMeta.value[key]?.title || ''
}

function errorDetail(error) {
  return error?.response?.data?.detail || error?.message || '加载失败'
}

async function loadDatabases() {
  try {
    const body = await listCatalogDatabases()
    databases.value = body?.databases || []
  } catch (error) {
    errorMessage.value = errorDetail(error)
  }
}

async function loadList() {
  loading.value = true
  errorMessage.value = ''
  try {
    const body = await listDataCatalog({
      database: filters.value.database || undefined,
      domain: filters.value.domain || undefined,
      layer: filters.value.layer || undefined,
      status: filters.value.status || undefined,
      q: filters.value.q || undefined,
      limit: 200,
    })
    items.value = body?.items || []
    total.value = body?.total || 0
    catalogSize.value = body?.meta?.catalog_size || 0
    runtimeCapturedAt.value = body?.meta?.runtime_captured_at || null
  } catch (error) {
    errorMessage.value = errorDetail(error)
  } finally {
    loading.value = false
  }
}

async function openDetail(row) {
  selectedEntry.value = row
  detail.value = {}
  detailLoading.value = true
  try {
    const body = await getCatalogEntry(row.database, row.collection)
    selectedEntry.value = body?.entry || row
    detail.value = body || {}
  } catch (error) {
    errorMessage.value = errorDetail(error)
  } finally {
    detailLoading.value = false
  }
}

async function loadGovernance() {
  errorMessage.value = ''
  try {
    const body = await getCatalogGovernance()
    governance.value = body || {}
  } catch (error) {
    errorMessage.value = errorDetail(error)
  }
}

async function toggleGovernance() {
  showGovernance.value = !showGovernance.value
  if (showGovernance.value) await loadGovernance()
}

function refresh() {
  loadDatabases()
  loadList()
  if (showGovernance.value) loadGovernance()
  if (selectedEntry.value) openDetail(selectedEntry.value)
}

function setDatabase(key) {
  if (filters.value.database === key) return
  filters.value.database = key
  loadList()
}

function resetFilters() {
  filters.value = { database: '', domain: '', layer: '', status: '', q: '' }
  loadList()
}

function onSearchInput() {
  clearTimeout(searchTimer)
  searchTimer = setTimeout(() => loadList(), 300)
}

function runSearch() {
  clearTimeout(searchTimer)
  loadList()
}

function clearSearch() {
  filters.value.q = ''
  clearTimeout(searchTimer)
  loadList()
}

watch(
  () => [
    selectedEntry.value?.key || '',
    selectedEntry.value?.title || '',
    selectedEntry.value?.database || '',
    filters.value.database,
    filters.value.domain,
    filters.value.layer,
    filters.value.status,
    filters.value.q,
    showGovernance.value,
  ],
  () => {
    setAssistantTabDetails('data-catalog', {
      entry_key: selectedEntry.value?.key || '',
      entry_title: selectedEntry.value?.title || '',
      database: selectedEntry.value?.database || filters.value.database || '',
      domain: filters.value.domain,
      layer: filters.value.layer,
      status: filters.value.status,
      query: filters.value.q,
      governance: showGovernance.value ? 'open' : '',
    })
  },
  { immediate: true },
)

onMounted(() => {
  loadDatabases()
  loadList()
})

onUnmounted(() => {
  clearTimeout(searchTimer)
})
</script>

<style scoped>
.data-catalog {
  --dc-accent: #6d28d9;
  --dc-accent-soft: #f5f3ff;
  --dc-accent-line: rgba(109, 40, 217, 0.22);
  --dc-border: #e5e7eb;
  --dc-border-soft: #eef2f7;
  --dc-surface: #ffffff;
  --dc-surface-muted: #f8fafc;
  --dc-text: #0f172a;
  --dc-text-soft: #334155;
  --dc-muted: #64748b;

  box-sizing: border-box;
  width: 100%;
  max-width: 1480px;
  margin: 0 auto;
  padding: 28px 28px 48px;
  color: var(--dc-text);
  font-size: 13px;
  line-height: 1.55;
}

.data-catalog *,
.data-catalog *::before,
.data-catalog *::after {
  box-sizing: border-box;
}

.dc-hero {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 24px;
  padding-bottom: 22px;
}

.dc-eyebrow {
  display: inline-block;
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: var(--dc-accent);
}

.dc-hero h1 {
  margin: 6px 0 8px;
  font-size: 26px;
  font-weight: 750;
  letter-spacing: -0.02em;
}

.dc-subtitle {
  margin: 0;
  max-width: 640px;
  color: var(--dc-muted);
  font-size: 13px;
  line-height: 1.7;
}

.dc-hero-actions {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
  justify-content: flex-end;
  padding-top: 18px;
}

.dc-snapshot {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  height: 34px;
  padding: 0 12px;
  border-radius: 999px;
  border: 1px solid var(--dc-border);
  background: var(--dc-surface-muted);
  color: var(--dc-text-soft);
  font-size: 12px;
  white-space: nowrap;
}

.dc-snapshot-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: #10b981;
  box-shadow: 0 0 0 3px rgba(16, 185, 129, 0.16);
}

.dc-btn {
  height: 34px;
  padding: 0 14px;
  border-radius: 9px;
  border: 1px solid var(--dc-border);
  background: var(--dc-surface);
  color: var(--dc-text);
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
  transition: border-color 0.15s ease, color 0.15s ease, background 0.15s ease;
}

.dc-btn:hover:not(:disabled) {
  border-color: var(--dc-accent-line);
  color: var(--dc-accent);
  background: var(--dc-accent-soft);
}

.dc-btn:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}

.dc-btn.is-active {
  border-color: var(--dc-accent);
  color: var(--dc-accent);
  background: var(--dc-accent-soft);
}

.dc-btn--ghost {
  border-style: dashed;
}

.dc-alert {
  margin: 0 0 16px;
  padding: 10px 14px;
  border-radius: 10px;
  border: 1px solid #fecaca;
  background: #fef2f2;
  color: #b91c1c;
}

.dc-stats {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  background: var(--dc-surface);
  border: 1px solid var(--dc-border);
  border-radius: 16px;
  overflow: hidden;
  margin-bottom: 18px;
}

.dc-stats--gov {
  grid-template-columns: repeat(5, minmax(0, 1fr));
}

.dc-stat {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 16px 22px;
  border-left: 1px solid var(--dc-border-soft);
  min-width: 0;
}

.dc-stat:first-child {
  border-left: 0;
}

.dc-stat-label {
  font-size: 12px;
  color: var(--dc-muted);
}

.dc-stat-value {
  font-size: 24px;
  font-weight: 750;
  letter-spacing: -0.02em;
  font-variant-numeric: tabular-nums;
}

.dc-stat-value--time {
  font-size: 18px;
  line-height: 31px;
}

.dc-toolbar {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 12px;
  padding: 12px 14px;
  margin-bottom: 18px;
  background: var(--dc-surface);
  border: 1px solid var(--dc-border);
  border-radius: 14px;
}

.dc-search {
  position: relative;
  display: flex;
  align-items: center;
  flex: 1 1 300px;
  min-width: 240px;
  height: 38px;
  padding: 0 34px 0 12px;
  border: 1px solid var(--dc-border);
  border-radius: 10px;
  background: var(--dc-surface-muted);
  transition: border-color 0.15s ease, box-shadow 0.15s ease, background 0.15s ease;
}

.dc-search:focus-within {
  border-color: var(--dc-accent);
  background: var(--dc-surface);
  box-shadow: 0 0 0 3px rgba(109, 40, 217, 0.1);
}

.dc-search-icon {
  margin-right: 8px;
  font-size: 13px;
  opacity: 0.65;
}

.dc-search input {
  width: 100%;
  border: 0;
  outline: 0;
  background: transparent;
  color: var(--dc-text);
  font-size: 13px;
}

.dc-search input::placeholder {
  color: #94a3b8;
}

.dc-search-clear {
  position: absolute;
  right: 6px;
  top: 50%;
  transform: translateY(-50%);
  width: 24px;
  height: 24px;
  border: 0;
  border-radius: 50%;
  background: transparent;
  color: var(--dc-muted);
  font-size: 16px;
  line-height: 1;
  cursor: pointer;
}

.dc-search-clear:hover {
  background: #e2e8f0;
  color: var(--dc-text);
}

.dc-select-group {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}

.dc-select {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  height: 38px;
  padding: 0 4px 0 11px;
  border: 1px solid var(--dc-border);
  border-radius: 10px;
  background: var(--dc-surface);
  font-size: 12px;
  color: var(--dc-muted);
}

.dc-select span {
  white-space: nowrap;
}

.dc-select select {
  height: 30px;
  border: 0;
  outline: 0;
  background: transparent;
  color: var(--dc-text);
  font-size: 13px;
  cursor: pointer;
}

.dc-layout {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(380px, 460px);
  gap: 20px;
  align-items: start;
}

.dc-list-panel {
  min-width: 0;
  background: var(--dc-surface);
  border: 1px solid var(--dc-border);
  border-radius: 16px;
  overflow: hidden;
}

.dc-list-head {
  display: flex;
  justify-content: space-between;
  align-items: flex-end;
  flex-wrap: wrap;
  gap: 14px;
  padding: 18px 22px 14px;
  border-bottom: 1px solid var(--dc-border-soft);
}

.dc-list-heading h2 {
  margin: 0 0 3px;
  font-size: 17px;
  font-weight: 700;
}

.dc-muted {
  margin: 0;
  color: var(--dc-muted);
  font-size: 12px;
}

.dc-db-tabs {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 3px;
  border-radius: 10px;
  background: var(--dc-surface-muted);
  border: 1px solid var(--dc-border-soft);
  max-width: 100%;
  overflow-x: auto;
}

.dc-db-tabs button {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 30px;
  padding: 0 11px;
  border: 0;
  border-radius: 8px;
  background: transparent;
  color: var(--dc-text-soft);
  font-size: 12px;
  font-weight: 600;
  white-space: nowrap;
  cursor: pointer;
  transition: background 0.15s ease, color 0.15s ease;
}

.dc-db-tabs button b {
  font-weight: 600;
  color: var(--dc-muted);
  font-variant-numeric: tabular-nums;
}

.dc-db-tabs button:hover {
  color: var(--dc-text);
  background: rgba(255, 255, 255, 0.7);
}

.dc-db-tabs button.active {
  background: var(--dc-surface);
  color: var(--dc-accent);
  box-shadow: 0 1px 4px rgba(15, 23, 42, 0.08);
}

.dc-db-tabs button.active b {
  color: var(--dc-accent);
}

.dc-state {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 10px;
  margin: 0;
  padding: 48px 20px;
  color: var(--dc-muted);
  font-size: 13px;
}

.dc-spinner {
  width: 14px;
  height: 14px;
  border: 2px solid #e2e8f0;
  border-top-color: var(--dc-accent);
  border-radius: 50%;
  animation: dc-spin 0.7s linear infinite;
}

@keyframes dc-spin {
  to { transform: rotate(360deg); }
}

.dc-group + .dc-group {
  border-top: 1px solid var(--dc-border-soft);
}

.dc-group-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  padding: 10px 22px;
  background: var(--dc-surface-muted);
  border-bottom: 1px solid var(--dc-border-soft);
}

.dc-group-title {
  display: flex;
  align-items: baseline;
  gap: 10px;
  min-width: 0;
}

.dc-db-name {
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 12.5px;
  font-weight: 600;
  color: var(--dc-text);
}

.dc-db-title {
  color: var(--dc-muted);
  font-size: 12px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.dc-group-count {
  color: var(--dc-muted);
  font-size: 12px;
  white-space: nowrap;
}

.dc-rows {
  list-style: none;
  margin: 0;
  padding: 0;
}

.dc-rows li + li {
  border-top: 1px solid var(--dc-border-soft);
}

.dc-row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  align-items: center;
  gap: 20px;
  width: 100%;
  padding: 15px 22px;
  border: 0;
  border-left: 3px solid transparent;
  background: transparent;
  text-align: left;
  color: inherit;
  font: inherit;
  cursor: pointer;
  transition: background 0.14s ease, border-color 0.14s ease;
}

.dc-row:hover {
  background: #fafbfe;
}

.dc-row:focus-visible {
  outline: 2px solid var(--dc-accent);
  outline-offset: -2px;
}

.dc-row.selected {
  background: var(--dc-accent-soft);
  border-left-color: var(--dc-accent);
}

.dc-row-main {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
}

.dc-row-top {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.dc-row-title {
  font-size: 14px;
  font-weight: 650;
  color: var(--dc-text);
}

.dc-row-desc {
  color: var(--dc-muted);
  font-size: 12.5px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.dc-row-meta {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 4px 10px;
  margin-top: 2px;
  color: #94a3b8;
  font-size: 11.5px;
}

.dc-row-meta code,
.dc-detail-key,
.dc-table code {
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
}

.dc-row-meta code {
  color: var(--dc-text-soft);
  font-size: 11.5px;
}

.dc-row-meta span {
  position: relative;
}

.dc-row-meta span + span::before {
  content: '·';
  margin-right: 10px;
  color: #cbd5e1;
}

.dc-row-stats {
  display: grid;
  grid-template-columns: repeat(3, auto) auto;
  align-items: center;
  gap: 14px;
  flex-shrink: 0;
}

.dc-stat-pair {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 1px;
  min-width: 60px;
}

.dc-stat-pair b {
  font-size: 12.5px;
  font-weight: 650;
  font-variant-numeric: tabular-nums;
  color: var(--dc-text);
  white-space: nowrap;
}

.dc-stat-pair--range b {
  font-size: 11.5px;
  letter-spacing: -0.01em;
}

.dc-stat-pair em {
  font-style: normal;
  font-size: 10.5px;
  color: #94a3b8;
}

.dc-pill {
  display: inline-flex;
  align-items: center;
  padding: 2px 8px;
  border-radius: 999px;
  font-size: 11.5px;
  font-weight: 600;
  line-height: 1.5;
  background: #f1f5f9;
  color: #475569;
  white-space: nowrap;
}

.dc-pill.active { background: #ecfdf5; color: #047857; }
.dc-pill.frozen { background: #eff6ff; color: #1d4ed8; }
.dc-pill.deprecated { background: #fef2f2; color: #b91c1c; }
.dc-pill.experiment { background: #fffbeb; color: #b45309; }
.dc-pill.cleanup { background: #fef2f2; color: #b91c1c; }
.dc-pill.unreviewed { background: #f8fafc; color: #64748b; }
.dc-pill.expired { background: #fef2f2; color: #b91c1c; }
.dc-pill.soon { background: #fffbeb; color: #b45309; }
.dc-pill.ok { background: #ecfdf5; color: #047857; }
.dc-pill.warning { background: #fffbeb; color: #b45309; }
.dc-pill.error { background: #fef2f2; color: #b91c1c; }
.dc-pill.high { background: #fef2f2; color: #b91c1c; }
.dc-pill.medium { background: #fffbeb; color: #b45309; }
.dc-pill.low { background: #f8fafc; color: #64748b; }
.dc-pill--muted { background: #f8fafc; color: #94a3b8; }

.dc-note {
  margin: 0;
  padding: 12px 22px;
  border-top: 1px solid var(--dc-border-soft);
  color: var(--dc-muted);
  font-size: 12px;
}

.dc-detail-backdrop {
  display: none;
}

.dc-detail {
  position: sticky;
  top: 76px;
  max-height: calc(100vh - 96px);
  overflow-y: auto;
  background: var(--dc-surface);
  border: 1px solid var(--dc-border);
  border-radius: 16px;
  box-shadow: 0 12px 32px -24px rgba(15, 23, 42, 0.35);
}

.dc-detail-empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 8px;
  min-height: 300px;
  padding: 40px 28px;
  text-align: center;
}

.dc-empty-icon {
  font-size: 30px;
  opacity: 0.7;
}

.dc-detail-empty h3 {
  margin: 0;
  font-size: 15px;
  font-weight: 650;
}

.dc-detail-empty p {
  margin: 0;
  max-width: 260px;
  color: var(--dc-muted);
  font-size: 12.5px;
  line-height: 1.7;
}

.dc-detail-head {
  position: sticky;
  top: 0;
  z-index: 2;
  padding: 18px 22px 14px;
  background: var(--dc-surface);
  border-bottom: 1px solid var(--dc-border-soft);
}

.dc-detail-top {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 10px;
  margin-bottom: 8px;
}

.dc-detail-tags {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}

.dc-db-chip {
  display: inline-block;
  padding: 2px 8px;
  border-radius: 6px;
  background: var(--dc-surface-muted);
  border: 1px solid var(--dc-border-soft);
  color: var(--dc-text-soft);
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 11px;
}

.dc-close {
  width: 28px;
  height: 28px;
  border: 0;
  border-radius: 8px;
  background: transparent;
  color: var(--dc-muted);
  font-size: 14px;
  line-height: 1;
  cursor: pointer;
}

.dc-close:hover {
  background: var(--dc-surface-muted);
  color: var(--dc-text);
}

.dc-detail-head h2 {
  margin: 0 0 5px;
  font-size: 19px;
  font-weight: 700;
  line-height: 1.35;
}

.dc-detail-key {
  color: var(--dc-muted);
  font-size: 11.5px;
  word-break: break-all;
}

.dc-detail-body {
  display: flex;
  flex-direction: column;
  gap: 20px;
  padding: 18px 22px 26px;
}

.dc-detail-desc {
  margin: 0;
  color: var(--dc-text-soft);
  font-size: 13px;
  line-height: 1.75;
}

.dc-used-for {
  display: flex;
  gap: 12px;
  padding: 11px 14px;
  border-radius: 10px;
  border-left: 3px solid var(--dc-accent);
  background: var(--dc-accent-soft);
}

.dc-used-label {
  flex-shrink: 0;
  color: var(--dc-accent);
  font-size: 12px;
  font-weight: 700;
  line-height: 1.6;
}

.dc-used-for p {
  margin: 0;
  color: var(--dc-text-soft);
  font-size: 12.5px;
  line-height: 1.65;
}

.dc-meta-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 14px 20px;
  padding: 14px 16px;
  border-radius: 12px;
  background: var(--dc-surface-muted);
}

.dc-meta-item {
  display: flex;
  flex-direction: column;
  gap: 3px;
  min-width: 0;
}

.dc-meta-label {
  color: #94a3b8;
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.02em;
}

.dc-meta-value {
  color: var(--dc-text);
  font-size: 12.5px;
  word-break: break-word;
}

.dc-section h3 {
  margin: 0 0 10px;
  padding-bottom: 7px;
  border-bottom: 1px solid var(--dc-border-soft);
  font-size: 13px;
  font-weight: 700;
  color: var(--dc-text);
}

.dc-caveats {
  margin: 0;
  padding-left: 18px;
  color: var(--dc-text-soft);
  font-size: 12.5px;
  line-height: 1.75;
}

.dc-table-wrap {
  overflow-x: auto;
  border: 1px solid var(--dc-border-soft);
  border-radius: 10px;
}

.dc-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 12px;
}

.dc-table th {
  text-align: left;
  padding: 8px 10px;
  background: var(--dc-surface-muted);
  color: var(--dc-muted);
  font-weight: 600;
  white-space: nowrap;
}

.dc-table td {
  padding: 9px 10px;
  border-top: 1px solid var(--dc-border-soft);
  vertical-align: top;
  color: var(--dc-text-soft);
}

.dc-table code {
  color: var(--dc-text);
  font-size: 11.5px;
  white-space: nowrap;
}

.dc-lineage-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 18px;
}

.dc-lineage-col {
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-width: 0;
}

.dc-plain-list {
  margin: 0;
  padding-left: 16px;
  color: var(--dc-text-soft);
  font-size: 12.5px;
  line-height: 1.7;
}

.dc-runtime-time {
  margin-bottom: 8px;
}

.dc-runtime-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
  margin-bottom: 10px;
}

.dc-runtime-item {
  display: flex;
  flex-direction: column;
  gap: 3px;
  padding: 10px 12px;
  border: 1px solid var(--dc-border-soft);
  border-radius: 10px;
  background: var(--dc-surface-muted);
}

.dc-runtime-value {
  font-size: 13px;
  font-weight: 650;
  font-variant-numeric: tabular-nums;
}

.dc-runtime-note {
  padding: 10px 12px;
  border-radius: 10px;
  background: var(--dc-surface-muted);
}

.dc-governance {
  display: flex;
  flex-direction: column;
  gap: 18px;
}

.dc-gov-head {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 16px;
}

.dc-gov-head h2 {
  margin: 0 0 4px;
  font-size: 20px;
  font-weight: 700;
}

.dc-gov-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 18px;
}

.dc-card {
  background: var(--dc-surface);
  border: 1px solid var(--dc-border);
  border-radius: 16px;
  padding: 18px 22px;
  min-width: 0;
}

.dc-card-head {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  gap: 12px;
  margin-bottom: 12px;
}

.dc-card-head h3 {
  margin: 0;
  font-size: 14px;
  font-weight: 700;
}

.dc-card .dc-table-wrap {
  margin-top: 2px;
}

.dc-chip-list {
  list-style: none;
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin: 0;
  padding: 0;
}

.dc-chip-list li {
  display: inline-flex;
  align-items: center;
  padding: 4px 9px;
  border-radius: 8px;
  background: var(--dc-surface-muted);
  border: 1px solid var(--dc-border-soft);
  font-size: 12px;
}

.dc-chip-list code {
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 11.5px;
  color: var(--dc-text);
}

@media (max-width: 1180px) {
  .dc-layout {
    grid-template-columns: minmax(0, 1fr);
  }

  .dc-detail {
    display: none;
  }

  .dc-detail.has-selection {
    display: block;
    position: fixed;
    top: 12px;
    right: 12px;
    bottom: 12px;
    left: 12px;
    z-index: 60;
    max-height: none;
    max-width: 620px;
    margin: 0 auto;
    box-shadow: 0 24px 70px -20px rgba(15, 23, 42, 0.45);
  }

  .dc-detail-backdrop {
    display: block;
    position: fixed;
    inset: 0;
    z-index: 55;
    background: rgba(15, 23, 42, 0.36);
  }
}

@media (max-width: 900px) {
  .data-catalog {
    padding: 18px 14px 36px;
  }

  .dc-hero {
    flex-direction: column;
    gap: 6px;
    padding-bottom: 16px;
  }

  .dc-hero-actions {
    padding-top: 0;
    justify-content: flex-start;
  }

  .dc-stats,
  .dc-stats--gov {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .dc-stat:nth-child(odd) {
    border-left: 0;
  }

  .dc-stat:nth-child(n + 3) {
    border-top: 1px solid var(--dc-border-soft);
  }

  .dc-row {
    grid-template-columns: minmax(0, 1fr);
    gap: 10px;
    padding: 14px 16px;
  }

  .dc-row-stats {
    grid-template-columns: repeat(3, auto) auto;
    justify-content: start;
    gap: 16px;
  }

  .dc-stat-pair {
    align-items: flex-start;
  }

  .dc-list-head,
  .dc-group-head {
    padding-left: 16px;
    padding-right: 16px;
  }

  .dc-gov-grid,
  .dc-meta-grid,
  .dc-lineage-grid,
  .dc-runtime-grid {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
