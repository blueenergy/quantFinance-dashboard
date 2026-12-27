<template>
  <Teleport to="body">
    <div
      v-if="symbol"
      ref="panelRef"
      class="holding-kline-popover"
      :style="panelStyle"
      role="dialog"
      aria-label="持仓 K 线预览"
      @mouseenter="onPopoverEnter"
      @mouseleave="onPopoverLeave"
    >
      <header class="holding-kline-popover__head">
        <span class="holding-kline-popover__title">
          <strong>{{ symbol }}</strong>
          <span v-if="name" class="holding-kline-popover__name">{{ name }}</span>
        </span>
        <div class="holding-kline-popover__tf" role="group" aria-label="K 线周期">
          <button
            v-for="item in tfOptions"
            :key="item.value"
            type="button"
            class="holding-kline-popover__tf-btn"
            :class="{ active: tf === item.value }"
            @click.stop="selectTf(item.value)"
          >{{ item.label }}</button>
        </div>
      </header>
      <div class="holding-kline-popover__chart">
        <StockKLineChart
          v-if="rows.length"
          :records="rows"
          :tf="tf"
          :height="chartHeight"
          tone="on-light"
          :chart-meta="chartMeta"
          @fullscreen-change="onFullscreenChange"
        />
        <p v-else-if="loading" class="holding-kline-popover__state">正在加载 K 线…</p>
        <p v-else-if="error" class="holding-kline-popover__state holding-kline-popover__state--error">{{ error }}</p>
        <p v-else class="holding-kline-popover__state">暂无 K 线数据</p>
      </div>
      <footer class="holding-kline-popover__foot">
        悬停代码列查看，移出关闭
      </footer>
    </div>
  </Teleport>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import StockKLineChart from '../StockKLineChart.vue'
import { HOLDING_KLINE_TF_OPTIONS } from '../../composables/useHoldingKline'

const props = defineProps({
  symbol: { type: String, default: '' },
  name: { type: String, default: '' },
  tf: { type: String, default: '1d' },
  rows: { type: Array, default: () => [] },
  loading: { type: Boolean, default: false },
  error: { type: String, default: '' },
  anchorRect: { type: Object, default: null },
})

const emit = defineEmits(['close', 'set-tf', 'hover-enter', 'hover-leave', 'fullscreen-change'])

const tfOptions = HOLDING_KLINE_TF_OPTIONS
const chartHeight = 260
const panelWidth = 420
const viewportMargin = 12

const panelRef = ref(null)
const isFullscreen = ref(false)

const chartMeta = computed(() => ({
  // Small hover preview: skip decision-line G/S markers, they crowd the
  // candles at 260px height. MA lines are enough to read the trend.
  // Fullscreen has room for them, so restore G/S there.
  showDecisionGs: isFullscreen.value,
  showMa: true,
}))

function onFullscreenChange(value) {
  isFullscreen.value = Boolean(value)
  emit('fullscreen-change', isFullscreen.value)
}

const panelStyle = computed(() => {
  const anchor = props.anchorRect
  if (!anchor || typeof window === 'undefined') return {}
  const width = Math.min(panelWidth, window.innerWidth - viewportMargin * 2)
  const estimatedHeight = chartHeight + 84
  // Sit just right of the code cell, leaving a small gap so the cell stays
  // visible. Leaving the cell the pointer crosses that gap straight onto the
  // panel; if there is no room on the right, open on the left instead.
  const gap = 6
  let left = anchor.right + gap
  if (left + width > window.innerWidth - viewportMargin) {
    left = anchor.left - gap - width
  }
  if (left < viewportMargin) {
    left = viewportMargin
  }
  let top = anchor.top
  if (top + estimatedHeight > window.innerHeight - viewportMargin) {
    top = window.innerHeight - viewportMargin - estimatedHeight
  }
  if (top < viewportMargin) {
    top = viewportMargin
  }
  return {
    top: `${top}px`,
    left: `${left}px`,
    width: `${width}px`,
  }
})

function selectTf(nextTf) {
  emit('set-tf', nextTf)
}

function onPopoverEnter() {
  emit('hover-enter')
}

function onPopoverLeave(event) {
  // The panel sits flush on the code cell; if the pointer slipped off the
  // left edge back onto the code cell, keep the preview alive.
  if (isInsideAnchor(event)) return
  emit('hover-leave')
}

function isInsideAnchor(event) {
  const anchor = props.anchorRect
  if (!anchor) return false
  const x = event.clientX
  const y = event.clientY
  return x >= anchor.left && x <= anchor.right && y >= anchor.top && y <= anchor.bottom
}

function onKeydown(event) {
  if (event.key === 'Escape') {
    emit('close')
  }
}

onMounted(() => {
  window.addEventListener('keydown', onKeydown)
})

onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKeydown)
})
</script>

<style scoped>
.holding-kline-popover {
  background: #fff;
  border: 1px solid #cbd5e1;
  border-radius: 10px;
  box-shadow: 0 12px 32px rgba(15, 23, 42, 0.18);
  display: flex;
  flex-direction: column;
  font-family: inherit;
  padding: 8px 10px 6px;
  position: fixed;
  z-index: 2800;
}

.holding-kline-popover__head {
  align-items: center;
  display: flex;
  gap: 8px;
  justify-content: space-between;
  margin-bottom: 4px;
}

.holding-kline-popover__title {
  align-items: baseline;
  color: #111827;
  display: inline-flex;
  font-size: 14px;
  gap: 6px;
  min-width: 0;
}

.holding-kline-popover__name {
  color: #475569;
  font-size: 12px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.holding-kline-popover__tf {
  background: #f1f5f9;
  border-radius: 6px;
  display: inline-flex;
  flex-shrink: 0;
  padding: 2px;
}

.holding-kline-popover__tf-btn {
  background: transparent;
  border: 0;
  border-radius: 4px;
  color: #475569;
  cursor: pointer;
  font-size: 12px;
  padding: 3px 8px;
}

.holding-kline-popover__tf-btn:hover {
  color: #111827;
}

.holding-kline-popover__tf-btn.active {
  background: #fff;
  box-shadow: 0 1px 2px rgba(15, 23, 42, 0.12);
  color: #111827;
  font-weight: 600;
}

.holding-kline-popover__chart {
  min-height: 120px;
}

.holding-kline-popover__state {
  color: #64748b;
  font-size: 12px;
  margin: 0;
  padding: 40px 0;
  text-align: center;
}

.holding-kline-popover__state--error {
  color: #b91c1c;
}

.holding-kline-popover__foot {
  color: #94a3b8;
  font-size: 11px;
  padding-top: 2px;
  text-align: right;
}
</style>
