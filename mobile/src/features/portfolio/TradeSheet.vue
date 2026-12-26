<template>
  <div v-if="open" class="trade-sheet-wrap" role="dialog" aria-modal="true" :aria-label="sheetTitle" @click.self="close">
    <div class="trade-sheet" data-test="trade-sheet">
      <div class="trade-sheet-head">
        <div>
          <h2>{{ sheetTitle }}</h2>
          <p class="page-sub">{{ accountLabel }}</p>
        </div>
        <button
          type="button"
          class="btn trade-close"
          aria-label="关闭下单面板"
          :disabled="submitting"
          @click="close"
        >
          关闭
        </button>
      </div>

      <div v-if="accountWarning" class="error-box" data-test="trade-account-warning">
        {{ accountWarning }}
      </div>

      <div class="trade-form">
        <div class="trade-toggle" role="group" aria-label="交易方向">
          <button
            type="button"
            class="btn trade-toggle-btn"
            :class="{ 'btn-primary': form.action === 'buy' }"
            data-test="trade-action-buy"
            :disabled="submitting"
            @click="setAction('buy')"
          >
            买入
          </button>
          <button
            type="button"
            class="btn trade-toggle-btn"
            :class="{ 'btn-primary': form.action === 'sell' }"
            data-test="trade-action-sell"
            :disabled="submitting"
            @click="setAction('sell')"
          >
            卖出
          </button>
        </div>

        <div class="field">
          <label for="mobile-trade-symbol">股票代码</label>
          <input
            id="mobile-trade-symbol"
            v-model="form.symbol"
            data-test="trade-symbol"
            type="text"
            inputmode="search"
            autocomplete="off"
            placeholder="600114 / 600114.SH"
            :disabled="submitting"
            :readonly="Boolean(initialSymbol)"
            @input="onSymbolInput"
          />
          <div v-if="symbolSuggestions.length" class="trade-suggestions" data-test="trade-suggestions">
            <button
              v-for="item in symbolSuggestions"
              :key="item.symbol || item.ts_code"
              type="button"
              class="trade-suggestion-row"
              @click="chooseSymbol(item)"
            >
              <span class="list-main">
                <strong>{{ item.name || item.symbol || item.ts_code }}</strong>
                <span class="list-sub">{{ item.symbol || item.ts_code }}</span>
              </span>
              <span class="list-value">选择</span>
            </button>
          </div>
          <p v-if="searching" class="trade-hint">搜索中…</p>
          <p v-else-if="searchError" class="trade-hint trade-hint-error">{{ searchError }}</p>
          <p v-else-if="selectedPosition && form.action !== 'sell'" class="trade-hint">
            持仓 {{ selectedPosition.stock_name || selectedPosition.symbol }} · 可卖
            {{ selectedPosition.available_qty ?? selectedPosition.quantity ?? 0 }} 股
          </p>
        </div>

        <div v-if="form.action === 'sell' && initialSymbol && positions.length && selectedPosition" class="card-alt trade-selected-position" data-test="trade-selected-position">
          <div class="trade-selected-head">
            <span>{{ selectedPosition.stock_name || selectedPosition.symbol }}</span>
            <span class="chip chip-down">持仓</span>
          </div>
          <div class="trade-selected-meta">
            {{ selectedPosition.symbol }} · 可卖 {{ selectedPosition.available_qty ?? selectedPosition.quantity ?? 0 }} 股
          </div>
        </div>

        <div class="field">
          <label for="mobile-trade-size">交易数量（股）</label>
          <input
            id="mobile-trade-size"
            v-model="form.size"
            data-test="trade-size"
            type="number"
            inputmode="numeric"
            min="100"
            step="100"
            :disabled="submitting"
          />
          <p class="trade-hint">
            {{ form.action === 'sell' && sellAvailableQty !== null
              ? `可卖 ${sellAvailableQty} 股`
              : '必须为 100 的整数倍' }}
          </p>
        </div>

        <div class="field">
          <label>委托方式</label>
          <div class="trade-toggle" role="group" aria-label="委托方式">
            <button
              type="button"
              class="btn trade-toggle-btn"
              :class="{ 'btn-primary': form.priceType === 'market' }"
              data-test="trade-price-market"
              :disabled="submitting"
              @click="setPriceType('market')"
            >
              市价
            </button>
            <button
              type="button"
              class="btn trade-toggle-btn"
              :class="{ 'btn-primary': form.priceType === 'limit' }"
              data-test="trade-price-limit"
              :disabled="submitting"
              @click="setPriceType('limit')"
            >
              限价
            </button>
          </div>
        </div>

        <div v-if="form.priceType === 'limit'" class="field">
          <label for="mobile-trade-price">限价（元）</label>
          <input
            id="mobile-trade-price"
            v-model="form.price"
            data-test="trade-price"
            type="number"
            inputmode="decimal"
            min="0.01"
            step="0.01"
            :placeholder="referencePrice ? `参考价 ${referencePrice}` : '请输入限价'"
            :disabled="submitting"
          />
        </div>

        <div class="card-alt trade-estimate">
          <span>预估金额</span>
          <strong>{{ estimatedAmount !== null ? fmtNumber(estimatedAmount, 2) : '-' }}</strong>
        </div>

        <div v-if="validation.message" class="error-box" data-test="trade-validation">
          {{ validation.message }}
        </div>
        <div v-if="error" class="error-box" data-test="trade-error">{{ error }}</div>
        <div v-if="notice" class="notice" data-test="trade-notice">{{ notice }}</div>

        <div class="trade-actions">
          <button type="button" class="btn" :disabled="submitting" @click="close">取消</button>
          <button
            type="button"
            class="btn"
            :class="form.action === 'buy' ? 'btn-primary' : 'btn-danger'"
            data-test="trade-review"
            :disabled="!validation.ok || submitting"
            @click="reviewVisible = true"
          >
            {{ form.action === 'buy' ? '确认买入' : '确认卖出' }}
          </button>
        </div>
      </div>

      <div v-if="reviewVisible" class="trade-confirm" data-test="trade-confirm">
        <h3>确认委托</h3>
        <div class="trade-confirm-row"><span>股票</span><b>{{ normalizedSymbol }}</b></div>
        <div class="trade-confirm-row"><span>方向</span><b>{{ form.action === 'buy' ? '买入' : '卖出' }}</b></div>
        <div class="trade-confirm-row"><span>数量</span><b>{{ Number(form.size) }} 股</b></div>
        <div class="trade-confirm-row">
          <span>委托方式</span>
          <b>{{ form.priceType === 'limit' ? `限价 ¥${fmtNumber(form.price, 2)}` : '市价' }}</b>
        </div>
        <div class="trade-confirm-row">
          <span>预估金额</span>
          <b>{{ estimatedAmount !== null ? fmtNumber(estimatedAmount, 2) : '-' }}</b>
        </div>
        <div class="trade-confirm-row"><span>账户</span><b>{{ accountLabel }}</b></div>
        <div class="trade-confirm-actions">
          <button type="button" class="btn" :disabled="submitting" @click="reviewVisible = false">返回修改</button>
          <button
            type="button"
            class="btn"
            :class="form.action === 'buy' ? 'btn-primary' : 'btn-danger'"
            data-test="trade-submit"
            :disabled="submitting || !validation.ok"
            @click="submit"
          >
            {{ submitting ? '提交中…' : '确认提交' }}
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

