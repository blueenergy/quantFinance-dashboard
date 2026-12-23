<template>
  <div class="hot-topic-tree">
    <!-- 工具条 -->
    <div class="tree-toolbar">
      <v-chip-group v-model="mode" mandatory density="compact" selected-class="text-primary">
        <v-chip size="small" variant="outlined" value="auto">自动</v-chip>
        <v-chip size="small" variant="outlined" value="eod">收盘定稿</v-chip>
        <v-chip size="small" variant="outlined" value="intraday">盘中</v-chip>
      </v-chip-group>

      <label class="tree-date">
        <span class="tree-date-label">交易日</span>
        <input
          type="date"
          class="tree-date-input"
          :value="date"
          aria-label="交易日"
          @change="onDateChange"
        />
      </label>

      <div class="tree-stats">
        <v-chip v-if="stats.total_limit_up" size="x-small" variant="tonal" color="primary">
          涨停 {{ stats.total_limit_up }}
        </v-chip>
        <v-chip v-if="stats.max_streak" size="x-small" variant="tonal" color="secondary">
          最高 {{ stats.max_streak }} 板
        </v-chip>
        <v-chip v-if="stats.sentiment_score" size="x-small" variant="tonal" color="warning">
          情绪分 {{ stats.sentiment_score }}
        </v-chip>
        <v-chip v-if="stats.promotion_rate_1to2 != null" size="x-small" variant="tonal">
          首板晋级 {{ (stats.promotion_rate_1to2 * 100).toFixed(1) }}%
        </v-chip>
      </div>

      <v-spacer />

      <span class="tree-meta">
        <template v-if="isShenwan">申万行业口径</template>
        <template v-else>东方财富概念口径</template>
        · {{ isEod ? '收盘定稿' : '盘中快照' }}
        <template v-if="tradeDate"> · {{ formatDate(tradeDate) }}</template>
        <template v-if="asOfText"> · 数据截至 {{ asOfText }}</template>
        <template v-if="computedText && computedText !== asOfText"> · 响应 {{ computedText }}</template>
        <template v-if="analysisText"> · 归因 {{ analysisText }}</template>
        <template v-if="pendingCount"> · 待归因 {{ pendingCount }} 只</template>
      </span>
      <v-btn size="x-small" variant="text" :loading="loading" @click="load">刷新</v-btn>
    </div>

    <div class="tree-hint">
      <template v-if="isShenwan">
        申万行业口径：父层=申万一级行业，叶子=申万二级行业（按个股真实申万成分归属）；与东财概念树分开统计，不混用。旧盘中行业快照也在此图历史中查询。
      </template>
      <template v-else>
        东财概念口径：父层=东财行业，叶子=东财概念。盘中命中严格按个股涨停归因校验（无归因或归因不匹配时不展示）；收盘定稿在归因缺失/失败时按旧口径兜底。概念成分可重叠/滞后，「概念内涨停领涨」仅表示该股涨停原因与概念相关。
      </template>
    </div>

    <v-alert v-if="fallbackReason" type="info" variant="tonal" density="compact" class="mb-2">
      {{ fallbackReason }}
    </v-alert>

    <!-- 加载 / 错误 / 空 -->
    <div v-if="loading" class="tree-state">
      <v-progress-circular indeterminate color="primary" size="40" />
      <span class="text-caption mt-2">加载题材树…</span>
    </div>
    <v-alert v-else-if="error" type="error" variant="tonal" density="compact">{{ error }}</v-alert>
    <div v-else-if="!branches.length" class="tree-state">
      <v-icon icon="mdi-tree-outline" size="34" color="grey" />
      <span class="text-caption mt-2">当日暂无题材树数据</span>
    </div>

    <!-- 树 -->
    <div v-else class="tree-scroll">
      <div class="tree-canvas" :style="{ height: layout.height + 'px', width: layout.width + 'px' }">
        <svg class="tree-links" :width="layout.width" :height="layout.height">
          <path
            v-for="(link, i) in layout.links"
            :key="i"
            :d="link.d"
            :stroke="link.color"
            :stroke-width="link.width || 2"
            fill="none"
          />
        </svg>

        <!-- 根 -->
        <div class="tree-node tree-root" :style="{ left: '0px', top: layout.rootY + 'px' }">
          热点题材
        </div>

        <!-- 分支 -->
        <div
          v-for="(br, i) in layout.branches"
          :key="`br-${i}`"
          class="tree-node tree-branch"
          :style="{ left: COL.br + 'px', top: br.y + 'px', background: br.color }"
        >
          {{ br.name }}
        </div>

        <!-- 叶子 + 事件 -->
        <template v-for="(row, i) in layout.rows" :key="`row-${i}`">
          <div
            :class="[
              'tree-node',
              'tree-leaf',
              { 'tree-leaf-clickable': !isShenwan, 'tree-leaf-weak': isWeakSample(row.limit_up_count) },
            ]"
            :style="{
              left: COL.leaf + 'px',
              top: row.nodeY + 'px',
              width: COL.leafW + 'px',
              background: row.tintBg,
              borderColor: row.tintBorder,
            }"
            :role="isShenwan ? undefined : 'button'"
            :tabindex="isShenwan ? undefined : 0"
            @click="openThemeTimeline(row)"
            @keydown.enter="openThemeTimeline(row)"
          >
            <span class="leaf-name">
              {{ row.name }}
              <span
                v-if="row.stage_label"
                class="leaf-stage"
                :style="{
                  color: stageStyle(row.stage_label).color,
                  background: stageStyle(row.stage_label).bg,
                }"
              >{{ row.stage_label }}</span>
            </span>
            <span class="leaf-meta">
              <span
                v-if="isWeakSample(row.limit_up_count)"
                class="leaf-weak"
                title="当日归因校验后仅 1–2 家涨停，样本不足，仅供参考"
              >样本不足</span>
              {{ row.meta }}
            </span>
          </div>

          <div
            v-for="(ev, j) in row.events"
            :key="`ev-${i}-${j}`"
            class="tree-node tree-event"
            :style="{ left: COL.ev + 'px', top: (row.evY + j * EV_STEP) + 'px', background: row.color }"
          >
            <b>{{ ev.date }}</b> {{ ev.title }}
          </div>

          <div
            v-if="row.events.length"
            class="tree-fact"
            :style="{ left: COL.ev + 'px', top: (row.evY + row.events.length * EV_STEP + 4) + 'px' }"
          >
            {{ row.factsText }}
          </div>
          <div
            v-else
            class="tree-node tree-event tree-fact-ghost"
            :style="{ left: COL.ev + 'px', top: row.evY + 'px' }"
          >
            {{ row.factsText }}
          </div>
        </template>
      </div>
    </div>

    <!-- 题材时间线弹窗 -->
    <v-dialog v-model="timelineOpen" max-width="760">
      <v-card>
        <v-card-title class="d-flex align-center ga-2 tl-title">
          <span>{{ timelineName }}</span>
          <v-chip
            v-if="timeline?.stage?.label"
            size="x-small"
            variant="flat"
            :style="{
              color: stageStyle(timeline.stage.label).color,
              background: stageStyle(timeline.stage.label).bg,
            }"
          >{{ timeline.stage.label }}</v-chip>
          <v-spacer />
          <v-btn icon="mdi-close" size="small" variant="text" @click="timelineOpen = false" />
        </v-card-title>
        <v-card-text>
          <div v-if="timelineLoading" class="tree-state">
            <v-progress-circular indeterminate color="primary" size="30" />
            <span class="text-caption mt-2">加载题材时间线…</span>
          </div>
          <v-alert v-else-if="timelineError" type="error" variant="tonal" density="compact">
            {{ timelineError }}
          </v-alert>
          <template v-else-if="timeline">
            <div class="tl-reason">{{ timeline.stage?.reason || '最近一份快照未上榜' }}</div>
            <div class="tl-meta">
              <v-chip size="x-small" variant="tonal">
                首次上榜 {{ formatTradeDate(timeline.first_seen) || '—' }}
              </v-chip>
              <v-chip size="x-small" variant="tonal">窗口内上榜 {{ timeline.days_seen }} 天</v-chip>
              <v-chip size="x-small" variant="tonal">
                数据起点 {{ formatTradeDate(timeline.observation_start) }}
              </v-chip>
              <v-chip size="x-small" variant="tonal">
                {{ timeline.mode === 'eod' || timeline.mode === 'concept_intraday' ? '东财概念口径' : '申万行业口径' }}
              </v-chip>
              <v-chip
                v-if="timeline.current && isWeakSample(timeline.current.limit_up_count)"
                size="x-small"
                color="warning"
                variant="tonal"
              >
                样本不足（最近上榜仅 {{ timeline.current.limit_up_count }} 家涨停）
              </v-chip>
            </div>

            <div v-if="tlStageSeq.length" class="tl-stage-track">
              <span class="tl-section-label">阶段轨迹（描述性规则）</span>
              <div class="tl-stage-scroll">
                <template v-for="(item, i) in tlStageSeq" :key="`stage-${item.index}`">
                  <span v-if="i" class="tl-stage-arrow">→</span>
                  <span
                    class="tl-stage-chip"
                    :title="item.reason || item.label"
                    :style="{
                      color: stageStyle(item.label).color,
                      background: stageStyle(item.label).bg,
                    }"
                  >
                    {{ item.label }}<span class="tl-stage-date">({{ shortTradeDate(item.trade_date) }})</span>
                  </span>
                </template>
              </div>
            </div>

            <div class="tl-chart-wrap">
              <svg class="tl-chart" :viewBox="`0 0 ${TL_W} ${TL_H}`" preserveAspectRatio="none">
                <rect
                  v-for="(b, i) in tlBars"
                  :key="`bar-${i}`"
                  :x="b.x"
                  :y="b.y"
                  :width="b.w"
                  :height="b.h"
                  rx="1"
                  fill="rgba(120,144,156,0.35)"
                />
                <polyline
                  v-for="(seg, i) in tlHeatSegments"
                  :key="`seg-${i}`"
                  :points="seg"
                  fill="none"
                  stroke="#e53935"
                  stroke-width="2"
                />
                <template v-for="(dot, i) in tlDots" :key="`dot-${i}`">
                  <circle
                    v-if="dot.stage"
                    :cx="dot.x"
                    :cy="dot.y"
                    r="4"
                    :fill="stageStyle(dot.stage).color"
                    stroke="#fff"
                    stroke-width="1.2"
                  />
                  <circle v-else :cx="dot.x" :cy="dot.y" r="2.4" fill="#e53935" />
                </template>
                <g class="tl-hits">
                  <rect
                    v-for="band in tlHoverBands"
                    :key="`hit-${band.index}`"
                    :x="band.x"
                    :y="0"
                    :width="band.w"
                    :height="TL_H"
                    fill="transparent"
                    class="tl-hit"
                    @mouseenter="hoverIndex = band.index"
                    @mouseleave="clearHover(band.index)"
                  />
                </g>
              </svg>
              <div v-if="hoverPoint" class="tl-tooltip" :style="hoverStyle">
                <div class="tl-tooltip-head">
                  <b>{{ formatTradeDate(hoverPoint.trade_date) }}</b>
                  <span
                    v-if="hoverPoint.stage_label"
                    class="tl-tooltip-stage"
                    :style="{ background: stageStyle(hoverPoint.stage_label).color }"
                  >{{ hoverPoint.stage_label }}</span>
                </div>
                <div class="tl-tooltip-values">
                  热度 {{ formatHeat(hoverPoint.heat) }}
                  <span> · 涨停 {{ hoverPoint.limit_up_count ?? 0 }} 家</span>
                  <span> · 最高 {{ hoverPoint.max_streak ?? 1 }} 板</span>
                  <span v-if="isWeakSample(hoverPoint.limit_up_count)" class="tl-tooltip-weak">
                    · 样本不足
                  </span>
                </div>
                <div v-if="hoverPoint.rank" class="tl-tooltip-values">
                  热度排名 {{ hoverPoint.rank }}/{{ hoverPoint.total }}
                  <span v-if="hoverPoint.leader?.name">
                    · 概念内涨停领涨 {{ hoverPoint.leader.name }}（{{ hoverPoint.leader.streak || 1 }}板）
                  </span>
                </div>
                <div v-if="hoverPoint.stage_reason" class="tl-tooltip-reason">
                  {{ hoverPoint.stage_reason }}
                </div>
              </div>
            </div>
            <div class="tl-axis">
              <span>{{ formatTradeDate(tlSeries[0]?.trade_date) }}</span>
              <span class="tl-legend">柱=涨停家数 · 线=热度 · 圆点=阶段（悬停看数值）</span>
              <span>{{ formatTradeDate(tlSeries[tlSeries.length - 1]?.trade_date) }}</span>
            </div>

            <v-alert type="info" variant="tonal" density="compact" class="mt-3">
              <div class="text-caption">
                概念成分来自东方财富，可重叠/滞后；盘中命中严格按当日个股涨停归因校验（无归因/不匹配不展示），收盘定稿在归因缺失或分析失败时退回东财成分口径。
              </div>
              <div v-for="(c, i) in timeline.caveats || []" :key="i" class="text-caption">
                {{ c }}
              </div>
            </v-alert>
          </template>
        </v-card-text>
      </v-card>
    </v-dialog>
  </div>
