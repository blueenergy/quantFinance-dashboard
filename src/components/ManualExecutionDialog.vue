<template>
  <v-dialog :model-value="modelValue" max-width="560px" persistent @update:model-value="$emit('update:modelValue', $event)">
    <v-card>
      <v-card-title class="d-flex justify-space-between align-center">
        <span>登记手工成交</span>
        <v-btn icon size="small" variant="text" @click="close">✕</v-btn>
      </v-card-title>

      <hr class="divider" />

      <v-card-text>
        <v-alert type="info" variant="tonal" density="compact" class="mb-3">
          这里只记账，不会向券商下单。持仓与现金按成交方向同步调整；若该账户已连接 QMT，
          下一次券商同步会覆盖持仓，但成交记录仍保留。
        </v-alert>
        <div v-if="accountLabel" class="text-caption mb-3">账户：{{ accountLabel }}</div>

        <v-btn-toggle v-model="form.action" mandatory divided color="primary" class="mb-3">
          <v-btn value="buy" size="small">买入</v-btn>
          <v-btn value="sell" size="small">卖出</v-btn>
        </v-btn-toggle>

        <StockSearchInput
          v-if="form.action === 'buy'"
          v-model="form.symbol"
          input-id="manual-exec-symbol"
          label="股票代码 / 名称 / 拼音"
          placeholder="如: 000951, 中国重汽"
          density="compact"
          :hide-details="false"
          class="mb-3"
          @select="onSymbolSelected"
        />
        <v-select
          v-else
          v-model="form.symbol"
          :items="positionOptions"
          item-title="title"
          item-value="symbol"
          label="选择持仓"
          density="compact"
          class="mb-3"
          :rules="[value => !!value || '请选择持仓']"
          @update:model-value="onSellSymbolChanged"
        />

        <v-row dense>
          <v-col cols="12" sm="6">
            <v-text-field
              v-model.number="form.filled_size"
              type="number"
              label="成交数量（股）"
              density="compact"
              min="1"
              step="1"
              :rules="[value => Number(value) > 0 || '数量必须大于 0']"
            />
          </v-col>
          <v-col cols="12" sm="6">
            <v-text-field
              v-model.number="form.filled_price"
              type="number"
              label="成交价"
              density="compact"
              min="0.001"
              step="0.001"
              :rules="[value => Number(value) > 0 || '成交价必须大于 0']"
            />
          </v-col>
          <v-col cols="12" sm="6">
            <v-text-field
              v-model.number="form.fee"
              type="number"
              label="费用合计（可选）"
              density="compact"
              min="0"
              step="0.01"
            />
          </v-col>
          <v-col cols="12" sm="6">
            <v-text-field
              v-model="form.traded_at"
              type="datetime-local"
              label="成交时间"
              density="compact"
            />
          </v-col>
        </v-row>

        <v-text-field
          v-model="form.note"
          label="备注（可选）"
          density="compact"
          placeholder="如：APP 手工单 / 减仓 1/3"
        />

        <div class="execution-preview">
          预计成交金额
          <strong>¥{{ estimatedAmount }}</strong>
          <span v-if="form.action === 'buy'">（现金减少 ¥{{ estimatedCashDelta }}）</span>
          <span v-else>（现金增加 ¥{{ estimatedCashDelta }}）</span>
        </div>

        <v-alert v-if="error" type="error" variant="tonal" density="compact" class="mt-3">
          {{ error }}
        </v-alert>
      </v-card-text>

      <v-card-actions>
        <v-spacer />
        <v-btn variant="text" @click="close">取消</v-btn>
        <v-btn
          color="primary"
          :loading="submitting"
          :disabled="!canSubmit"
          @click="onSubmit"
        >
          <template v-if="submitting">登记中…</template>
          <template v-else-if="armed">再次点击确认提交</template>
          <template v-else>确认登记</template>
        </v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>

<script setup>
import { computed, ref, watch } from 'vue'
import StockSearchInput from './StockSearchInput.vue'
import { createManualExecution } from '../api/trading'

const props = defineProps({
  modelValue: { type: Boolean, default: false },
  securitiesAccountId: { type: String, default: '' },
  accountLabel: { type: String, default: '' },
  positions: { type: Array, default: () => [] },
})
const emit = defineEmits(['update:modelValue', 'success'])