<script>
import { computed, reactive, ref, watch } from 'vue'
import { createManualSignal } from '../../api.js'
import { searchStocks } from '../stock/api.js'
import { normalizeSymbol } from '../stock/symbols.js'
import { fmtNumber } from '../../utils/format.js'
import {
  buildTradePayload,
  estimateTradeAmount,
  validateTradeForm,
} from './tradeTicket.js'

export default {
  props: {
    open: { type: Boolean, default: false },
    account: { type: Object, default: null },
    positions: { type: Array, default: () => [] },
    initialSymbol: { type: String, default: '' },
    initialName: { type: String, default: '' },
    initialPrice: { type: Number, default: null },
    initialAction: { type: String, default: 'buy' },
    initialPosition: { type: Object, default: null },
  },
  emits: ['close', 'submitted'],
  setup(props, { emit }) {
    const form = reactive({
      securities_account_id: '',
      symbol: '',
      action: 'buy',
      size: 100,
      priceType: 'market',
      price: '',
    })
    const submitting = ref(false)
    const error = ref('')
    const notice = ref('')
    const reviewVisible = ref(false)
    const symbolQuery = ref('')
    const symbolSuggestions = ref([])
    const searching = ref(false)
    const searchError = ref('')
    let searchTimer = null
    let searchSeq = 0

    const accountId = computed(() => String(props.account?.id || props.account?._id || ''))
    const accountLabel = computed(() => {
      const broker = props.account?.broker || '-'
      const accountIdText = props.account?.account_id || '-'
      return `${broker} / ${accountIdText}${props.account?.live_trading_enabled ? ' / live' : ''}`
    })
    const accountWarning = computed(() => {
      const account = props.account
      if (!account) return '请选择证券账户'
      if (!account.live_trading_enabled) return '未开启实盘交易信号'
      if (account.trading_ready === false) return `账户未就绪：${account.trading_status_reason || '暂时不能下单'}`
      return ''
    })
    const canTrade = computed(() => Boolean(
      props.account && props.account.live_trading_enabled && props.account.trading_ready !== false,
    ))
    const normalizedSymbol = computed(() => normalizeSymbol(form.symbol))
    const selectedPosition = computed(() => props.positions.find(
      (position) => position?.symbol && normalizeSymbol(position.symbol) === normalizedSymbol.value,
    ))
    const sellAvailableQty = computed(() => {
      const position = selectedPosition.value
      if (!position) return null
      const value = position.available_qty ?? position.quantity
      const numeric = Number(value)
      return Number.isFinite(numeric) ? numeric : null
    })
    const referencePrice = computed(() => {
      const position = selectedPosition.value
      const value = position?.current_price ?? props.initialPrice
      return Number.isFinite(Number(value)) && Number(value) > 0 ? Number(value) : null
    })
    const validation = computed(() => validateTradeForm(
      { ...form, securities_account_id: accountId.value, referencePrice: referencePrice.value },
      { canTrade: canTrade.value, availableQty: form.action === 'sell' ? sellAvailableQty.value : null },
    ))
    const estimatedAmount = computed(() => estimateTradeAmount({
      ...form,
      size: Number(form.size),
      price: form.priceType === 'limit' ? form.price : null,
      referencePrice: referencePrice.value,
    }))
    const sheetTitle = computed(() => (form.action === 'sell' ? '卖出' : '买入'))

    function resetForm() {
      form.securities_account_id = accountId.value
      form.action = props.initialAction === 'sell' ? 'sell' : 'buy'
      form.size = 100
      form.priceType = 'market'
      form.price = ''
      form.symbol = normalizeSymbol(props.initialSymbol || '')
      if (form.action === 'sell' && props.initialPosition?.symbol) {
        form.size = Number(props.initialPosition.available_qty ?? props.initialPosition.quantity ?? 0)
      }
      error.value = ''
      notice.value = ''
      reviewVisible.value = false
      searchError.value = ''
      symbolSuggestions.value = []
      symbolQuery.value = ''
      if (props.initialPosition?.symbol) {
        choosePosition(props.initialPosition)
        if (props.initialAction === 'buy') {
          form.action = 'buy'
          form.size = 100
        }
      }
    }

    watch(() => props.open, (visible) => {
      if (visible) resetForm()
    })
    watch(accountId, (id) => {
      if (props.open) form.securities_account_id = id
    })

    function close() {
      if (submitting.value) return
      emit('close')
    }

    function setAction(action) {
      if (submitting.value) return
      form.action = action === 'sell' ? 'sell' : 'buy'
      form.size = form.action === 'sell' ? (sellAvailableQty.value || 0) : 100
      reviewVisible.value = false
    }

    function setPriceType(type) {
      if (submitting.value) return
      form.priceType = type === 'limit' ? 'limit' : 'market'
      if (form.priceType === 'limit' && !form.price && referencePrice.value) {
        form.price = referencePrice.value
      }
      reviewVisible.value = false
    }

    function onSymbolInput() {
      if (searchTimer) clearTimeout(searchTimer)
      searchTimer = null
      const query = String(form.symbol || '').trim()
      if (!query) {
        searchSeq += 1
        symbolSuggestions.value = []
        searchError.value = ''
        searching.value = false
        return
      }
      searchTimer = setTimeout(runSearch, 300)
    }

    async function runSearch() {
      if (searchTimer) clearTimeout(searchTimer)
      searchTimer = null
      const query = String(form.symbol || '').trim()
      if (!query || query.length < 2) {
        symbolSuggestions.value = []
        return
      }
      const seq = ++searchSeq
      searching.value = true
      searchError.value = ''
      try {
        const result = await searchStocks(query)
        if (seq !== searchSeq) return
        symbolSuggestions.value = Array.isArray(result) ? result.slice(0, 5) : []
      } catch (err) {
        if (seq !== searchSeq) return
        symbolSuggestions.value = []
        searchError.value = err?.message || '股票搜索失败'
      } finally {
        if (seq === searchSeq) searching.value = false
      }
    }

    function chooseSymbol(item) {
      form.symbol = normalizeSymbol(item?.symbol || item?.ts_code || item?.value || '')
      symbolSuggestions.value = []
      searchError.value = ''
      reviewVisible.value = false
    }

    function choosePosition(position) {
      if (!position?.symbol) return
      form.symbol = normalizeSymbol(position.symbol)
      form.action = 'sell'
      form.size = Number(position.available_qty ?? position.quantity ?? 0)
      if (!form.price && position.current_price) form.price = Number(position.current_price)
      symbolSuggestions.value = []
      reviewVisible.value = false
    }

    async function submit() {
      if (submitting.value || !validation.value.ok) return
      submitting.value = true
      error.value = ''
      notice.value = ''
      const payload = buildTradePayload({ ...form, securities_account_id: accountId.value })
      try {
        const result = await createManualSignal(payload)
        if (result?.success) {
          notice.value = `订单已提交：${result.order_id || '已进入执行队列'}`
          reviewVisible.value = false
          emit('submitted', result)
        } else {
          error.value = result?.message || '下单失败'
        }
      } catch (err) {
        error.value = err?.message || '下单失败'
      } finally {
        submitting.value = false
        symbolQuery.value = ''
      }
    }

    return {
      form,
      submitting,
      error,
      notice,
      reviewVisible,
      symbolQuery,
      symbolSuggestions,
      searching,
      searchError,
      accountLabel,
      accountWarning,
      canTrade,
      normalizedSymbol,
      selectedPosition,
      sellAvailableQty,
      referencePrice,
      validation,
      estimatedAmount,
      sheetTitle,
      fmtNumber,
      close,
      setAction,
      setPriceType,
      onSymbolInput,
      chooseSymbol,
      choosePosition,
      submit,
    }
  },
}
</script>

