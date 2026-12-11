<template>
  <section class="data-catalog">
    <header class="page-header">
      <div>
        <p class="eyebrow">Data Catalog</p>
        <h2>🗂️ 数据目录</h2>
        <p class="subtitle">
          系统里有哪些数据集合、各自是做什么的、谁在写、谁在读、能活多久。
          文档数/大小由 P1 夜间快照提供，不承诺实时。
        </p>
      </div>
      <div class="header-actions">
        <button type="button" class="secondary-btn" :disabled="loading" @click="refresh">刷新</button>
        <button
          v-if="isAdmin"
          type="button"
          class="secondary-btn"
          :class="{ active: showGovernance }"
          @click="toggleGovernance"
        >
          {{ showGovernance ? '返回目录' : '治理视图' }}
        </button>
      </div>
    </header>

    <p v-if="errorMessage" class="error">{{ errorMessage }}</p>

    <section class="summary-grid">
      <div class="summary-card">
        <span class="summary-value">{{ catalogSize }}</span>
        <span class="summary-label">目录集合</span>
      </div>
      <div class="summary-card">
        <span class="summary-value">{{ total }}</span>
        <span class="summary-label">当前筛选</span>
      </div>
      <div class="summary-card">
        <span class="summary-value">{{ databases.length }}</span>
        <span class="summary-label">数据库</span>
      </div>
      <div class="summary-card">
        <span class="summary-value">{{ runtimeLabel }}</span>
        <span class="summary-label">运行态统计</span>
      </div>
    </section>

    <template v-if="!showGovernance">
      <section class="filters card">
        <label>
          数据库
          <select v-model="filters.database" @change="loadList">
            <option value="">全部</option>
            <option v-for="db in databases" :key="db.key" :value="db.key">{{ db.key }}</option>
          </select>
        </label>
        <label>
          域
          <select v-model="filters.domain" @change="loadList">
            <option value="">全部</option>
            <option v-for="domain in domainOptions" :key="domain" :value="domain">
              {{ domainLabel(domain) }}
            </option>
          </select>
        </label>
        <label>
          层
          <select v-model="filters.layer" @change="loadList">
            <option value="">全部</option>
            <option v-for="layer in layerOptions" :key="layer" :value="layer">
              {{ layerLabel(layer) }}
            </option>
          </select>
        </label>
        <label>
          状态
          <select v-model="filters.status" @change="loadList">
            <option value="">全部</option>
            <option v-for="status in statusOptions" :key="status" :value="status">
              {{ statusLabel(status) }}
            </option>
          </select>
        </label>
        <label class="search-field">
          搜索
          <input
            v-model.trim="filters.q"
            type="search"
            placeholder="集合名 / 标题 / 字段 / 用途"
            @keyup.enter="loadList"
          />
        </label>
        <button type="button" class="secondary-btn" @click="loadList">查询</button>
      </section>

      <section class="catalog-card card">
        <div class="table-head">
          <h3>数据集合</h3>
          <span class="muted">
            共 {{ total }} 个，当前显示 {{ items.length }} 个 · 运行态 {{ runtimeLabel }}
          </span>
        </div>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>集合</th>
                <th>标题</th>
                <th>状态</th>
                <th>层</th>
                <th>字段</th>
                <th>文档数</th>
                <th>大小</th>
                <th>最新日期</th>
                <th>校验</th>
                <th>所有者</th>
                <th>审阅</th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="row in items"
                :key="row.key"
                :class="{ selected: selectedEntry && selectedEntry.key === row.key }"
                tabindex="0"
                @click="openDetail(row)"
                @keydown.enter.prevent="openDetail(row)"
              >
                <td>
                  <span class="collection-code">{{ row.collection }}</span>
                  <span class="db-tag">{{ row.database }}</span>
                </td>
                <td>
                  <span class="row-title">{{ row.title }}</span>
                  <span class="row-description">{{ row.description }}</span>
                </td>
                <td><span class="pill" :class="statusClass(row.status)">{{ statusLabel(row.status) }}</span></td>
                <td>{{ layerLabel(row.layer) }}</td>
                <td>{{ row.field_count || '—' }}</td>
                <td>{{ row.runtime ? formatNumber(row.runtime.doc_count) : '—' }}</td>
                <td>{{ row.runtime ? formatBytes(row.runtime.data_size_bytes) : '—' }}</td>
                <td>{{ row.runtime?.latest_date || '—' }}</td>
                <td>
                  <span v-if="row.runtime" class="pill drift" :class="driftClass(row.runtime.drift_status)">
                    {{ driftLabel(row.runtime.drift_status) }}
                  </span>
                  <span v-else class="muted">—</span>
                </td>
                <td>{{ ownerRepo(row) }}</td>
                <td>
                  <span class="review-tag" :class="row.reviewed?.by">{{ reviewLabel(row.reviewed) }}</span>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <p v-if="!items.length && !loading" class="empty">没有匹配的集合。</p>
        <p v-if="total > items.length" class="muted table-note">
          只显示前 {{ items.length }} 个；请用筛选缩小范围。
        </p>
      </section>

      <section v-if="selectedEntry" class="detail card">
        <div class="detail-head">
          <div>
            <span class="db-tag">{{ selectedEntry.database }}</span>
            <h3>{{ selectedEntry.title }}</h3>
            <p class="collection-code">{{ selectedEntry.key }}</p>
          </div>
          <button type="button" class="secondary-btn" @click="selectedEntry = null">收起</button>
        </div>

        <p class="detail-description">{{ selectedEntry.description }}</p>
        <p class="detail-used"><strong>用途：</strong>{{ selectedEntry.used_for }}</p>

        <div class="detail-grid">
          <div><span class="meta-label">状态</span><span class="pill" :class="statusClass(selectedEntry.status)">{{ statusLabel(selectedEntry.status) }}</span></div>
          <div><span class="meta-label">所有者</span><span>{{ ownerRepo(selectedEntry) }}</span></div>
          <div><span class="meta-label">域 / 层</span><span>{{ domainLabel(selectedEntry.domain) }} / {{ layerLabel(selectedEntry.layer) }}</span></div>
          <div><span class="meta-label">粒度</span><span>{{ selectedEntry.grain }}</span></div>
          <div><span class="meta-label">日期字段</span><span>{{ selectedEntry.date_field || '—' }}（{{ selectedEntry.date_kind }}）</span></div>
          <div><span class="meta-label">保留策略</span><span>{{ retentionLabel(selectedEntry.retention) }}</span></div>
          <div><span class="meta-label">敏感级别</span><span>{{ selectedEntry.sensitivity }}</span></div>
          <div><span class="meta-label">审阅</span><span>{{ reviewLabel(selectedEntry.reviewed) }}</span></div>
        </div>

        <div v-if="selectedEntry.caveats?.length" class="detail-block">
          <h4>口径与坑</h4>
          <ul>
            <li v-for="caveat in selectedEntry.caveats" :key="caveat">{{ caveat }}</li>
          </ul>
        </div>

        <div v-if="selectedEntry.fields?.length" class="detail-block">
          <h4>关键字段</h4>
          <div class="table-wrap">
            <table>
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
        </div>

        <div class="detail-block">
          <h4>来源与去向</h4>
          <div class="lineage-grid">
            <div>
              <span class="meta-label">生产管线</span>
              <ul v-if="detail.pipelines?.length">
                <li v-for="pipeline in detail.pipelines" :key="pipeline.id">
                  <strong>{{ pipeline.label || pipeline.id }}</strong>
                  <span class="muted"> · {{ pipeline.id }}</span>
                  <div v-if="pipeline.schedule_hint" class="muted">{{ pipeline.schedule_hint }}</div>
                </li>
              </ul>
              <span v-else class="muted">未登记 pipeline</span>
            </div>
            <div>
              <span class="meta-label">消费方</span>
              <ul v-if="consumerRepos.length">
                <li v-for="repo in consumerRepos" :key="repo">{{ repo }}</li>
              </ul>
              <span v-else class="muted">未登记消费方</span>
            </div>
          </div>
        </div>

        <div v-if="detail.runtime" class="detail-block">
          <h4>运行态（夜间快照）</h4>
          <p class="muted">截至 {{ detail.runtime.captured_at }}</p>
          <div class="detail-grid">
            <div><span class="meta-label">文档数</span><span>{{ formatNumber(detail.runtime.doc_count) }}</span></div>
            <div><span class="meta-label">数据大小</span><span>{{ formatBytes(detail.runtime.data_size_bytes) }}</span></div>
            <div><span class="meta-label">索引数</span><span>{{ detail.runtime.index_count ?? '—' }}</span></div>
            <div><span class="meta-label">最新日期</span><span>{{ detail.runtime.latest_date || '—' }}</span></div>
            <div><span class="meta-label">校验</span><span>{{ driftLabel(detail.runtime.drift_status) }}</span></div>
          </div>
          <p v-if="detail.runtime.drift_reasons?.length" class="muted">
            校验提示：{{ detail.runtime.drift_reasons.join(' / ') }}
          </p>
        </div>
        <p v-else class="muted runtime-note">{{ detail.runtime_note || 'P1 夜间快照尚未生成。' }}</p>
      </section>
    </template>

    <section v-else class="governance card">
      <div class="table-head">
        <h3>治理视图</h3>
        <span class="muted">未知/缺失集合、实验库到期与未纳管数据库</span>
      </div>

      <section class="summary-grid governance-summary">
        <div class="summary-card">
          <span class="summary-value">{{ governance.unknown_collections?.length || 0 }}</span>
          <span class="summary-label">未知集合</span>
        </div>
        <div class="summary-card">
          <span class="summary-value">{{ governance.missing_collections?.length || 0 }}</span>
          <span class="summary-label">缺失集合</span>
        </div>
        <div class="summary-card">
          <span class="summary-value">{{ governance.experiments?.length || 0 }}</span>
          <span class="summary-label">实验集合</span>
        </div>
        <div class="summary-card">
          <span class="summary-value">{{ governance.catalog_errors?.length || 0 }}</span>
          <span class="summary-label">目录校验错误</span>
        </div>
        <div class="summary-card">
          <span class="summary-value">{{ governance.cleanup_candidates?.total || 0 }}</span>
          <span class="summary-label">清理/复查候选</span>
        </div>
      </section>

      <p v-if="governance.database_error" class="error">{{ governance.database_error }}</p>

      <div class="governance-grid">
        <div class="detail-block">
          <h4>未知集合（Mongo 有、目录无）</h4>
          <ul class="compact-list">
            <li v-for="row in governance.unknown_collections?.slice(0, 30)" :key="row.key">
              <code>{{ row.key }}</code>
            </li>
          </ul>
          <p v-if="(governance.unknown_collections?.length || 0) > 30" class="muted">
            仅显示前 30 个，共 {{ governance.unknown_collections.length }} 个。
          </p>
        </div>
        <div class="detail-block">
          <h4>缺失集合（目录有、Mongo 无）</h4>
          <ul class="compact-list">
            <li v-for="key in governance.missing_collections" :key="key"><code>{{ key }}</code></li>
          </ul>
          <p v-if="!governance.missing_collections?.length" class="muted">无。</p>
        </div>
      </div>

      <div class="detail-block">
        <h4>清理/复查候选（只提案，不自动删除）</h4>
        <div class="table-wrap">
          <table>
            <thead>
              <tr><th>集合</th><th>文档数</th><th>大小</th><th>原因</th><th>置信</th><th>最后写入</th></tr>
            </thead>
            <tbody>
              <tr v-for="row in governance.cleanup_candidates?.candidates" :key="row.key">
                <td><code>{{ row.key }}</code></td>
                <td>{{ formatNumber(row.estimated_docs) }}</td>
                <td>{{ formatBytes(row.size_bytes) }}</td>
                <td>{{ (row.reasons || []).join(' / ') }}</td>
                <td><span class="pill" :class="row.confidence">{{ row.confidence }}</span></td>
                <td>{{ row.last_write_at || '—' }}</td>
              </tr>
            </tbody>
          </table>
        </div>
        <p v-if="!governance.cleanup_candidates?.candidates?.length" class="muted">
          暂无高置信清理候选。
        </p>
      </div>

      <div class="detail-block">
        <h4>实验库（quant_experiment）</h4>
        <div class="table-wrap">
          <table>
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
                  <span class="pill" :class="{ expired: row.expired, soon: row.expiring_soon }">
                    {{ row.expired ? '已过期' : `${row.days_left} 天` }}
                  </span>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <p v-if="!governance.experiments?.length" class="muted">暂无实验集合。</p>
      </div>

      <div class="detail-block">
        <h4>数据库范围</h4>
        <ul class="compact-list">
          <li v-for="db in governance.databases" :key="db.name">
            <code>{{ db.name }}</code>
            <span class="muted"> · {{ db.scope }}</span>
          </li>
        </ul>
      </div>
    </section>
  </section>
