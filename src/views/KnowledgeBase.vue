<template>
  <section class="kb-page">
    <header class="kb-hero">
      <div class="kb-hero-copy">
        <span class="kb-eyebrow">Research Knowledge Base</span>
        <h1>📚 投研知识库</h1>
        <p class="kb-subtitle">
          基于已入库研报、公告与年报的检索问答、跨源对比和结构化事实查询。
          回答只引用知识库片段，带页级引用；缺少依据时会明确拒答。
        </p>
      </div>
      <div class="kb-hero-actions">
        <span class="kb-badge">{{ activeTabLabel }}</span>
        <span v-if="isAdmin" class="kb-badge kb-badge--admin">管理员 · 可上传/重解析</span>
      </div>
    </header>

    <nav class="kb-tabs" role="tablist" aria-label="知识库功能">
      <button
        v-for="tab in tabs"
        :key="tab.id"
        type="button"
        role="tab"
        class="kb-tab"
        :class="{ 'is-active': activeTab === tab.id }"
        :aria-selected="activeTab === tab.id"
        @click="activeTab = tab.id"
      >
        {{ tab.icon }} {{ tab.label }}
      </button>
    </nav>

    <p v-if="errorMessage" class="kb-alert">{{ errorMessage }}</p>

    <!-- ── 问答 / 检索 ───────────────────────────────────────────── -->
    <template v-if="activeTab === 'ask'">
      <section class="kb-card">
        <div class="kb-card-head">
          <div>
            <h2>提问或检索</h2>
            <p class="kb-hint">默认走问答（调用 LLM 并校验引用）；切到“仅检索”只返回片段，不产生回答。</p>
          </div>
          <div class="kb-mode-switch">
            <button
              type="button"
              class="kb-chip"
              :class="{ 'is-active': askMode === 'qa' }"
              @click="askMode = 'qa'"
            >回答</button>
            <button
              type="button"
              class="kb-chip"
              :class="{ 'is-active': askMode === 'search' }"
              @click="askMode = 'search'"
            >仅检索</button>
          </div>
        </div>

        <label class="kb-field kb-field--block">
          <span>问题</span>
          <textarea
            v-model="query"
            rows="3"
            maxlength="2000"
            placeholder="例如：贵州茅台 2025 年营业收入是多少？同比变化如何？"
            @keydown.ctrl.enter="runAsk"
          ></textarea>
        </label>

        <div class="kb-filter-grid">
          <label v-for="field in filterFields" :key="field.key" class="kb-field">
            <span>{{ field.label }}</span>
            <input
              v-model.trim="askFilters[field.key]"
              type="text"
              :placeholder="field.placeholder"
              @keyup.enter="runAsk"
            />
          </label>
          <label class="kb-field">
            <span>Top K（1-30）</span>
            <input v-model.number="askTopK" type="number" min="1" max="30" placeholder="默认 8" />
          </label>
        </div>

        <div class="kb-actions">
          <button
            type="button"
            class="kb-btn kb-btn--primary"
            :disabled="askLoading"
            @click="runAsk"
          >
            {{ askLoading ? '查询中…' : (askMode === 'qa' ? '提问' : '检索') }}
          </button>
          <button type="button" class="kb-btn" :disabled="askLoading" @click="clearAskFilters">
            清空筛选
          </button>
          <span v-if="askResult" class="kb-elapsed">
            耗时 {{ askResult.latency_ms ?? askResult.retrieval?.latency_ms ?? '—' }} ms
          </span>
        </div>

        <div v-if="askResult" class="kb-result">
          <template v-if="askMode === 'qa' || askResult.answer !== undefined">
            <div v-if="askResult.refused" class="kb-notice kb-notice--warn">
              <strong>未作答：</strong>
              知识库中没有足够依据回答该问题。
              <span v-if="askResult.refusal_reason">（{{ askResult.refusal_reason }}）</span>
            </div>
            <div class="kb-answer" :class="{ 'is-refused': askResult.refused }">
              {{ askResult.answer || '（无回答）' }}
            </div>
            <div v-if="(askResult.fabricated_numbers || []).length" class="kb-notice kb-notice--danger">
              回答中出现片段不支持的疑似数字：{{ askResult.fabricated_numbers.join('、') }}
            </div>
            <div v-if="(askResult.invalid_refs || []).length" class="kb-notice kb-notice--danger">
              无效引用编号：{{ askResult.invalid_refs.join('、') }}
            </div>
            <section v-if="(askResult.citations || []).length" class="kb-citations">
              <h3>引用来源</h3>
              <article
                v-for="citation in askResult.citations"
                :key="citation.ref + '-' + citation.doc_id"
                class="kb-citation"
              >
                <div class="kb-citation-head">
                  <span class="kb-ref">{{ citation.ref }}</span>
                  <strong>{{ citation.title || citation.doc_id }}</strong>
                  <span class="kb-muted">doc_id: {{ citation.doc_id }}</span>
                  <span v-if="(citation.pages || []).length" class="kb-page-tag">
                    第 {{ citation.pages.join(', ') }} 页
                  </span>
                  <span v-if="citation.citable_page === false" class="kb-tag kb-tag--warn">页码不可核验</span>
                </div>
                <p v-if="citation.quote" class="kb-quote">{{ citation.quote }}</p>
              </article>
            </section>
            <p class="kb-meta">
              模型：{{ askResult.model || '—' }}
              · fallback：{{ askResult.fallback_used ? '是' : '否' }}
              · 允许文档数：{{ askResult.retrieval?.allowed_doc_count ?? '—' }}
              · 命中片段：{{ askResult.retrieval?.hit_count ?? (askResult.retrieval?.doc_ids || []).length }}
              <template v-if="askResult.retrieval?.degraded"> · ⚠️ 检索降级</template>
            </p>
            <div v-if="(askResult.retrieval?.warnings || []).length" class="kb-notice kb-notice--warn">
              {{ askResult.retrieval.warnings.join('；') }}
            </div>
          </template>

          <template v-if="askMode === 'search' || askResult.hits">
            <div class="kb-section-head">
              <h3>命中片段</h3>
              <span class="kb-muted">
                {{ (askResult.hits || []).length }} 条 ·
                allowed docs {{ askResult.retrieval?.allowed_doc_count ?? '—' }} ·
                耗时 {{ askResult.retrieval?.latency_ms ?? '—' }} ms
              </span>
            </div>
            <div v-if="askResult.retrieval?.degraded" class="kb-notice kb-notice--warn">检索已降级</div>
            <div v-if="!(askResult.hits || []).length" class="kb-empty">没有命中的片段。</div>
            <article v-for="(hit, index) in askResult.hits || []" :key="hit.chunk_id || index" class="kb-hit">
              <div class="kb-hit-head">
                <strong>{{ hit.title || hit.doc_id }}</strong>
                <span class="kb-muted">doc_id: {{ hit.doc_id }}</span>
                <span v-if="(hit.pages || []).length" class="kb-page-tag">
                  p.{{ hit.pages.join(',') }}
                </span>
                <span v-if="hit.chunk_type" class="kb-tag">{{ hit.chunk_type }}</span>
                <span v-if="hit.citable_page === false" class="kb-tag kb-tag--warn">页码不可核验</span>
                <span class="kb-score">score {{ formatScore(hit.score) }}</span>
              </div>
              <p class="kb-hit-content">{{ hit.content }}</p>
            </article>
          </template>
        </div>
      </section>
    </template>

    <!-- ── 文档库 ───────────────────────────────────────────────── -->
    <template v-if="activeTab === 'docs'">
      <section class="kb-card">
        <div class="kb-card-head">
          <div>
            <h2>文档库</h2>
            <p class="kb-hint">按元数据筛选已入库文档。普通用户只读；上传与重新解析仅管理员可见。</p>
          </div>
          <button type="button" class="kb-btn" :disabled="docsLoading" @click="loadDocs(docsOffset)">
            {{ docsLoading ? '加载中…' : '刷新' }}
          </button>
        </div>

        <div class="kb-filter-grid">
          <label v-for="field in docFilterFields" :key="field.key" class="kb-field">
            <span>{{ field.label }}</span>
            <input
              v-model.trim="docFilters[field.key]"
              type="text"
              :placeholder="field.placeholder"
              @keyup.enter="loadDocs(0)"
            />
          </label>
        </div>
        <div class="kb-actions">
          <button type="button" class="kb-btn kb-btn--primary" :disabled="docsLoading" @click="loadDocs(0)">
            筛选
          </button>
          <button type="button" class="kb-btn" :disabled="docsLoading" @click="resetDocFilters">
            重置
          </button>
          <span class="kb-muted">共 {{ docsTotal }} 篇 · 当前 {{ docsOffset + 1 }}-{{ Math.min(docsOffset + docsLimit, docsTotal) }}</span>
        </div>

        <div v-if="docsLoading" class="kb-empty">文档加载中…</div>
        <div v-else-if="!docs.length" class="kb-empty">暂无文档。</div>
        <div v-else class="kb-table-wrap">
          <table class="kb-table">
            <thead>
              <tr>
                <th>doc_id</th>
                <th>标题</th>
                <th>类型</th>
                <th>股票 / 公司</th>
                <th>报告期</th>
                <th>披露日期</th>
                <th>来源</th>
                <th>状态</th>
                <th>片段</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="doc in docs" :key="doc.doc_id">
                <td class="kb-mono">{{ doc.doc_id }}</td>
                <td>
                  <div class="kb-doc-title">{{ doc.title || doc.filename || '—' }}</div>
                  <div v-if="doc.company" class="kb-muted">{{ doc.company }}</div>
                </td>
                <td>{{ docTypeLabel(doc.doc_type) }}</td>
                <td>{{ doc.ticker || doc.ts_code || '—' }}</td>
                <td>{{ doc.report_period || '—' }}</td>
                <td>{{ doc.published_at || '—' }}</td>
                <td>{{ doc.source || '—' }}</td>
                <td>
                  <span class="kb-tag" :class="statusClass(doc.status)">{{ doc.status || '—' }}</span>
                  <div v-if="doc.parse_status" class="kb-muted">解析：{{ doc.parse_status }}</div>
                </td>
                <td>{{ doc.knowledge_id_count ?? 0 }}</td>
                <td class="kb-row-actions">
                  <button type="button" class="kb-btn kb-btn--small" @click="inspectDoc(doc.doc_id)">
                    状态
                  </button>
                  <button
                    v-if="isAdmin"
                    type="button"
                    class="kb-btn kb-btn--small"
                    :disabled="reparsingId === doc.doc_id"
                    @click="reparseDoc(doc.doc_id)"
                  >
                    {{ reparsingId === doc.doc_id ? '提交中…' : '重解析' }}
                  </button>
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <div class="kb-pager">
          <button type="button" class="kb-btn kb-btn--small" :disabled="docsLoading || docsOffset <= 0" @click="loadDocs(Math.max(0, docsOffset - docsLimit))">
            上一页
          </button>
          <button type="button" class="kb-btn kb-btn--small" :disabled="docsLoading || docsOffset + docsLimit >= docsTotal" @click="loadDocs(docsOffset + docsLimit)">
            下一页
          </button>
        </div>

        <div v-if="docInspect" class="kb-doc-status">
          <div class="kb-section-head">
            <h3>文档状态 · {{ docInspect.doc_id }}</h3>
            <button type="button" class="kb-btn kb-btn--small" @click="docInspect = null">关闭</button>
          </div>
          <div class="kb-status-grid">
            <div><span>状态</span><strong>{{ docInspect.status || '—' }}</strong></div>
            <div><span>解析</span><strong>{{ docInspect.parse_status || '—' }}</strong></div>
            <div><span>摘要</span><strong>{{ docInspect.summary_status || '—' }}</strong></div>
            <div><span>知识片段</span><strong>{{ docInspect.knowledge_id_count ?? 0 }}</strong></div>
            <div><span>更新时间</span><strong>{{ docInspect.updated_at || '—' }}</strong></div>
          </div>
          <pre v-if="docInspect.preprocessing" class="kb-pre">{{ prettyJson(docInspect.preprocessing) }}</pre>
        </div>
      </section>

      <section v-if="isAdmin" class="kb-card">
        <div class="kb-card-head">
          <div>
            <h2>上传文档（管理员）</h2>
            <p class="kb-hint">上传原件后进入后台队列异步解析、入库；重复文件会被识别。</p>
          </div>
        </div>
        <form class="kb-form-grid" @submit.prevent="submitUpload">
          <label class="kb-field kb-field--block kb-span-2">
            <span>文件 *</span>
            <input ref="fileInput" type="file" accept=".pdf,.docx,.doc,.txt,.md,.png,.jpg,.jpeg" @change="onFileChange" />
          </label>
          <label class="kb-field">
            <span>标题 *</span>
            <input v-model.trim="uploadForm.title" type="text" placeholder="贵州茅台2025年年报" />
          </label>
          <label class="kb-field">
            <span>文档类型 *</span>
            <select v-model="uploadForm.doc_type">
              <option value="">请选择</option>
              <option v-for="option in docTypeOptions" :key="option.value" :value="option.value">
                {{ option.label }}
              </option>
            </select>
          </label>
          <label v-for="field in uploadFields" :key="field.key" class="kb-field">
            <span>{{ field.label }}</span>
            <input v-model.trim="uploadForm[field.key]" type="text" :placeholder="field.placeholder" />
          </label>
          <div class="kb-actions kb-span-2">
            <button type="submit" class="kb-btn kb-btn--primary" :disabled="uploading">
              {{ uploading ? '上传中…' : '上传并入队' }}
            </button>
            <button type="button" class="kb-btn" :disabled="uploading" @click="resetUpload">重置</button>
            <span v-if="uploadMessage" class="kb-muted">{{ uploadMessage }}</span>
          </div>
        </form>
        <div v-if="uploadResult" class="kb-status-grid">
          <div><span>doc_id</span><strong>{{ uploadResult.doc_id || '—' }}</strong></div>
          <div><span>重复</span><strong>{{ uploadResult.duplicate ? '是' : '否' }}</strong></div>
          <div><span>状态</span><strong>{{ uploadResult.status || '—' }}</strong></div>
          <div><span>任务</span><strong>{{ uploadResult.job_id || '—' }}</strong></div>
        </div>
      </section>
    </template>

    <!-- ── 跨源对比 ─────────────────────────────────────────────── -->
    <template v-if="activeTab === 'compare'">
      <section class="kb-card">
        <div class="kb-card-head">
          <div>
            <h2>跨源对比</h2>
            <p class="kb-hint">
              对两组文档的结构化事实做确定性 diff（按 ts_code / 报告期 / 指标键对齐），LLM 只解释差异，不重新计算。
            </p>
          </div>
        </div>

        <div class="kb-compare-pickers">
          <label class="kb-field kb-field--block">
            <span>左侧文档 ID（逗号分隔，如 B01, B02）</span>
            <input v-model.trim="compareForm.left" type="text" placeholder="B01" />
          </label>
          <label class="kb-field kb-field--block">
            <span>右侧文档 ID（逗号分隔）</span>
            <input v-model.trim="compareForm.right" type="text" placeholder="B02" />
          </label>
        </div>
        <div v-if="docs.length" class="kb-doc-picks">
          <span class="kb-muted">快速加入：</span>
          <span v-for="doc in docs.slice(0, 30)" :key="'pick-' + doc.doc_id" class="kb-pick">
            <span class="kb-mono">{{ doc.doc_id }}</span>
            <button type="button" class="kb-btn kb-btn--tiny" @click="addCompareDoc('left', doc.doc_id)">左</button>
            <button type="button" class="kb-btn kb-btn--tiny" @click="addCompareDoc('right', doc.doc_id)">右</button>
          </span>
        </div>

        <div class="kb-filter-grid">
          <label class="kb-field">
            <span>证券代码</span>
            <input v-model.trim="compareForm.ts_code" type="text" placeholder="600519.SH" />
          </label>
          <label class="kb-field">
            <span>报告期</span>
            <input v-model.trim="compareForm.period" type="text" placeholder="2025-12-31" />
          </label>
          <label class="kb-field">
            <span>限定指标（逗号分隔，可空）</span>
            <input v-model.trim="compareForm.metrics" type="text" placeholder="revenue,net_profit" />
          </label>
          <label class="kb-field">
            <span>绝对容差</span>
            <input v-model.trim="compareForm.absolute_tolerance" type="text" placeholder="0" />
          </label>
          <label class="kb-field">
            <span>相对容差</span>
            <input v-model.trim="compareForm.relative_tolerance" type="text" placeholder="0" />
          </label>
        </div>
        <div class="kb-actions">
          <label class="kb-check">
            <input v-model="compareForm.explain" type="checkbox" />
            生成 LLM 差异解释
          </label>
          <button type="button" class="kb-btn kb-btn--primary" :disabled="compareLoading" @click="runCompare">
            {{ compareLoading ? '对比中…' : '开始对比' }}
          </button>
          <span class="kb-muted">历史报告：</span>
          <input v-model.trim="reportLookupId" class="kb-inline-input" type="text" placeholder="cmp_..." />
          <button type="button" class="kb-btn kb-btn--small" :disabled="compareLoading || !reportLookupId" @click="loadCompareReport">
            查询报告
          </button>
        </div>

        <div v-if="compareReport" class="kb-result">
          <p class="kb-meta">
            报告 {{ compareReport.report_id || '—' }}
            · 创建人 {{ compareReport.created_by || '—' }}
            · 耗时 {{ compareReport.latency_ms ?? '—' }} ms
            · 模型 {{ compareReport.model || '—' }}
          </p>
          <div v-if="compareReport.explanation_error && compareReport.explanation_error !== 'disabled'" class="kb-notice kb-notice--warn">
            解释生成失败：{{ compareReport.explanation_error }}
            <template v-if="(compareReport.fabricated_numbers || []).length">
              （不支持的编号：{{ compareReport.fabricated_numbers.join('、') }}）
            </template>
          </div>
          <div v-if="compareReport.explanation" class="kb-answer">{{ compareReport.explanation }}</div>

          <div class="kb-summary-grid">
            <div v-for="(value, key) in compareReport.diff?.summary || {}" :key="'sum-' + key" class="kb-summary-item">
              <span>{{ summaryLabel(key) }}</span>
              <strong>{{ value }}</strong>
            </div>
          </div>

          <div class="kb-section-head">
            <h3>差异明细（{{ (compareReport.diff?.items || []).length }}）</h3>
            <span class="kb-muted">版本 {{ compareReport.diff?.version || '—' }}</span>
          </div>
          <div v-if="!(compareReport.diff?.items || []).length" class="kb-empty">没有可对比的事实项。</div>
          <div v-else class="kb-table-wrap">
            <table class="kb-table kb-table--dense">
              <thead>
                <tr>
                  <th>状态</th>
                  <th>指标</th>
                  <th>期间</th>
                  <th>左侧值</th>
                  <th>右侧值</th>
                  <th>差值</th>
                  <th>差异%</th>
                  <th>校验</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="(item, index) in compareReport.diff?.items || []" :key="index">
                  <td>
                    <span class="kb-tag" :class="diffStatusClass(item.status)">{{ item.status }}</span>
                    <div v-if="item.missing_side" class="kb-muted">缺：{{ item.missing_side }}</div>
                    <div v-if="item.basis_differs" class="kb-muted">口径/期间基准不同</div>
                  </td>
                  <td>
                    <div>{{ item.key?.metric || '—' }}</div>
                    <div v-if="item.key?.caliber" class="kb-muted">{{ item.key.caliber }}</div>
                  </td>
                  <td>
                    <div>{{ item.key?.period || '—' }}</div>
                    <div v-if="item.key?.period_basis" class="kb-muted">{{ item.key.period_basis }}</div>
                  </td>
                  <td>
                    <div v-for="fact in item.left || []" :key="fact.fact_id || fact.doc_id">
                      {{ fact.value_raw || fact.value_num || '—' }}
                      <span v-if="fact.unit_raw" class="kb-muted">{{ fact.unit_raw }}</span>
                      <span class="kb-muted"> · {{ fact.doc_id }}<template v-if="fact.page"> p.{{ fact.page }}</template></span>
                    </div>
                    <span v-if="!(item.left || []).length" class="kb-muted">—</span>
                  </td>
                  <td>
                    <div v-for="fact in item.right || []" :key="fact.fact_id || fact.doc_id">
                      {{ fact.value_raw || fact.value_num || '—' }}
                      <span v-if="fact.unit_raw" class="kb-muted">{{ fact.unit_raw }}</span>
                      <span class="kb-muted"> · {{ fact.doc_id }}<template v-if="fact.page"> p.{{ fact.page }}</template></span>
                    </div>
                    <span v-if="!(item.right || []).length" class="kb-muted">—</span>
                  </td>
                  <td>{{ item.abs_diff ?? '—' }}</td>
                  <td>{{ item.pct_diff != null ? item.pct_diff + '%' : '—' }}</td>
                  <td>{{ item.range_check || '—' }}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </section>
    </template>

    <!-- ── 事实库 ───────────────────────────────────────────────── -->
    <template v-if="activeTab === 'facts'">
      <section class="kb-card">
        <div class="kb-card-head">
          <div>
            <h2>事实库（只读）</h2>
            <p class="kb-hint">从入库文档中抽取的结构化指标事实，带来源文档与页码，用于对比与核查。</p>
          </div>
          <button type="button" class="kb-btn" :disabled="factsLoading" @click="loadFacts">
            {{ factsLoading ? '加载中…' : '刷新' }}
          </button>
        </div>
        <div class="kb-filter-grid">
          <label v-for="field in factFilterFields" :key="field.key" class="kb-field">
            <span>{{ field.label }}</span>
            <input
              v-model.trim="factFilters[field.key]"
              type="text"
              :placeholder="field.placeholder"
              @keyup.enter="loadFacts"
            />
          </label>
        </div>
        <div class="kb-actions">
          <button type="button" class="kb-btn kb-btn--primary" :disabled="factsLoading" @click="loadFacts">
            查询
          </button>
          <button type="button" class="kb-btn" :disabled="factsLoading" @click="resetFactFilters">
            重置
          </button>
          <span class="kb-muted">共 {{ factsTotal }} 条</span>
        </div>

        <div v-if="factsLoading" class="kb-empty">事实加载中…</div>
        <div v-else-if="!facts.length" class="kb-empty">暂无事实。</div>
        <div v-else class="kb-table-wrap">
          <table class="kb-table">
            <thead>
              <tr>
                <th>证券</th>
                <th>期间</th>
                <th>指标</th>
                <th>数值</th>
                <th>单位</th>
                <th>口径</th>
                <th>来源</th>
                <th>页码</th>
                <th>审核</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="(fact, index) in facts" :key="fact.fact_id || index">
                <td>{{ fact.ts_code || '—' }}</td>
                <td>
                  <div>{{ fact.period || '—' }}</div>
                  <div v-if="fact.period_basis" class="kb-muted">{{ fact.period_basis }}</div>
                </td>
                <td>{{ fact.metric || '—' }}</td>
                <td>{{ fact.value_raw || fact.value_num || fact.value_text || '—' }}</td>
                <td>{{ fact.unit_raw || fact.unit || fact.currency || '—' }}</td>
                <td>{{ fact.caliber || '—' }}</td>
                <td class="kb-mono">{{ fact.doc_id || '—' }}</td>
                <td>{{ fact.page ?? '—' }}</td>
                <td>{{ fact.review_status || '—' }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    </template>
  </section>
</template>

<script setup>
import { computed, onMounted, onUnmounted, reactive, ref } from 'vue'
import {
  askKb,
  compareKbDocuments,
  getKbCompareReport,
  getKbDocumentStatus,
  listKbDocuments,
  listKbFacts,
  reparseKbDocument,
  searchKb,
  uploadKbDocument,
} from '../api/kb'

const props = defineProps({
  currentUser: {
    type: Object,
    default: () => ({}),
  },
})

const isAdmin = computed(() => props.currentUser?.is_admin === true)

const tabs = [
  { id: 'ask', icon: '💬', label: '问答 / 检索' },
  { id: 'docs', icon: '📄', label: '文档库' },
  { id: 'compare', icon: '⚖️', label: '跨源对比' },
  { id: 'facts', icon: '📌', label: '事实库' },
]
const activeTab = ref('ask')
const activeTabLabel = computed(() => {
  const tab = tabs.find((item) => item.id === activeTab.value)
  return tab ? tab.label : ''
})

const errorMessage = ref('')

function extractError(err, fallback = '请求失败') {
  const detail = err?.response?.data?.detail
  if (typeof detail === 'string') return detail
  if (detail?.message) return detail.message
  if (Array.isArray(detail)) {
    return detail.map((item) => item?.msg || JSON.stringify(item)).join('；')
  }
  return err?.message || fallback
}

const docTypeOptions = [
  { value: 'annual_report', label: '年报 annual_report' },
  { value: 'semi_annual_report', label: '半年报 semi_annual_report' },
  { value: 'quarterly_report', label: '季报 quarterly_report' },
  { value: 'research_report', label: '研报 research_report' },
  { value: 'announcement', label: '公告 announcement' },
  { value: 'prospectus', label: '招股书 prospectus' },
  { value: 'other', label: '其他 other' },
]

function docTypeLabel(value) {
  if (!value) return '—'
  const found = docTypeOptions.find((option) => option.value === value)
  return found ? found.label.split(' ')[0] : value
}

function formatScore(score) {
  if (score === null || score === undefined) return '—'
  const num = Number(score)
  return Number.isFinite(num) ? num.toFixed(4) : String(score)
}

function statusClass(status) {
  if (status === 'active') return 'kb-tag--ok'
  if (status === 'failed') return 'kb-tag--danger'
  if (status === 'pending' || status === 'uploading') return 'kb-tag--warn'
  return ''
}

function diffStatusClass(status) {
  if (status === 'match') return 'kb-tag--ok'
  if (status === 'value_diff') return 'kb-tag--warn'
  if (status === 'missing') return 'kb-tag--danger'
  return ''
}

const summaryLabels = {
  left_facts: '左侧事实',
  right_facts: '右侧事实',
  items: '对比项',
  completions: '预测完成度项',
  match: '一致',
  value_diff: '数值差异',
  unit_mismatch: '单位不一致',
  caliber_mismatch: '口径不一致',
  missing: '缺失',
  basis_differs: '基准不同',
}
function summaryLabel(key) {
  return summaryLabels[key] || key
}

function prettyJson(value) {
  try {
    return JSON.stringify(value, null, 2)
  } catch {
    return String(value)
  }
}

// ── 问答 / 检索 ────────────────────────────────────────────────────
const askMode = ref('qa')
const query = ref('')
const askLoading = ref(false)
const askResult = ref(null)
const askTopK = ref(null)
const askFilters = reactive({
  ticker: '',
  doc_type: '',
  report_period: '',
  published_at_lte: '',
  industry_name: '',
  source: '',
  doc_id: '',
})

const filterFields = [
  { key: 'ticker', label: '股票代码', placeholder: '600519 / 600519.SH' },
  { key: 'doc_type', label: '文档类型', placeholder: 'annual_report' },
  { key: 'report_period', label: '报告期', placeholder: '2025-12-31' },
  { key: 'published_at_lte', label: '披露日期 ≤', placeholder: '2026-04-30' },
  { key: 'industry_name', label: '行业', placeholder: '食品饮料' },
  { key: 'source', label: '来源', placeholder: 'cninfo' },
  { key: 'doc_id', label: '限定文档 ID', placeholder: 'B01（可逗号分隔）' },
]

function cleanFilters(source) {
  const out = {}
  for (const [key, value] of Object.entries(source)) {
    const text = typeof value === 'string' ? value.trim() : value
    if (text === '' || text === null || text === undefined) continue
    if (key === 'doc_id' && typeof text === 'string' && (text.includes(',') || text.includes('，'))) {
      out[key] = text.split(/[,，\s]+/).map((part) => part.trim()).filter(Boolean)
    } else {
      out[key] = text
    }
  }
  return out
}

async function runAsk() {
  errorMessage.value = ''
  const text = query.value.trim()
  if (!text) {
    errorMessage.value = '请输入问题或检索词'
    return
  }
  askLoading.value = true
  askResult.value = null
  try {
    const payload = {
      query: text,
      filters: cleanFilters(askFilters),
      top_k: askTopK.value || undefined,
    }
    askResult.value = askMode.value === 'qa' ? await askKb(payload) : await searchKb(payload)
  } catch (err) {
    errorMessage.value = extractError(err, '知识库查询失败')
  } finally {
    askLoading.value = false
  }
}

function clearAskFilters() {
  for (const key of Object.keys(askFilters)) askFilters[key] = ''
  askTopK.value = null
}

// ── 文档库 ─────────────────────────────────────────────────────────
const docs = ref([])
const docsTotal = ref(0)
const docsLoading = ref(false)
const docsOffset = ref(0)
const docsLimit = 50
const docInspect = ref(null)
const reparsingId = ref('')
const docFilters = reactive({
  ticker: '',
  doc_type: '',
  report_period: '',
  published_at_lte: '',
  industry_name: '',
  source: '',
  doc_id: '',
})

const docFilterFields = [
  { key: 'ticker', label: '股票代码', placeholder: '600519' },
  { key: 'doc_type', label: '文档类型', placeholder: 'annual_report' },
  { key: 'report_period', label: '报告期', placeholder: '2025-12-31' },
  { key: 'published_at_lte', label: '披露日期 ≤', placeholder: '2026-04-30' },
  { key: 'industry_name', label: '行业', placeholder: '食品饮料' },
  { key: 'source', label: '来源', placeholder: 'cninfo' },
  { key: 'doc_id', label: '文档 ID', placeholder: 'B01' },
]

async function loadDocs(offset = docsOffset.value) {
  errorMessage.value = ''
  docsLoading.value = true
  try {
    const params = {
      ...cleanFilters(docFilters),
      limit: docsLimit,
      offset: Math.max(0, offset),
    }
    const res = await listKbDocuments(params)
    docs.value = res.items || []
    docsTotal.value = Number(res.total || 0)
    docsOffset.value = Number(res.offset ?? params.offset)
  } catch (err) {
    errorMessage.value = extractError(err, '文档列表加载失败')
  } finally {
    docsLoading.value = false
  }
}

function resetDocFilters() {
  for (const key of Object.keys(docFilters)) docFilters[key] = ''
  loadDocs(0)
}

async function inspectDoc(docId) {
  errorMessage.value = ''
  try {
    docInspect.value = await getKbDocumentStatus(docId)
  } catch (err) {
    errorMessage.value = extractError(err, '获取文档状态失败')
  }
}

async function reparseDoc(docId) {
  errorMessage.value = ''
  reparsingId.value = docId
  try {
    await reparseKbDocument(docId)
    await loadDocs(docsOffset.value)
    await inspectDoc(docId)
  } catch (err) {
    errorMessage.value = extractError(err, '提交重解析失败')
  } finally {
    reparsingId.value = ''
  }
}

// ── 管理员上传 ─────────────────────────────────────────────────────
const uploadForm = reactive({
  title: '',
  doc_type: '',
  ticker: '',
  ts_code: '',
  company: '',
  report_period: '',
  published_at: '',
  industry: '',
  industry_name: '',
  source: '',
  source_url: '',
  license: '',
  doc_id: '',
})
const uploadFields = [
  { key: 'ticker', label: '股票代码', placeholder: '600519' },
  { key: 'ts_code', label: 'TS 代码', placeholder: '600519.SH' },
  { key: 'company', label: '公司', placeholder: '贵州茅台' },
  { key: 'report_period', label: '报告期', placeholder: '2025-12-31' },
  { key: 'published_at', label: '披露日期', placeholder: '2026-04-17' },
  { key: 'industry', label: '行业', placeholder: '食品饮料' },
  { key: 'industry_name', label: '行业名称', placeholder: '食品饮料' },
  { key: 'source', label: '来源', placeholder: 'cninfo' },
  { key: 'source_url', label: '来源 URL', placeholder: 'https://...' },
  { key: 'license', label: '许可', placeholder: '' },
  { key: 'doc_id', label: 'doc_id（可空，自动生成）', placeholder: '可选' },
]
const fileInput = ref(null)
const uploadFile = ref(null)
const uploading = ref(false)
const uploadMessage = ref('')
const uploadResult = ref(null)

function onFileChange(event) {
  uploadFile.value = event.target.files?.[0] || null
}

async function submitUpload() {
  errorMessage.value = ''
  uploadMessage.value = ''
  uploadResult.value = null
  if (!uploadFile.value) {
    errorMessage.value = '请选择要上传的文件'
    return
  }
  if (!uploadForm.title || !uploadForm.doc_type) {
    errorMessage.value = '标题和文档类型为必填项'
    return
  }
  uploading.value = true
  try {
    const form = new FormData()
    form.append('file', uploadFile.value)
    for (const [key, value] of Object.entries(uploadForm)) {
      if (value !== '' && value !== null && value !== undefined) form.append(key, value)
    }
    const res = await uploadKbDocument(form)
    uploadResult.value = res
    uploadMessage.value = res.duplicate ? '检测到重复文档，未重复入队' : '已上传并加入解析队列'
    await loadDocs(0)
  } catch (err) {
    errorMessage.value = extractError(err, '文档上传失败')
  } finally {
    uploading.value = false
  }
}

function resetUpload() {
  for (const key of Object.keys(uploadForm)) uploadForm[key] = ''
  uploadFile.value = null
  if (fileInput.value) fileInput.value.value = ''
  uploadMessage.value = ''
  uploadResult.value = null
}

// ── 跨源对比 ───────────────────────────────────────────────────────
const compareForm = reactive({
  left: '',
  right: '',
  ts_code: '',
  period: '',
  metrics: '',
  absolute_tolerance: '0',
  relative_tolerance: '0',
  explain: true,
})
const compareLoading = ref(false)
const compareResult = ref(null)
const reportLookupId = ref('')
const compareReport = computed(() => {
  if (!compareResult.value) return null
  return compareResult.value.report || compareResult.value
})

function parseIds(text) {
  return String(text || '')
    .split(/[,，\s]+/)
    .map((part) => part.trim())
    .filter(Boolean)
}

function parseMetrics(text) {
  return parseIds(text)
}

function addCompareDoc(side, docId) {
  const current = parseIds(compareForm[side])
  if (!current.includes(docId)) current.push(docId)
  compareForm[side] = current.join(', ')
}

async function runCompare() {
  errorMessage.value = ''
  const left = parseIds(compareForm.left)
  const right = parseIds(compareForm.right)
  if (!left.length || !right.length) {
    errorMessage.value = '请至少填写左右各一个文档 ID'
    return
  }
  compareLoading.value = true
  compareResult.value = null
  try {
    const payload = {
      left_doc_ids: left,
      right_doc_ids: right,
      explain: compareForm.explain,
      absolute_tolerance: compareForm.absolute_tolerance || '0',
      relative_tolerance: compareForm.relative_tolerance || '0',
    }
    if (compareForm.ts_code) payload.ts_code = compareForm.ts_code
    if (compareForm.period) payload.period = compareForm.period
    const metrics = parseMetrics(compareForm.metrics)
    if (metrics.length) payload.metrics = metrics
    compareResult.value = await compareKbDocuments(payload)
    if (compareResult.value?.report_id) reportLookupId.value = compareResult.value.report_id
  } catch (err) {
    errorMessage.value = extractError(err, '跨源对比失败')
  } finally {
    compareLoading.value = false
  }
}

async function loadCompareReport() {
  errorMessage.value = ''
  const id = reportLookupId.value.trim()
  if (!id) return
  compareLoading.value = true
  try {
    compareResult.value = await getKbCompareReport(id)
  } catch (err) {
    errorMessage.value = extractError(err, '查询对比报告失败')
  } finally {
    compareLoading.value = false
  }
}

// ── 事实库 ─────────────────────────────────────────────────────────
const facts = ref([])
const factsTotal = ref(0)
const factsLoading = ref(false)
const factFilters = reactive({
  ts_code: '',
  period: '',
  metric: '',
  doc_id: '',
  review_status: '',
})
const factFilterFields = [
  { key: 'ts_code', label: '证券代码', placeholder: '600519.SH' },
  { key: 'period', label: '报告期', placeholder: '2025-12-31' },
  { key: 'metric', label: '指标', placeholder: 'revenue' },
  { key: 'doc_id', label: '文档 ID', placeholder: 'B01' },
  { key: 'review_status', label: '审核状态', placeholder: 'approved / pending' },
]

async function loadFacts() {
  errorMessage.value = ''
  factsLoading.value = true
  try {
    const res = await listKbFacts({ ...cleanFilters(factFilters), limit: 200 })
    facts.value = res.items || []
    factsTotal.value = Number(res.total ?? facts.value.length)
  } catch (err) {
    errorMessage.value = extractError(err, '事实库查询失败')
  } finally {
    factsLoading.value = false
  }
}

function resetFactFilters() {
  for (const key of Object.keys(factFilters)) factFilters[key] = ''
  loadFacts()
}

onMounted(() => {
  loadDocs(0)
})
onUnmounted(() => {
  docs.value = []
})
</script>

<style scoped>
.kb-page {
  --kb-accent: #6d28d9;
  --kb-accent-soft: #f5f3ff;
  --kb-accent-line: rgba(109, 40, 217, 0.22);
  --kb-border: #e5e7eb;
  --kb-border-soft: #eef2f7;
  --kb-surface: #ffffff;
  --kb-surface-muted: #f8fafc;
  --kb-text: #0f172a;
  --kb-text-soft: #334155;
  --kb-muted: #64748b;
  --kb-danger: #b91c1c;
  --kb-danger-soft: #fef2f2;
  --kb-ok: #047857;
  --kb-ok-soft: #ecfdf5;
  --kb-warn: #b45309;
  --kb-warn-soft: #fffbeb;

  box-sizing: border-box;
  width: 100%;
  max-width: 1480px;
  margin: 0 auto;
  padding: 28px 28px 48px;
  color: var(--kb-text);
  font-size: 13px;
  line-height: 1.55;
}

.kb-page *,
.kb-page *::before,
.kb-page *::after {
  box-sizing: border-box;
}

.kb-hero {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 24px;
  padding-bottom: 18px;
}

.kb-eyebrow {
  display: inline-block;
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: var(--kb-accent);
}

.kb-hero h1 {
  margin: 6px 0 8px;
  font-size: 26px;
  font-weight: 750;
  letter-spacing: -0.02em;
}

.kb-subtitle {
  margin: 0;
  max-width: 720px;
  color: var(--kb-muted);
  line-height: 1.7;
}

.kb-hero-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  padding-top: 18px;
}

