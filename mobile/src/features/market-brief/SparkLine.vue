<template>
  <svg
    v-if="chart"
    class="mb-spark"
    :style="{ height: `${height}px` }"
    :viewBox="`0 0 ${chart.width} ${chart.height}`"
    preserveAspectRatio="none"
    aria-hidden="true"
  >
    <polyline :points="chart.polyline" class="mb-spark-line" :class="tone" fill="none" />
  </svg>
</template>

<script setup>
import { computed } from 'vue'
import { buildSparkline } from './model.js'

const props = defineProps({
  values: { type: Array, default: () => [] },
  height: { type: Number, default: 56 },
  tone: { type: String, default: '' },
  min: { type: Number, default: null },
  max: { type: Number, default: null },
})

const chart = computed(() =>
  buildSparkline(props.values, {
    width: 320,
    height: props.height,
    pad: 4,
    min: props.min,
    max: props.max,
  }),
)
</script>