</template>

<script setup>
import { computed, onMounted, ref } from 'vue'
import {
  getCatalogEntry,
  getCatalogGovernance,
  listCatalogDatabases,
  listDataCatalog,
} from '../api/dataCatalog'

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
const showGovernance = ref(false)
const governance = ref({})

const filters = ref({
  database: '',
  domain: '',
  layer: '',
  status: '',
  q: '',
})

const isAdmin = computed(() => props.currentUser?.is_admin === true)
const domainOptions = DOMAIN_OPTIONS
const layerOptions = LAYER_OPTIONS
const statusOptions = STATUS_OPTIONS
const runtimeCapturedAt = ref(null)
const runtimeLabel = computed(() =>
  runtimeCapturedAt.value ? formatSnapshotTime(runtimeCapturedAt.value) : 'P1 待接入',
)
const consumerRepos = computed(() => selectedEntry.value?.consumers?.repos || [])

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
  return { active: status === 'active', frozen: status === 'frozen', deprecated: status === 'deprecated',
    experiment: status === 'experiment', cleanup: status === 'cleanup_candidate', unreviewed: status === 'unreviewed' }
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
  try {
    const body = await getCatalogEntry(row.database, row.collection)
    selectedEntry.value = body?.entry || row
    detail.value = body || {}
  } catch (error) {
    errorMessage.value = errorDetail(error)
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

onMounted(() => {
  loadDatabases()
  loadList()
})
</script>

<style scoped>
.data-catalog {
  padding: 8px 0 32px;
}
.header-actions {
  display: flex;
  gap: 8px;
  align-items: center;
}
.secondary-btn {
  border: 1px solid rgba(15, 23, 42, 0.16);
  background: #fff;
  color: #0f172a;
  border-radius: 8px;
  padding: 7px 12px;
  cursor: pointer;
}
.secondary-btn.active {
  border-color: #6d28d9;
  color: #6d28d9;
}
.summary-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
  gap: 12px;
  margin: 16px 0;
}
.summary-card {
  background: #fff;
  border: 1px solid rgba(15, 23, 42, 0.08);
  border-radius: 12px;
  padding: 14px 16px;
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.summary-value {
  font-size: 22px;
  font-weight: 700;
  color: #0f172a;
}
.summary-label {
  font-size: 12px;
  color: #64748b;
}
.filters {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  align-items: flex-end;
  padding: 14px 16px;
  margin-bottom: 16px;
}
.filters label {
  display: flex;
  flex-direction: column;
  gap: 4px;
  font-size: 12px;
  color: #475569;
}
.filters select,
.filters input {
  min-width: 120px;
  padding: 7px 9px;
  border: 1px solid rgba(15, 23, 42, 0.16);
  border-radius: 8px;
  background: #fff;
}
.filters .search-field {
  flex: 1;
  min-width: 220px;
}
.filters .search-field input {
  width: 100%;
}
.catalog-card,
.detail,
.governance {
  background: #fff;
  border: 1px solid rgba(15, 23, 42, 0.08);
  border-radius: 12px;
  padding: 16px;
  margin-bottom: 16px;
}
.table-head,
.detail-head {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 12px;
  margin-bottom: 10px;
}
.table-wrap {
  overflow-x: auto;
}
table {
  width: 100%;
  border-collapse: collapse;
  font-size: 13px;
}
thead th {
  text-align: left;
  color: #64748b;
  font-weight: 600;
  border-bottom: 1px solid rgba(15, 23, 42, 0.08);
  padding: 8px 10px;
  white-space: nowrap;
}
tbody td {
  border-bottom: 1px solid rgba(15, 23, 42, 0.06);
  padding: 9px 10px;
  vertical-align: top;
}
tbody tr {
  cursor: pointer;
}
tbody tr:hover,
tbody tr.selected {
  background: #f8f5ff;
}
.collection-code {
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 12px;
  color: #0f172a;
}
.db-tag {
  display: inline-block;
  margin-left: 6px;
  padding: 1px 6px;
  border-radius: 999px;
  background: #f1f5f9;
  color: #64748b;
  font-size: 11px;
}
.row-title {
  display: block;
  font-weight: 600;
  color: #0f172a;
}
.row-description {
  display: block;
  color: #64748b;
  font-size: 12px;
  margin-top: 2px;
  max-width: 520px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.pill {
  display: inline-block;
  padding: 2px 8px;
  border-radius: 999px;
  font-size: 12px;
  background: #f1f5f9;
  color: #475569;
}
.pill.active { background: #ecfdf5; color: #047857; }
.pill.frozen { background: #eff6ff; color: #1d4ed8; }
.pill.deprecated { background: #fef2f2; color: #b91c1c; }
.pill.experiment { background: #fffbeb; color: #b45309; }
.pill.cleanup { background: #fef2f2; color: #b91c1c; }
.pill.unreviewed { background: #f8fafc; color: #64748b; }
.pill.expired { background: #fef2f2; color: #b91c1c; }
.pill.soon { background: #fffbeb; color: #b45309; }
.pill.drift.ok { background: #ecfdf5; color: #047857; }
.pill.drift.warning { background: #fffbeb; color: #b45309; }
.pill.drift.error { background: #fef2f2; color: #b91c1c; }
.pill.high { background: #fef2f2; color: #b91c1c; }
.pill.medium { background: #fffbeb; color: #b45309; }
.pill.low { background: #f8fafc; color: #64748b; }
.review-tag {
  font-size: 12px;
  color: #64748b;
}
.review-tag.human { color: #047857; }
.review-tag.agent { color: #b45309; }
.empty,
.table-note {
  padding: 12px 4px 0;
  color: #64748b;
  font-size: 12px;
}
.detail-description {
  margin: 8px 0;
  color: #334155;
  line-height: 1.6;
}
.detail-used {
  color: #334155;
  margin-bottom: 12px;
}
.detail-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px 24px;
  margin: 12px 0;
  font-size: 13px;
}
.detail-grid > div {
  display: flex;
  gap: 8px;
  align-items: baseline;
}
.meta-label {
  color: #64748b;
  min-width: 80px;
  font-size: 12px;
}
.detail-block {
  margin-top: 16px;
}
.detail-block h4 {
  margin: 0 0 8px;
  font-size: 14px;
  color: #0f172a;
}
.detail-block ul {
  margin: 0;
  padding-left: 18px;
  color: #334155;
  line-height: 1.6;
}
.lineage-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 20px;
}
.compact-list {
  columns: 2;
  column-gap: 24px;
}
.runtime-note {
  color: #64748b;
  font-size: 12px;
}
.error {
  color: #b91c1c;
  margin: 8px 0;
}
@media (max-width: 900px) {
  .summary-grid,
  .detail-grid,
  .lineage-grid {
    grid-template-columns: 1fr;
  }
  .compact-list {
    columns: 1;
  }
  .filters {
    flex-direction: column;
    align-items: stretch;
  }
}
</style>