.kb-badge {
  display: inline-flex;
  align-items: center;
  height: 28px;
  padding: 0 11px;
  border-radius: 999px;
  border: 1px solid var(--kb-border);
  background: var(--kb-surface-muted);
  color: var(--kb-text-soft);
  font-size: 12px;
  white-space: nowrap;
}

.kb-badge--admin {
  border-color: var(--kb-accent-line);
  background: var(--kb-accent-soft);
  color: var(--kb-accent);
}

.kb-tabs {
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
  padding: 6px;
  margin-bottom: 16px;
  border: 1px solid var(--kb-border);
  border-radius: 12px;
  background: var(--kb-surface-muted);
}

.kb-tab {
  appearance: none;
  border: 1px solid transparent;
  border-radius: 8px;
  background: transparent;
  color: var(--kb-muted);
  padding: 8px 14px;
  font: inherit;
  font-weight: 600;
  cursor: pointer;
}

.kb-tab:hover { color: var(--kb-text); }
.kb-tab.is-active {
  background: var(--kb-surface);
  border-color: var(--kb-border);
  color: var(--kb-accent);
  box-shadow: 0 1px 2px rgba(15, 23, 42, 0.06);
}

.kb-card {
  background: var(--kb-surface);
  border: 1px solid var(--kb-border);
  border-radius: 14px;
  padding: 18px 20px;
  margin-bottom: 16px;
}