</template>

<script setup>
import { computed, onMounted, ref, watch } from 'vue'
import { getHotTopicTree, getSwHotTopicTree, getThemeTimeline } from '../api/sectorConcept'
import {
  barRects,
  formatClock,
  formatTradeDate,
  isWeakSample,
  renameLeaderFacts,
  seriesBands,
  seriesGeometry,
  shortTradeDate,
  stageSequence,
  stageStyle,
} from '../utils/themeTimeline'

const props = defineProps({
  date: { type: String, default: '' },
  taxonomy: { type: String, default: 'em' }, // 'em' 东财概念 | 'shenwan' 申万行业
})
const emit = defineEmits(['update:date'])

function onDateChange(event) {
  emit('update:date', event.target.value || '')
}

const mode = ref('auto')
const loading = ref(false)
const error = ref('')
const branches = ref([])
const stats = ref({})
const meta = ref({})
const tradeDate = ref('')
const asOf = ref('')
const computedAt = ref('')
const dataUpdatedAt = ref('')
const snapshotMinute = ref('')
const fallbackReason = ref('')
const analysisUpdatedAt = ref('')
const pendingSymbols = ref([])
const initialized = ref(false)

const COL = { br: 210, brW: 104, leaf: 388, leafW: 178, ev: 620 }
const TL_W = 680
const TL_H = 190
const TL_PAD = 14