<style scoped>
.trade-sheet-wrap {
  position: fixed;
  inset: 0;
  z-index: 80;
  display: flex;
  align-items: flex-end;
  justify-content: center;
  padding-top: 24px;
  background: rgba(15, 23, 42, 0.38);
}

.trade-sheet {
  width: min(640px, 100%);
  max-height: calc(100vh - 24px);
  overflow-y: auto;
  background: var(--bg);
  border-radius: 18px 18px 0 0;
  padding: 12px 16px calc(14px + env(safe-area-inset-bottom, 0px));
  box-sizing: border-box;
}

.trade-sheet-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 10px;
  margin-bottom: 8px;
}

.trade-sheet-head h2 {
  margin: 0;
  font-size: 20px;
}

.trade-close {
  padding: 6px 10px;
  font-size: 13px;
}

.trade-form {
  display: flex;
  flex-direction: column;
  gap: 7px;
}

.trade-form .field {
  margin-bottom: 2px;
}

.trade-toggle {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
}

.trade-toggle-btn {
  padding: 9px 10px;
}

.trade-suggestions {
  margin-top: 6px;
  border: 1px solid var(--border);
  border-radius: 10px;
  background: var(--card);
  overflow: hidden;
}

.trade-suggestion-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  width: 100%;
  gap: 8px;
  border: 0;
  border-bottom: 1px solid var(--border);
  background: transparent;
  padding: 9px 10px;
  text-align: left;
}