.kb-card-head {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 16px;
  margin-bottom: 14px;
}

.kb-card-head h2 {
  margin: 0 0 4px;
  font-size: 16px;
  font-weight: 700;
}

.kb-hint {
  margin: 0;
  color: var(--kb-muted);
  font-size: 12px;
}

.kb-mode-switch {
  display: inline-flex;
  gap: 4px;
  padding: 3px;
  border: 1px solid var(--kb-border);
  border-radius: 999px;
  background: var(--kb-surface-muted);
}

.kb-chip {
  appearance: none;
  border: none;
  border-radius: 999px;
  background: transparent;
  color: var(--kb-muted);
  padding: 5px 12px;
  font: inherit;
  font-size: 12px;
  cursor: pointer;
}
.kb-chip.is-active {
  background: var(--kb-surface);
  color: var(--kb-accent);
  font-weight: 600;
  box-shadow: 0 1px 2px rgba(15, 23, 42, 0.08);
}

.kb-field {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
}
.kb-field > span {
  font-size: 11px;
  font-weight: 600;
  color: var(--kb-muted);
}
.kb-field input,
.kb-field select,
.kb-field textarea {
  width: 100%;
  border: 1px solid var(--kb-border);
  border-radius: 8px;
  background: var(--kb-surface);
  color: var(--kb-text);
  padding: 7px 10px;
  font: inherit;
}
.kb-field textarea { resize: vertical; min-height: 80px; }
.kb-field input:focus,
.kb-field select:focus,
.kb-field textarea:focus {
  outline: none;
  border-color: var(--kb-accent);
  box-shadow: 0 0 0 3px rgba(109, 40, 217, 0.1);
}
.kb-field--block { width: 100%; margin-bottom: 12px; }