// 题材时间线弹窗
const timelineOpen = ref(false)
const timelineLoading = ref(false)
const timelineError = ref('')
const timelineName = ref('')
const timeline = ref(null)

const tlSeries = computed(() => timeline.value?.series || [])
const tlGeometry = computed(() => seriesGeometry(tlSeries.value, 'heat', TL_W, TL_H, TL_PAD))
const tlHeatSegments = computed(() => tlGeometry.value.segments)
const tlDots = computed(() => tlGeometry.value.dots)
const tlBars = computed(
  () => barRects(tlSeries.value, 'limit_up_count', TL_W, TL_H, TL_PAD),
)
const tlStageSeq = computed(() => stageSequence(tlSeries.value))
const tlHoverBands = computed(
  () => seriesBands(tlSeries.value, TL_W, TL_PAD).filter((b) => b.in_tree),
)

const hoverIndex = ref(null)
const hoverPoint = computed(() => {
  if (hoverIndex.value == null) return null
  return tlSeries.value[hoverIndex.value] || null
})
const hoverDot = computed(() => {
  if (hoverIndex.value == null) return null
  return tlDots.value.find((d) => d.index === hoverIndex.value) || null
})
const hoverBand = computed(() => {
  if (hoverIndex.value == null) return null
  return tlHoverBands.value.find((b) => b.index === hoverIndex.value) || null
})
const hoverStyle = computed(() => {
  const band = hoverBand.value
  if (!band) return {}
  const leftPct = Math.min(82, Math.max(18, (band.center / TL_W) * 100))
  const yPct = hoverDot.value ? (hoverDot.value.y / TL_H) * 100 : 50
  const below = yPct < 42
  return {
    left: `${leftPct}%`,
    top: `${Math.min(90, Math.max(10, yPct))}%`,
    transform: below ? 'translate(-50%, 12px)' : 'translate(-50%, calc(-100% - 12px))',
  }
})