.trade-suggestion-row:last-child {
  border-bottom: 0;
}

.trade-suggestion-row .list-main {
  display: flex;
  flex-direction: column;
}

.trade-hint {
  margin: 5px 0 0;
  font-size: 12px;
  color: var(--muted);
}

.trade-hint-error {
  color: var(--danger);
}

.trade-position-list {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.trade-position-btn {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  text-align: left;
}

.trade-position-btn span {
  font-size: 11px;
  color: var(--muted);
}

.trade-estimate {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 13px;
}

.trade-actions,
.trade-confirm-actions {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
}

.btn-danger {
  background: var(--danger);
  border-color: var(--danger);
  color: #fff;
}

.trade-confirm {
  margin-top: 12px;
  padding: 14px;
  border: 1px solid var(--border);
  border-radius: 14px;
  background: var(--card);
}

.trade-confirm h3 {
  margin: 0 0 10px;
  font-size: 16px;
}

.trade-confirm-row {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  padding: 6px 0;
  font-size: 13px;
  border-bottom: 1px solid var(--border);
}

.trade-confirm-row:last-of-type {
  border-bottom: 0;
}

.trade-confirm-row span {
  color: var(--muted);
}

.trade-confirm-row b {
  text-align: right;
}

.trade-selected-position {
  margin-bottom: 10px;
}

.trade-selected-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font-size: 14px;
  font-weight: 700;
}

.trade-selected-meta {
  margin-top: 4px;
  color: var(--muted);
  font-size: 12px;
}
</style>