.kb-filter-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(170px, 1fr));
  gap: 10px;
  margin-bottom: 12px;
}

.kb-actions {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
  margin-bottom: 8px;
}

.kb-btn {
  appearance: none;
  border: 1px solid var(--kb-border);
  border-radius: 8px;
  background: var(--kb-surface);
  color: var(--kb-text);
  padding: 7px 13px;
  font: inherit;
  font-weight: 600;
  cursor: pointer;
}
.kb-btn:hover:not(:disabled) { border-color: var(--kb-accent-line); color: var(--kb-accent); }
.kb-btn:disabled { opacity: 0.55; cursor: not-allowed; }
.kb-btn--primary {
  border-color: var(--kb-accent);
  background: var(--kb-accent);
  color: #fff;
}
.kb-btn--primary:hover:not(:disabled) { color: #fff; background: #5b21b6; }
.kb-btn--small { padding: 4px 9px; font-size: 12px; }
.kb-btn--tiny { padding: 2px 6px; font-size: 11px; }

.kb-inline-input {
  border: 1px solid var(--kb-border);
  border-radius: 8px;
  padding: 6px 9px;
  font: inherit;
  min-width: 160px;
}

.kb-alert {
  margin: 0 0 14px;
  padding: 10px 13px;
  border: 1px solid #fecaca;
  border-radius: 10px;
  background: var(--kb-danger-soft);
  color: var(--kb-danger);
}

.kb-result { margin-top: 16px; }
.kb-section-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  margin: 16px 0 8px;
}
.kb-section-head h3 { margin: 0; font-size: 14px; }