function clearHover(index) {
  if (hoverIndex.value === index) hoverIndex.value = null
}

function formatHeat(value) {
  if (value == null || !Number.isFinite(Number(value))) return '—'
  return Number(value).toFixed(1)
}

async function openThemeTimeline(row) {
  if (isShenwan.value) return
  hoverIndex.value = null
  timelineName.value = row?.name || ''
  timelineOpen.value = true
  timelineLoading.value = true
  timelineError.value = ''
  timeline.value = null
  try {
    const res = await getThemeTimeline(timelineName.value, {
      mode: resolvedMode.value,
      days: 60,
      date: tradeDate.value || null,
    })
    if (!res?.success) {
      timelineError.value = res?.error || '加载题材时间线失败'
      return
    }
    timeline.value = res
  } catch (e) {
    timelineError.value = `加载题材时间线失败: ${e.message}`
  } finally {
    timelineLoading.value = false
  }
}
watch(timelineOpen, (open) => {
  if (!open) hoverIndex.value = null
})

const EV_H = 24
const EV_STEP = 28
const NODE_H = 46
const ROOT_W = 120

const PALETTE = {
  电子: '#e53935', 计算机: '#fb8c00', 国防军工: '#2e9e4f', 机械设备: '#1e88e5',
  基础化工: '#8e24aa', 有色金属: '#d81b60', 电力设备: '#00acc1', 农林牧渔: '#8d6e63',
  环保: '#7cb342', 汽车: '#5e35b1', 通信: '#00897b', 石油石化: '#5d4037',
  非银金融: '#c0ca33', 建筑装饰: '#78909c', 传媒: '#ec407a', 家用电器: '#42a5f5',
  轻工制造: '#8d6e63', 医药生物: '#26a69a', 食品饮料: '#ab47bc', 银行: '#7e57c2',
  煤炭: '#546e7a', 商贸零售: '#ffa726', 公用事业: '#0097a7', 交通运输: '#66bb6a',
  钢铁: '#78909c', 房地产: '#bdbdbd', 建筑材料: '#a1887f', 社会服务: '#d81b60',
  纺织服饰: '#e57373', 美容护理: '#f06292', 综合: '#90a4ae', 未分类: '#78909c',
}