const form = ref({
  action: 'sell',
  symbol: '',
  filled_size: 100,
  filled_price: 0,
  fee: 0,
  traded_at: localDateTimeValue(),
  note: '',
})
const submitting = ref(false)
const error = ref('')
const armed = ref(false)
const selectedName = ref('')
const clientOrderId = ref('')

const positionOptions = computed(() =>
  props.positions
    .filter(pos => Number(pos.quantity || pos.raw?.quantity || 0) > 0)
    .map(pos => {
      const raw = pos.raw || pos
      return {
        symbol: raw.symbol,
        title: `${raw.stock_name || raw.symbol} (${raw.symbol}) · 可卖 ${raw.available_qty ?? raw.quantity ?? 0} 股`,
        currentPrice: Number(raw.current_price || 0),
        availableQty: Number(raw.available_qty ?? raw.quantity ?? 0),
      }
    }),
)

const estimatedAmount = computed(() => {
  const amount = Number(form.value.filled_size || 0) * Number(form.value.filled_price || 0)
  return amount.toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
})

const estimatedCashDelta = computed(() => {
  const amount = Number(form.value.filled_size || 0) * Number(form.value.filled_price || 0)
  const fee = Number(form.value.fee || 0)
  const delta = form.value.action === 'buy' ? -(amount + fee) : amount - fee
  return Math.abs(delta).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
})

const canSubmit = computed(() => {
  const size = Number(form.value.filled_size || 0)
  const price = Number(form.value.filled_price || 0)
  return Boolean(props.securitiesAccountId)
    && Boolean(String(form.value.symbol || '').trim())
    && size > 0
    && price > 0
})

function localDateTimeValue() {
  const now = new Date()
  const offsetMs = now.getTimezoneOffset() * 60000
  return new Date(now.getTime() - offsetMs).toISOString().slice(0, 16)
}

function resetForm() {
  form.value = {
    action: 'sell',
    symbol: '',
    filled_size: 100,
    filled_price: 0,
    fee: 0,
    traded_at: localDateTimeValue(),
    note: '',
  }
  selectedName.value = ''
  error.value = ''
  armed.value = false
  clientOrderId.value = ''
}

watch(
  () => props.modelValue,
  visible => {
    if (visible) resetForm()
  },
)

watch(
  () => [form.value.action, form.value.symbol, form.value.filled_size, form.value.filled_price, form.value.fee],
  () => {
    armed.value = false
    // Any edit starts a new idempotency key, so a corrected resubmit is not
    // mistaken for the earlier attempt.
    clientOrderId.value = ''
  },
)

function onSymbolSelected(item) {
  selectedName.value = item?.name || ''
}

function onSellSymbolChanged(symbol) {
  const option = positionOptions.value.find(row => row.symbol === symbol)
  if (option?.currentPrice > 0) {
    form.value.filled_price = option.currentPrice
  }
}

async function onSubmit() {
  if (submitting.value || !canSubmit.value) return
  if (!armed.value) {
    armed.value = true
    return
  }
  submitting.value = true
  error.value = ''
  try {
    if (!clientOrderId.value) {
      clientOrderId.value = `manual-entry-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
    }
    const payload = {
      securities_account_id: props.securitiesAccountId,
      symbol: String(form.value.symbol || '').trim(),
      action: form.value.action,
      filled_size: Number(form.value.filled_size),
      filled_price: Number(form.value.filled_price),
      fee: Number(form.value.fee || 0),
      traded_at: form.value.traded_at
        ? (form.value.traded_at.length === 16 ? `${form.value.traded_at}:00` : form.value.traded_at)
        : null,
      note: [selectedName.value, form.value.note].filter(Boolean).join(' / '),
      client_order_id: clientOrderId.value,
    }
    const result = await createManualExecution(payload)
    emit('success', result)
    close()
  } catch (e) {
    error.value = e?.response?.data?.detail || e?.message || '登记失败'
  } finally {
    submitting.value = false
  }
}

function close() {
  emit('update:modelValue', false)
}
</script>

<style scoped>
.execution-preview {
  margin-top: 4px;
  font-size: 13px;
  color: rgba(0, 0, 0, 0.68);
}
.execution-preview strong {
  margin: 0 4px;
  color: #c62828;
}
</style>
