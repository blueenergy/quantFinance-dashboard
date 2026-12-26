<template>
  <div
    v-if="open"
    class="stock-action-wrap"
    role="dialog"
    aria-modal="true"
    aria-label="选择买卖方向"
    data-test="stock-action-sheet"
    @click.self="close"
  >
    <div class="stock-action-sheet">
      <div class="stock-action-head">
        <div>
          <h2>{{ displayTitle }}</h2>
          <p class="page-sub">{{ symbol }}</p>
        </div>
        <button type="button" class="btn stock-action-close" @click="close">关闭</button>
      </div>
      <p class="stock-action-hint">选择买入或卖出，进入委托确认流程。</p>
      <div class="stock-action-options">
        <button
          v-for="option in STOCK_SIDE_OPTIONS"
          :key="option.value"
          type="button"
          class="btn stock-action-option"
          :class="option.buttonClass"
          :data-test="`stock-action-${option.value}`"
          @click="$emit('select', option.value)"
        >
          <strong>{{ option.label }}</strong>
          <span>{{ option.hint }}</span>
        </button>
      </div>
    </div>
  </div>
</template>

<script>
import { computed } from 'vue'
import { STOCK_SIDE_OPTIONS } from './stockActions.js'

export default {
  props: {
    open: { type: Boolean, default: false },
    symbol: { type: String, default: '' },
    name: { type: String, default: '' },
  },
  emits: ['close', 'select'],
  setup(props, { emit }) {
    const displayTitle = computed(() => props.name || props.symbol || '交易')
    function close() {
      emit('close')
    }
    return {
      STOCK_SIDE_OPTIONS,
      displayTitle,
      close,
    }
  },
}
</script>

<style scoped>
.stock-action-wrap {
  position: fixed;
  inset: 0;
  z-index: 90;
  display: flex;
  align-items: flex-end;
  justify-content: center;
  padding-top: 40px;
  background: rgba(15, 23, 42, 0.42);
}

.stock-action-sheet {
  width: min(640px, 100%);
  background: var(--bg);
  border-radius: 18px 18px 0 0;
  padding: 16px 16px calc(22px + env(safe-area-inset-bottom, 0px));
  box-sizing: border-box;
}

.stock-action-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 10px;
}

.stock-action-head h2 {
  margin: 0;
  font-size: 20px;
}

.stock-action-close {
  padding: 6px 10px;
  font-size: 13px;
}

.stock-action-hint {
  margin: 10px 0 14px;
  color: var(--muted);
  font-size: 13px;
}

.stock-action-options {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 10px;
}

.stock-action-option {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 4px;
  padding: 16px 14px;
  color: #fff;
}

.stock-action-option strong {
  font-size: 18px;
}

.stock-action-option span {
  font-size: 12px;
  opacity: 0.85;
}

.btn-danger {
  background: var(--danger);
  border-color: var(--danger);
  color: #fff;
}
</style>