const resolvedMode = computed(
  () => meta.value?.mode || (props.taxonomy === 'shenwan' ? 'intraday' : 'concept_intraday'),
)
const isShenwan = computed(() => props.taxonomy === 'shenwan')
const isEod = computed(() => ['eod', 'sw_eod'].includes(resolvedMode.value))

function tint(hex, alpha) {
  const r = parseInt(hex.slice(1, 3), 16)
  const g = parseInt(hex.slice(3, 5), 16)
  const b = parseInt(hex.slice(5, 7), 16)
  return `rgba(${r},${g},${b},${alpha})`
}

function formatDate(v) {
  const s = String(v || '')
  if (s.length === 8) return `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}`
  return s
}

const asOfText = computed(
  () => formatClock(asOf.value) || formatClock(dataUpdatedAt.value) || formatClock(snapshotMinute.value),
)
const computedText = computed(
  () => formatClock(computedAt.value) || formatClock(snapshotMinute.value),
)
const analysisText = computed(() => formatClock(analysisUpdatedAt.value))
const pendingCount = computed(() => pendingSymbols.value.length)

const layout = computed(() => {
  const list = branches.value || []
  const rows = []
  const branchBlocks = []
  const links = []
  let y = 12

  list.forEach((br, bi) => {
    const color = PALETTE[br.name] || '#546e7a'
    const blockY = y
    const kids = br.children || []
    kids.forEach((k) => {
      const events = k.events || []
      const nEvents = Math.max(events.length, 1)
      const contentH = 4 + nEvents * EV_STEP + (events.length ? EV_H + 6 : 0)
      const facts = renameLeaderFacts(k.facts)
      rows.push({
        ...k,
        color,
        tintBg: tint(color, 0.16),
        tintBorder: tint(color, 0.5),
        evY: y,
        contentH,
        nodeY: y + contentH / 2 - NODE_H / 2,
        meta: `${k.limit_up_count ?? 0}涨停 · 最高${k.max_streak || 1}板${
          k.broken_count ? ` · 炸${k.broken_count}` : ''
        }${k.pct_change != null ? ` · ${k.pct_change > 0 ? '+' : ''}${k.pct_change.toFixed(1)}%` : ''}`,
        factsText: facts.join(' ｜ '),
      })
      y += contentH + 10
    })
    const blockH = y - blockY
    branchBlocks.push({ name: br.name, color, y: blockY + blockH / 2 - 20, h: blockH })
    y += 28
  })

  const height = y + 20
  const rootY = height / 2 - 24
  const trunkX = ROOT_W + 26

  // 根 -> 主干
  links.push({
    d: `M ${ROOT_W} ${rootY + 24} L ${trunkX} ${rootY + 24}`,
    color: '#37474f',
    width: 2.5,
  })
  if (branchBlocks.length) {
    links.push({
      d: `M ${trunkX} ${branchBlocks[0].y + 20} L ${trunkX} ${branchBlocks[branchBlocks.length - 1].y + 20}`,
      color: '#37474f',
      width: 2.5,
    })
  }
  // 主干 -> 分支
  branchBlocks.forEach((br) => {
    links.push({
      d: `M ${trunkX} ${br.y + 20} C ${trunkX + 34} ${br.y + 20}, ${COL.br - 34} ${br.y + 20}, ${COL.br} ${br.y + 20}`,
      color: br.color,
      width: 2.5,
    })
  })
  // 叶子 -> 事件
  rows.forEach((row) => {
    const ny = row.nodeY + NODE_H / 2
    links.push({
      d: `M ${COL.leaf + COL.leafW} ${ny} C ${COL.leaf + COL.leafW + 30} ${ny}, ${COL.ev - 30} ${row.evY + EV_H / 2}, ${COL.ev} ${row.evY + EV_H / 2}`,
      color: row.color,
      width: 2,
    })
    for (let j = 1; j < row.events.length; j++) {
      const ey = row.evY + j * EV_STEP
      links.push({
        d: `M ${COL.ev + 10} ${ey - 3} L ${COL.ev + 10} ${ey + EV_H}`,
        color: row.color,
        width: 1.5,
      })
    }
  })

  return {
    rows,
    branches: branchBlocks,
    links,
    height,
    rootY,
    width: 1220,
  }
})