.kb-answer {
  white-space: pre-wrap;
  padding: 13px 15px;
  border-radius: 10px;
  border: 1px solid var(--kb-border-soft);
  background: var(--kb-surface-muted);
  font-size: 13.5px;
  line-height: 1.75;
}
.kb-answer.is-refused { border-color: #fde68a; background: var(--kb-warn-soft); }

.kb-notice {
  margin: 10px 0;
  padding: 9px 12px;
  border-radius: 9px;
  font-size: 12.5px;
}
.kb-notice--warn { background: var(--kb-warn-soft); color: var(--kb-warn); border: 1px solid #fde68a; }
.kb-notice--danger { background: var(--kb-danger-soft); color: var(--kb-danger); border: 1px solid #fecaca; }

.kb-citations { margin-top: 12px; }
.kb-citations h3 { margin: 0 0 8px; font-size: 14px; }
.kb-citation {
  border: 1px solid var(--kb-border-soft);
  border-radius: 10px;
  padding: 10px 12px;
  margin-bottom: 8px;
  background: var(--kb-surface);
}
.kb-citation-head {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.kb-ref {
  display: inline-flex;
  align-items: center;
  padding: 1px 7px;
  border-radius: 999px;
  background: var(--kb-accent-soft);
  color: var(--kb-accent);
  font-size: 11px;
  font-weight: 700;
}
.kb-quote {
  margin: 7px 0 0;
  color: var(--kb-text-soft);
  font-size: 12.5px;
  line-height: 1.65;
  white-space: pre-wrap;
}

.kb-meta { color: var(--kb-muted); font-size: 12px; margin: 10px 0 0; }

.kb-hit {
  border: 1px solid var(--kb-border-soft);
  border-radius: 10px;
  padding: 10px 12px;
  margin-top: 8px;
  background: var(--kb-surface);
}
.kb-hit-head {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  margin-bottom: 6px;
}
.kb-hit-content {
  margin: 0;
  white-space: pre-wrap;
  color: var(--kb-text-soft);
  line-height: 1.65;
}
.kb-score { margin-left: auto; color: var(--kb-muted); font-size: 12px; font-variant-numeric: tabular-nums; }

.kb-tag {
  display: inline-flex;
  align-items: center;
  padding: 1px 7px;
  border-radius: 999px;
  border: 1px solid var(--kb-border);
  background: var(--kb-surface-muted);
  color: var(--kb-text-soft);
  font-size: 11px;
  white-space: nowrap;
}
.kb-tag--ok { border-color: #a7f3d0; background: var(--kb-ok-soft); color: var(--kb-ok); }
.kb-tag--warn { border-color: #fde68a; background: var(--kb-warn-soft); color: var(--kb-warn); }
.kb-tag--danger { border-color: #fecaca; background: var(--kb-danger-soft); color: var(--kb-danger); }

.kb-page-tag {
  padding: 1px 7px;
  border-radius: 999px;
  background: var(--kb-accent-soft);
  color: var(--kb-accent);
  font-size: 11px;
  white-space: nowrap;
}

.kb-empty {
  padding: 24px;
  text-align: center;
  color: var(--kb-muted);
  border: 1px dashed var(--kb-border);
  border-radius: 10px;
  background: var(--kb-surface-muted);
}
.kb-muted { color: var(--kb-muted); font-size: 12px; }
.kb-mono { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 12px; }

.kb-table-wrap { overflow-x: auto; border: 1px solid var(--kb-border); border-radius: 10px; }
.kb-table { width: 100%; border-collapse: collapse; min-width: 760px; }
.kb-table th,
.kb-table td {
  padding: 8px 10px;
  border-bottom: 1px solid var(--kb-border-soft);
  text-align: left;
  vertical-align: top;
}
.kb-table th {
  background: var(--kb-surface-muted);
  color: var(--kb-muted);
  font-size: 11px;
  font-weight: 700;
  white-space: nowrap;
}
.kb-table tbody tr:last-child td { border-bottom: none; }
.kb-table--dense td { font-size: 12px; }
.kb-row-actions { white-space: nowrap; display: flex; gap: 6px; }
.kb-doc-title { font-weight: 600; }

.kb-pager { display: flex; justify-content: flex-end; gap: 8px; margin-top: 10px; }

.kb-doc-status {
  margin-top: 16px;
  border: 1px solid var(--kb-border-soft);
  border-radius: 10px;
  padding: 12px 14px;
  background: var(--kb-surface-muted);
}
.kb-status-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
  gap: 8px;
  margin-top: 10px;
}
.kb-status-grid > div {
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 8px 10px;
  border: 1px solid var(--kb-border-soft);
  border-radius: 8px;
  background: var(--kb-surface);
}
.kb-status-grid span { color: var(--kb-muted); font-size: 11px; }
.kb-status-grid strong { font-size: 12.5px; word-break: break-all; }
.kb-pre {
  margin: 10px 0 0;
  padding: 10px;
  border-radius: 8px;
  background: var(--kb-surface);
  border: 1px solid var(--kb-border-soft);
  overflow-x: auto;
  font-size: 11.5px;
}

.kb-form-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
  gap: 10px;
}
.kb-span-2 { grid-column: 1 / -1; }

.kb-compare-pickers {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(260px, 1fr));
  gap: 12px;
  margin-bottom: 8px;
}
.kb-doc-picks {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
  margin-bottom: 12px;
}
.kb-pick {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  padding: 2px 5px;
  border: 1px solid var(--kb-border);
  border-radius: 8px;
  background: var(--kb-surface-muted);
}
.kb-check {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 12.5px;
}

.kb-summary-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(110px, 1fr));
  gap: 8px;
  margin-top: 12px;
}
.kb-summary-item {
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 8px 10px;
  border: 1px solid var(--kb-border-soft);
  border-radius: 8px;
  background: var(--kb-surface-muted);
}
.kb-summary-item span { color: var(--kb-muted); font-size: 11px; }
.kb-summary-item strong { font-size: 15px; font-variant-numeric: tabular-nums; }

.kb-elapsed { color: var(--kb-muted); font-size: 12px; }

@media (max-width: 720px) {
  .kb-page { padding: 16px 12px 32px; }
  .kb-hero { flex-direction: column; }
  .kb-hero-actions { padding-top: 0; }
}
</style>