async function load() {
  loading.value = true
  error.value = ''
  fallbackReason.value = ''
  try {
    const fetchTree = isShenwan.value ? getSwHotTopicTree : getHotTopicTree
    const res = await fetchTree(mode.value, props.date || null)
    if (!res?.success) {
      branches.value = []
      stats.value = {}
      error.value = res?.error || '加载失败'
      return
    }
    branches.value = res.branches || []
    stats.value = res.stats || {}
    meta.value = res.meta || {}
    tradeDate.value = res.trade_date || ''
    asOf.value = res.as_of || ''
    computedAt.value = res.computed_at || ''
    dataUpdatedAt.value = res.data_updated_at || ''
    snapshotMinute.value = res.snapshot_minute || ''
    fallbackReason.value = res.fallback_reason || ''
    analysisUpdatedAt.value = res.analysis_updated_at || ''
    pendingSymbols.value = res.pending_symbols || []
  } catch (e) {
    error.value = `加载题材树失败: ${e.message}`
  } finally {
    loading.value = false
  }
}

watch(mode, () => {
  if (initialized.value) load()
})

watch(() => props.date, () => {
  if (initialized.value) load()
})

watch(() => props.taxonomy, () => {
  if (initialized.value) load()
})

onMounted(async () => {
  initialized.value = true
  await load()
})
</script>

<style scoped>
.hot-topic-tree {
  width: 100%;
}

.tree-toolbar {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
  margin-bottom: 10px;
}

.tree-stats {
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
}

.tree-meta {
  font-size: 12px;
  color: var(--text-muted, #78909c);
}

.tree-hint {
  font-size: 11px;
  line-height: 1.4;
  color: var(--text-muted, #78909c);
  margin-bottom: 8px;
}

.tree-date {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.tree-date-label {
  font-size: 12px;
  color: var(--text-muted, #78909c);
}

.tree-date-input {
  background: var(--field-bg);
  border: 1px solid var(--field-border);
  border-radius: 4px;
  padding: 3px 7px;
  font-size: 12px;
  color: var(--field-fg);
  outline: none;
}

.tree-date-input:focus {
  border-color: var(--color-primary);
}

.tree-state {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 34px 0;
}

.tree-scroll {
  overflow-x: auto;
  overflow-y: hidden;
}

.tree-canvas {
  position: relative;
  min-width: 1220px;
}

.tree-links {
  position: absolute;
  left: 0;
  top: 0;
  pointer-events: none;
}

.tree-node {
  position: absolute;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 8px;
  font-weight: 700;
}

.tree-root {
  left: 0;
  width: 120px;
  height: 48px;
  background: #1b1b3d;
  color: #fff;
  font-size: 17px;
  letter-spacing: 1px;
  box-shadow: 0 3px 10px rgba(0, 0, 0, 0.25);
}

.tree-branch {
  width: 104px;
  height: 40px;
  color: #fff;
  font-size: 16px;
  box-shadow: 0 2px 6px rgba(0, 0, 0, 0.14);
}

.tree-leaf {
  height: 46px;
  flex-direction: column;
  color: #263238;
  font-size: 14px;
  line-height: 1.2;
  border: 1.5px solid transparent;
}

.leaf-name {
  font-weight: 700;
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.leaf-stage {
  display: inline-block;
  padding: 0 4px;
  border-radius: 4px;
  font-size: 9.5px;
  font-weight: 700;
  line-height: 1.5;
  white-space: nowrap;
}

.leaf-weak {
  display: inline-block;
  padding: 0 4px;
  margin-right: 3px;
  border-radius: 3px;
  font-size: 9px;
  font-weight: 700;
  line-height: 1.4;
  color: #b26a00;
  background: rgba(255, 152, 0, 0.16);
  white-space: nowrap;
}

.tree-leaf-weak {
  opacity: 0.72;
  border-style: dashed;
}

.tree-leaf-weak:hover {
  opacity: 1;
}

.tree-leaf-clickable {
  cursor: pointer;
  transition: filter 0.15s ease, box-shadow 0.15s ease;
}

.tree-leaf-clickable:hover,
.tree-leaf-clickable:focus-visible {
  filter: brightness(0.97);
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.16);
  outline: none;
}

.tl-title {
  font-size: 16px;
  font-weight: 700;
}

.tl-reason {
  font-size: 13px;
  color: #37474f;
  margin-bottom: 8px;
}

.tl-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-bottom: 12px;
}

.tl-stage-track {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 10px;
}

.tl-section-label {
  font-size: 11px;
  color: #78909c;
  white-space: nowrap;
}

.tl-stage-scroll {
  display: flex;
  align-items: center;
  gap: 6px;
  overflow-x: auto;
  padding-bottom: 2px;
  min-width: 0;
}

.tl-stage-chip {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  padding: 2px 6px;
  border-radius: 4px;
  font-size: 11px;
  font-weight: 700;
  white-space: nowrap;
  cursor: default;
}

.tl-stage-date {
  font-weight: 500;
  opacity: 0.8;
}

.tl-stage-arrow {
  color: #90a4ae;
  font-size: 11px;
  flex: none;
}

.tl-chart-wrap {
  position: relative;
}

.tl-chart {
  display: block;
  width: 100%;
  height: 190px;
  background: rgba(120, 144, 156, 0.08);
  border-radius: 6px;
}

.tl-hit {
  cursor: crosshair;
}

.tl-tooltip {
  position: absolute;
  z-index: 4;
  width: 240px;
  padding: 7px 9px;
  border-radius: 6px;
  background: rgba(38, 50, 56, 0.94);
  color: #fff;
  font-size: 11px;
  line-height: 1.45;
  box-shadow: 0 4px 14px rgba(0, 0, 0, 0.25);
  pointer-events: none;
  white-space: normal;
}

.tl-tooltip-head {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  margin-bottom: 2px;
}

.tl-tooltip-stage {
  padding: 0 5px;
  border-radius: 4px;
  color: #fff;
  font-size: 10px;
  font-weight: 700;
  line-height: 1.5;
}

.tl-tooltip-values {
  color: rgba(255, 255, 255, 0.9);
}

.tl-tooltip-weak {
  color: #ffcc80;
  font-weight: 700;
}

.tl-tooltip-reason {
  margin-top: 4px;
  color: rgba(255, 255, 255, 0.7);
  font-size: 10px;
}

.tl-axis {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-top: 4px;
  font-size: 11px;
  color: #78909c;
}

.tl-legend {
  font-size: 11px;
  color: #78909c;
}

.leaf-meta {
  font-size: 10.5px;
  font-weight: 500;
  color: #546e7a;
  margin-top: 2px;
}

.tree-event {
  height: 24px;
  padding: 0 10px;
  border-radius: 5px;
  color: #fff;
  font-size: 12px;
  font-weight: 600;
  white-space: nowrap;
  justify-content: flex-start;
  box-shadow: 0 1px 4px rgba(0, 0, 0, 0.12);
}

.tree-event b {
  font-weight: 800;
  margin-right: 5px;
  opacity: 0.95;
}

.tree-fact-ghost {
  background: #eceff1 !important;
  color: #78909c;
  font-weight: 500;
  font-size: 11px;
  box-shadow: none;
}

.tree-fact {
  position: absolute;
  font-size: 11px;
  color: #78909c;
  white-space: nowrap;
  background: #eceff1;
  border-radius: 5px;
  padding: 3px 8px;
}
</style>
