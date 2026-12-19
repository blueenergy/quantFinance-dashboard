import { buildFibMarkLineData } from './fibonacci.js'

/**
 * 申万行业指数 K 线 ECharts option（K + 均线 + 可选涨跌幅% + 量/额 副图）。
 * 与 ETF 前复权三格图数据字段不同，故单独成模块；后续可在更底层抽象复用「多 grid 同步缩放」模式。
 *
 * @param {Array<Record<string, *>>} data  sw_daily 行（时间升序）
 * @param {object} formatters  来自视图层的展示函数
 * @param {object} [_meta]  预留，如 { tf: '1d', tone: 'on-light' } 供日后同步标题
 */

export const KLINE_PALETTE = {
  'on-dark': {
    text: '#ccc',
    axis: '#666',
    name: '#888',
    split: '#333',
    subSplit: '#2a2a2a',
    sliderBorder: '#444',
    background: 'transparent',
    tooltipBg: '#1e1e2e',
    tooltipBorder: '#444',
    tooltipText: '#eee',
  },
  'on-light': {
    text: '#475569',
    axis: '#94a3b8',
    name: '#64748b',
    split: '#e2e8f0',
    subSplit: '#e2e8f0',
    sliderBorder: '#cbd5e1',
    background: '#ffffff',
    tooltipBg: '#ffffff',
    tooltipBorder: '#e2e8f0',
    tooltipText: '#1e293b',
  },
}

let activePalette = KLINE_PALETTE['on-dark']

export function resolveKlineTone (tone) {
  return tone === 'on-light' ? KLINE_PALETTE['on-light'] : KLINE_PALETTE['on-dark']
}

function palette () {
  return activePalette
}

export function buildShenwanKlineOption (data, formatters, _meta = {}) {
  activePalette = resolveKlineTone(_meta?.tone)
  const {
    fmtAxis,
    formatNum2,
    toNumOrNull,
    formatVolShow,
    formatAmount = formatAmountByUnit,
    formatMvWan,
    markers = []
  } = formatters

  const times = data.map((r) => fmtAxis(r.trade_date))
  const closes = data.map((r) => toNumOrNull(r.close))
  const ohlc = data.map((r) => {
    const o = finiteOrFallback(r.open, 0)
    const cl = finiteOrFallback(r.close, 0)
    const l = finiteOrFallback(r.low, Math.min(o, cl))
    const h = finiteOrFallback(r.high, Math.max(o, cl))
    return [o, cl, l, h]
  })
  const pcts = data.map((r) => {
    const p = toNumOrNull(r.pct_change)
    return p == null || !Number.isFinite(p) ? null : p
  })
  const showPctLine = _meta?.showPctLine === true
  const hasPct = showPctLine && pcts.some((p) => p != null)
  const showDecisionGs = _meta?.showDecisionGs !== false && data.some((r) => r.mj20 != null)
  const showMa = showDecisionGs ? _meta?.showMa === true : _meta?.showMa !== false
  const maPeriods = movingAveragePeriods(_meta?.tf)
  const maFast = showMa ? movingAverage(closes, maPeriods.fast) : []
  const maSlow = showMa ? movingAverage(closes, maPeriods.slow) : []
  const vols = data.map((r) => volumeToHands(r))
  const hasVol = vols.some((v) => v != null)
  const amountYi = data.map((r) => amountToYi(r))
  const hasAmt = amountYi.some((a) => a != null)
  const volData = hasVol
    ? vols.map((v, i) => {
        const d = data[i]
        return {
          value: v == null || !Number.isFinite(v) ? 0 : v,
          itemStyle: { color: barUpDnColor(d.open, d.close) }
        }
      })
    : []
  const amountData = hasAmt
    ? amountYi.map((v) => (v == null || !Number.isFinite(v) ? 0 : v))
    : []

  const hasSub = hasVol || hasAmt
  const subBoth = hasVol && hasAmt
  const measureMode = Boolean(_meta?.measureMode)

  const gxy = buildGridsXAxesYAxes({ times, hasPct, hasVol, hasAmt, hasSub, subBoth })
  const yVol = hasSub && hasVol ? (hasPct ? 2 : 1) : 0
  const yAmt = hasSub && hasAmt
    ? (subBoth ? (hasPct ? 3 : 2) : (hasPct ? 2 : 1))
    : 0
  const xVol = hasSub ? 1 : 0
  const xAmt = hasSub && subBoth ? 2 : (hasSub && hasAmt ? 1 : 0)

  const option = {
    backgroundColor: palette().background,
    textStyle: { color: palette().text },
    axisPointer: { link: [{ xAxisIndex: 'all' }], type: 'cross' },
    grid: gxy.grid,
    xAxis: gxy.xAxis,
    yAxis: gxy.yAxis,
    dataZoom: hasSub
      ? [
          { type: 'inside', xAxisIndex: gxy.xZoomIdx, moveOnMouseMove: !measureMode },
          { type: 'slider', xAxisIndex: gxy.xZoomIdx, height: 20, bottom: 4, borderColor: palette().sliderBorder, textStyle: { color: palette().name } }
        ]
      : [{ type: 'inside', moveOnMouseMove: !measureMode }, { type: 'slider', height: 18, bottom: 6, borderColor: palette().sliderBorder, textStyle: { color: palette().name } }],
    ...(measureMode
      ? {
          brush: {
            xAxisIndex: 'all',
            brushType: 'lineX',
            brushMode: 'single',
            throttleType: 'debounce',
            throttleDelay: 120,
            brushStyle: {
              color: 'rgba(56,189,248,0.12)',
              borderColor: 'rgba(56,189,248,0.75)',
              borderWidth: 1
            }
          }
        }
      : {}),
    series: buildSeries({
      ohlc,
      maFast,
      maSlow,
      maPeriods,
      showMa,
      showDecisionGs,
      mj20: showDecisionGs ? data.map((r) => toNumOrNull(r.mj20)) : [],
      mj30Bull: showDecisionGs ? data.map((r) => (r.gs_is_bull ? toNumOrNull(r.mj30) : null)) : [],
      mj30Bear: showDecisionGs ? data.map((r) => (r.gs_is_bull === false ? toNumOrNull(r.mj30) : null)) : [],
      pcts,
      hasPct,
      hasSub,
      hasVol,
      hasAmt,
      volData,
      amountData,
      xVol,
      xAmt,
      yVol,
      yAmt,
      markers,
      fmtAxis,
      markLineDate: _meta?.markLineDate,
      fibLevels: _meta?.fib?.levels || []
    }),
    tooltip: buildShenwanTooltip(data, { fmtAxis, formatNum2, toNumOrNull, formatVolShow, formatAmount, formatMvWan })
  }

  if (showMa) {
    option.legend = {
      data: [
        { name: `MA${maPeriods.fast}`, itemStyle: { color: '#facc15' } },
        { name: `MA${maPeriods.slow}`, itemStyle: { color: '#a855f7' } },
      ],
      top: 0,
      left: 8,
      itemWidth: 16,
      itemHeight: 3,
      itemGap: 14,
      icon: 'roundRect',
      textStyle: { color: palette().text, fontSize: 11 },
    }
  }

  applyFocusZoom(option, times, {
    focusDate: _meta?.focusDate,
    fmtAxis,
    barsBefore: _meta?.focusBarsBefore,
    barsAfter: _meta?.focusBarsAfter
  })
  const hasGsMarks = (Array.isArray(markers) && markers.some((m) => isGsMarkerKind(m?.kind)))
    || data.some((r) => r?.gs_signal === 'g' || r?.gs_signal === 's' || r?.gs_watch === 's')
  if (hasGsMarks) {
    option.yAxis = padKlinePriceAxis(option.yAxis)
  }
  return option
}

/** A-share prices: stocks two decimals; pass 3 for listed ETFs. */
export function formatKlinePriceLabel (value, digits = 2) {
  const n = Number(value)
  return Number.isFinite(n) ? n.toFixed(digits) : ''
}

function priceAxisPointerFormatter (params) {
  const raw = params && typeof params === 'object' && 'value' in params ? params.value : params
  return formatKlinePriceLabel(raw)
}

function withPriceAxisFormat (axis) {
  if (!axis || typeof axis !== 'object') return axis
  return {
    ...axis,
    axisLabel: {
      ...(axis.axisLabel || {}),
      formatter: axis.axisLabel?.formatter || formatKlinePriceLabel
    },
    axisPointer: {
      ...(axis.axisPointer || {}),
      label: {
        ...(axis.axisPointer?.label || {}),
        formatter: axis.axisPointer?.label?.formatter || priceAxisPointerFormatter
      }
    }
  }
}

function priceValueAxis (extra = {}) {
  return withPriceAxisFormat({
    type: 'value',
    scale: true,
    axisLabel: { color: palette().name },
    splitLine: { lineStyle: { color: palette().split } },
    ...extra
  })
}

function pctValueAxis (extra = {}) {
  return {
    type: 'value',
    scale: true,
    name: '涨跌%',
    nameTextStyle: { color: palette().name },
    position: 'right',
    splitLine: { show: false },
    ...extra,
    axisLabel: {
      formatter: formatKlinePriceLabel,
      ...(extra.axisLabel || {})
    },
    axisPointer: {
      label: {
        formatter (params) {
          const s = priceAxisPointerFormatter(params)
          return s ? `${s}%` : ''
        }
      }
    }
  }
}

/** Leave room above/below candles so G/S labels are not clipped. */
export function padKlinePriceAxis (yAxis, fraction = 0.06) {
  const padAxis = (axis) => {
    if (!axis || typeof axis !== 'object') return axis
    return withPriceAxisFormat({
      ...axis,
      min (extent) {
        const span = Number(extent.max) - Number(extent.min)
        const pad = span > 0 ? span * fraction : Math.max(Math.abs(Number(extent.min)) * 0.01, 0.01)
        return Number(extent.min) - pad
      },
      max (extent) {
        const span = Number(extent.max) - Number(extent.min)
        const pad = span > 0 ? span * fraction : Math.max(Math.abs(Number(extent.max)) * 0.01, 0.01)
        return Number(extent.max) + pad
      }
    })
  }
  if (Array.isArray(yAxis)) {
    if (!yAxis.length) return yAxis
    return [padAxis(yAxis[0]), ...yAxis.slice(1)]
  }
  return padAxis(yAxis)
}

function barUpDnColor (o, c) {
  const open = Number(o) || 0
  const close = Number(c) || 0
  return close >= open ? '#b71c1c' : '#1b5e20'
}

function finiteOrFallback (value, fallback) {
  const n = Number(value)
  return Number.isFinite(n) ? n : fallback
}

function amountToYi (row) {
  const n = Number(row?.amount)
  if (!Number.isFinite(n)) return null
  const unit = String(row?.amount_unit || 'qian_yuan').toLowerCase()
  if (unit === 'yuan') return n / 100000000
  if (unit === 'wan_yuan') return n / 10000
  return n / 100000
}

function volumeToHands (row) {
  const raw = row?.vol ?? row?.volume
  const n = Number(raw)
  if (!Number.isFinite(n)) return null
  const unit = String(row?.volume_unit || 'hands').toLowerCase()
  if (unit === 'shares' || unit === 'share') return n / 100
  return n
}

function formatAmountByUnit (value, unit = 'qian_yuan') {
  const n = Number(value)
  if (!Number.isFinite(n)) return '-'
  const normalized = String(unit || 'qian_yuan').toLowerCase()
  if (normalized === 'yuan') return `${(n / 100000000).toFixed(2)}亿`
  if (normalized === 'wan_yuan') return `${(n / 10000).toFixed(2)}亿`
  return `${(n / 100000).toFixed(2)}亿`
}

function xAxis0 (times) {
  return {
    type: 'category',
    data: times,
    scale: true,
    gridIndex: 0,
    axisLine: { lineStyle: { color: palette().axis } },
    axisLabel: { color: palette().name }
  }
}

function xAxisH (times, gi) {
  return {
    type: 'category',
    data: times,
    gridIndex: gi,
    scale: true,
    axisLine: { show: false },
    axisLabel: { show: false },
    axisTick: { show: false },
    splitLine: { show: false }
  }
}

function xAxisSubBottom (times, gi) {
  return {
    type: 'category',
    data: times,
    gridIndex: gi,
    scale: true,
    axisLine: { lineStyle: { color: palette().axis } },
    axisLabel: { color: palette().name }
  }
}

/**
 * 无副图 | 量+额 三格 | 单副图（仅量或仅额）
 */
function buildGridsXAxesYAxes ({ times, hasPct, hasVol, hasAmt, hasSub, subBoth }) {
  if (!hasSub) {
    return {
      grid: [{ left: 48, right: hasPct ? 56 : 20, top: 36, bottom: 56 }],
      xAxis: {
        type: 'category',
        data: times,
        axisLine: { lineStyle: { color: palette().axis } },
        axisLabel: { color: palette().name },
      },
      yAxis: hasPct ? [priceValueAxis(), pctValueAxis()] : priceValueAxis(),
      xZoomIdx: [0]
    }
  }
  if (subBoth) {
    const yMain = hasPct
      ? [priceValueAxis({ gridIndex: 0 }), pctValueAxis({ gridIndex: 0 })]
      : [priceValueAxis({ gridIndex: 0 })]
    return {
      grid: [
        { left: 50, right: hasPct ? 56 : 20, top: 32, height: '44%' },
        { left: 50, right: 20, top: '57%', height: '17%' },
        { left: 50, right: 20, top: '77%', height: '15%' }
      ],
      xAxis: [xAxis0(times), xAxisH(times, 1), xAxisSubBottom(times, 2)],
      yAxis: [
        ...yMain,
        {
          type: 'value',
          name: '量(手)',
          nameLocation: 'end',
          nameGap: 0,
          nameTextStyle: { color: palette().name, fontSize: 10, align: 'left', padding: [2, 0, 0, 4] },
          axisLabel: { formatter: compactVolumeLabel },
          axisPointer: { label: { formatter: (p) => compactVolumeLabel(p?.value) } },
          scale: true,
          gridIndex: 1,
          splitLine: { show: true, lineStyle: { color: palette().subSplit } }
        },
        {
          type: 'value',
          name: '额(亿)',
          nameLocation: 'end',
          nameGap: 0,
          nameTextStyle: { color: palette().name, fontSize: 10, align: 'left', padding: [2, 0, 0, 4] },
          axisLabel: { formatter: compactNumberLabel },
          axisPointer: { label: { formatter: (p) => compactNumberLabel(p?.value) } },
          scale: true,
          gridIndex: 2,
          splitLine: { show: true, lineStyle: { color: palette().subSplit } }
        }
      ],
      xZoomIdx: [0, 1, 2]
    }
  }
  const yMainSingle = hasPct
    ? [priceValueAxis({ gridIndex: 0 }), pctValueAxis({ gridIndex: 0 })]
    : [priceValueAxis({ gridIndex: 0 })]
  return {
    grid: [
      { left: 50, right: hasPct ? 56 : 20, top: 32, height: '52%' },
      { left: 50, right: 20, top: '62%', height: '27%' }
    ],
    xAxis: [xAxis0(times), xAxisSubBottom(times, 1)],
    yAxis: [
      ...yMainSingle,
      {
        type: 'value',
        name: hasVol ? '量(手)' : '额(亿)',
        nameLocation: 'end',
        nameGap: 0,
        nameTextStyle: { color: palette().name, fontSize: 10, align: 'left', padding: [2, 0, 0, 4] },
        axisLabel: { formatter: hasVol ? compactVolumeLabel : compactNumberLabel },
        axisPointer: { label: { formatter: (p) => (hasVol ? compactVolumeLabel : compactNumberLabel)(p?.value) } },
        scale: true,
        gridIndex: 1,
        splitLine: { show: true, lineStyle: { color: palette().subSplit } }
      }
    ],
    xZoomIdx: [0, 1]
  }
}

function buildSeries (ctx) {
  const {
    ohlc,
    maFast,
    maSlow,
    maPeriods,
    showMa = true,
    showDecisionGs = false,
    mj20 = [],
    mj30Bull = [],
    mj30Bear = [],
    pcts,
    hasPct,
    hasSub,
    hasVol,
    hasAmt,
    volData,
    amountData,
    xVol,
    xAmt,
    yVol,
    yAmt,
    markers,
    fmtAxis,
    markLineDate,
    fibLevels = []
  } = ctx
  const markPointData = buildMarkerPoints(markers, fmtAxis)
  const candle = {
    name: 'K线',
    type: 'candlestick',
    xAxisIndex: 0,
    yAxisIndex: 0,
    data: ohlc,
    itemStyle: {
      color: '#ef5350',
      color0: '#26a69a',
      borderColor: '#ef5350',
      borderColor0: '#26a69a'
    }
  }
  if (markPointData.length) {
    candle.markPoint = {
      symbol: 'circle',
      symbolSize: 24,
      data: markPointData,
      label: {
        color: '#fff',
        fontSize: 11,
        fontWeight: 700,
        formatter: (params) => params?.data?.label || '9'
      }
    }
  }
  const axisDate = markLineDate ? fmtAxis(markLineDate) : ''
  const markLineData = []
  if (axisDate) {
    markLineData.push({
      xAxis: axisDate,
      label: { formatter: '信号日', color: '#fbbf24', fontSize: 11 },
      lineStyle: { color: '#fbbf24', type: 'dashed', width: 1 }
    })
  }
  markLineData.push(...buildFibMarkLineData(fibLevels))
  if (markLineData.length) {
    candle.markLine = { symbol: 'none', silent: true, data: markLineData }
  }
  const s = [candle]
  if (showMa !== false) {
    s.push(movingAverageSeries(`MA${maPeriods.fast}`, maFast, '#facc15', 3))
    s.push(movingAverageSeries(`MA${maPeriods.slow}`, maSlow, '#a855f7', 2))
  }
  if (showDecisionGs) {
    s.push(movingAverageSeries('决策线', mj20, '#facc15', 8, { width: 2.4, connectNulls: true }))
    s.push(movingAverageSeries('牛线', mj30Bull, '#ef4444', 7, { width: 2.2 }))
    s.push(movingAverageSeries('熊线', mj30Bear, '#22c55e', 7, { width: 2.2 }))
  }
  s.push(...buildGsScatterSeries(markers, fmtAxis))
  if (hasPct) {
    s.push({
      name: '涨跌幅%',
      type: 'line',
      xAxisIndex: 0,
      yAxisIndex: 1,
      data: pcts,
      showSymbol: false,
      lineStyle: { width: 1, color: '#9ccc65' },
      connectNulls: true,
      z: 5
    })
  }
  if (hasSub && hasVol) {
    s.push({
      name: '成交量',
      type: 'bar',
      xAxisIndex: xVol,
      yAxisIndex: yVol,
      data: volData,
      barMaxWidth: 6,
      barMinHeight: 2
    })
  }
  if (hasSub && hasAmt) {
    s.push({
      name: '成交额(亿)',
      type: 'bar',
      xAxisIndex: xAmt,
      yAxisIndex: yAmt,
      data: amountData,
      itemStyle: { color: 'rgba(100, 181, 246, 0.65)' },
      barMaxWidth: 6,
      barMinHeight: 2
    })
  }
  if (!hasSub) {
    s[0].xAxisIndex = 0
    s[0].yAxisIndex = 0
  }
  return s
}

export function movingAveragePeriods (tf) {
  const normalized = String(tf || '1d').toLowerCase()
  if (normalized === '1w' || normalized === 'w') return { fast: 11, slow: 46 }
  if (normalized === '1m' || normalized === 'm') return { fast: 12, slow: 36 }
  return { fast: 55, slow: 233 }
}

function movingAverage (values, windowSize) {
  let sum = 0
  let count = 0
  const result = []
  for (let i = 0; i < values.length; i += 1) {
    const value = values[i]
    if (value != null) {
      sum += value
      count += 1
    }
    if (i >= windowSize) {
      const dropped = values[i - windowSize]
      if (dropped != null) {
        sum -= dropped
        count -= 1
      }
    }
    result.push(i >= windowSize - 1 && count === windowSize ? Number((sum / windowSize).toFixed(4)) : null)
  }
  return result
}

function movingAverageSeries (name, data, color, z, { width = 1.2, connectNulls = false } = {}) {
  return {
    name,
    type: 'line',
    color,
    xAxisIndex: 0,
    yAxisIndex: 0,
    data,
    symbol: 'none',
    showSymbol: false,
    smooth: false,
    connectNulls,
    itemStyle: { color },
    lineStyle: { width, color },
    emphasis: { focus: 'none' },
    z,
    clip: false,
  }
}

export function collectDecisionGsMarkers (rows) {
  if (!Array.isArray(rows) || !rows.length) return []
  const chrono = [...rows].sort((a, b) => String(a.trade_date || '').localeCompare(String(b.trade_date || '')))
  const markers = []
  let prevWatch = null
  chrono.forEach((row) => {
    if (row.gs_signal === 'g' || row.gs_signal === 's') {
      markers.push({
        kind: row.gs_signal,
        trade_date: row.trade_date,
        low: row.low,
        high: row.high,
        price: row.gs_signal === 'g' ? row.low : row.high
      })
    }
    const watch = row.gs_watch === 's' ? 's' : null
    if (watch && prevWatch !== 's' && row.gs_signal !== 's') {
      markers.push({
        kind: 's_watch',
        trade_date: row.trade_date,
        low: row.low,
        high: row.high,
        price: row.high
      })
    }
    prevWatch = watch
  })
  return markers
}

export function buildDecisionGsChartSeries (rows, fmtAxis) {
  if (!Array.isArray(rows) || !rows.some((r) => r.mj20 != null)) return []
  const toNum = (value) => {
    const n = Number(value)
    return Number.isFinite(n) ? n : null
  }
  const mj20 = rows.map((r) => toNum(r.mj20))
  const mj30Bull = rows.map((r) => (r.gs_is_bull ? toNum(r.mj30) : null))
  const mj30Bear = rows.map((r) => (r.gs_is_bull === false ? toNum(r.mj30) : null))
  return [
    movingAverageSeries('决策线', mj20, '#facc15', 8, { width: 2.4, connectNulls: true }),
    movingAverageSeries('牛线', mj30Bull, '#ef4444', 7, { width: 2.2 }),
    movingAverageSeries('熊线', mj30Bear, '#22c55e', 7, { width: 2.2 }),
    ...buildGsScatterSeries(collectDecisionGsMarkers(rows), fmtAxis)
  ]
}

const GS_Y_PAD = 0.012
const GS_SYMBOL_SIZE = 22
const GS_WATCH_SYMBOL_SIZE = 14
const GS_G_COLOR = '#fde047'
const GS_S_COLOR = '#fb923c'
const GS_LABEL_COLOR = '#fffbeb'
const GS_LABEL_BORDER = '#111827'

function isGsMarkerKind (kind) {
  return kind === 'g' || kind === 's' || kind === 's_watch'
}

function isSellSideGsKind (kind) {
  return kind === 's' || kind === 's_watch'
}

function gsRawPrice (kind, marker) {
  const raw = Number(kind === 'g' ? (marker.low ?? marker.price) : (marker.high ?? marker.price))
  return Number.isFinite(raw) ? raw : null
}

function gsMarkerY (kind, price) {
  return isSellSideGsKind(kind) ? price * (1 + GS_Y_PAD) : price * (1 - GS_Y_PAD)
}

function gsScatterDatum (kind, marker, date) {
  const price = gsRawPrice(kind, marker)
  if (price == null) return null
  return { value: [date, gsMarkerY(kind, price)], price }
}

function gsScatterSeriesSpec ({ name, color, data, rotate = 0, labelPosition, weak = false }) {
  return {
    name,
    type: 'scatter',
    color,
    xAxisIndex: 0,
    yAxisIndex: 0,
    data,
    symbol: 'triangle',
    symbolRotate: rotate,
    symbolSize: weak ? GS_WATCH_SYMBOL_SIZE : GS_SYMBOL_SIZE,
    legendHoverLink: false,
    clip: false,
    z: weak ? 19 : 20,
    itemStyle: weak
      ? {
          color: 'rgba(251, 146, 60, 0.12)',
          borderColor: color,
          borderWidth: 2,
          shadowBlur: 0
        }
      : {
          color,
          borderColor: GS_LABEL_BORDER,
          borderWidth: 1.5,
          shadowBlur: 8,
          shadowColor: 'rgba(0, 0, 0, 0.45)'
        },
    label: {
      show: true,
      formatter: name,
      position: labelPosition,
      color: weak ? GS_S_COLOR : GS_LABEL_COLOR,
      fontWeight: weak ? 700 : 800,
      fontSize: weak ? 11 : 14,
      distance: weak ? 6 : 8,
      textBorderColor: GS_LABEL_BORDER,
      textBorderWidth: weak ? 1 : 2
    },
    emphasis: {
      scale: 1.15,
      itemStyle: { borderWidth: 2 }
    },
    blur: {
      itemStyle: { opacity: 1 },
      label: { opacity: 1 }
    }
  }
}

function buildGsScatterSeries (markers, fmtAxis) {
  const gData = []
  const sData = []
  const watchData = []
  if (Array.isArray(markers)) {
    markers.forEach((marker) => {
      const date = fmtAxis(marker.trade_date)
      if (!date) return
      if (marker.kind === 'g') {
        const point = gsScatterDatum('g', marker, date)
        if (point) gData.push(point)
      } else if (marker.kind === 's') {
        const point = gsScatterDatum('s', marker, date)
        if (point) sData.push(point)
      } else if (marker.kind === 's_watch') {
        const point = gsScatterDatum('s_watch', marker, date)
        if (point) watchData.push(point)
      }
    })
  }
  const series = []
  if (gData.length) {
    series.push(gsScatterSeriesSpec({ name: 'G', color: GS_G_COLOR, data: gData, labelPosition: 'bottom' }))
  }
  if (sData.length) {
    series.push(gsScatterSeriesSpec({ name: 'S', color: GS_S_COLOR, data: sData, rotate: 180, labelPosition: 'top' }))
  }
  if (watchData.length) {
    series.push(gsScatterSeriesSpec({
      name: 'S?',
      color: GS_S_COLOR,
      data: watchData,
      rotate: 180,
      labelPosition: 'top',
      weak: true
    }))
  }
  return series
}

function compactVolumeLabel (value) {
  const n = Number(value)
  if (!Number.isFinite(n)) return ''
  const abs = Math.abs(n)
  if (abs >= 100000000) return `${trimFixed(n / 100000000, 1)}亿`
  if (abs >= 10000) return `${trimFixed(n / 10000, 1)}万`
  return trimFixed(n, 0)
}

function compactNumberLabel (value) {
  const n = Number(value)
  if (!Number.isFinite(n)) return ''
  const abs = Math.abs(n)
  if (abs >= 10000) return `${trimFixed(n / 10000, 1)}万`
  if (abs >= 1000) return trimFixed(n / 1000, 1) + 'k'
  return trimFixed(n, abs >= 10 ? 0 : 1)
}

function trimFixed (value, digits) {
  return Number(value).toFixed(digits).replace(/\.0+$/, '').replace(/(\.\d*?)0+$/, '$1')
}

function applyFocusZoom (option, times, { focusDate, fmtAxis, barsBefore, barsAfter } = {}) {
  if (!focusDate || !Array.isArray(times) || !times.length || typeof fmtAxis !== 'function') return
  const key = fmtAxis(focusDate)
  const compact = String(focusDate || '').replace(/-/g, '')
  let idx = times.indexOf(key)
  if (idx < 0) {
    idx = times.findIndex((item) => String(item || '').replace(/-/g, '') === compact)
  }
  if (idx < 0) return
  const before = Number.isFinite(Number(barsBefore)) ? Number(barsBefore) : 60
  const after = Number.isFinite(Number(barsAfter)) ? Number(barsAfter) : 40
  const startIdx = Math.max(0, idx - before)
  const endIdx = Math.min(times.length - 1, idx + after)
  const n = times.length
  const start = (startIdx / n) * 100
  const end = ((endIdx + 1) / n) * 100
  const zooms = Array.isArray(option.dataZoom) ? option.dataZoom : []
  zooms.forEach((zoom) => {
    zoom.start = start
    zoom.end = Math.max(start + 1, end)
  })
}

function markerKind (marker) {
  if (isGsMarkerKind(marker?.kind) || marker?.kind === 'buy' || marker?.kind === 'sell') {
    return marker.kind
  }
  if (marker?.direction === 'up' || marker?.direction === 'down') return 'nineturn'
  return 'nineturn'
}

function buildMarkerPoints (markers, fmtAxis) {
  if (!Array.isArray(markers) || !markers.length) return []
  return markers
    .map((marker) => {
      const kind = markerKind(marker)
      const date = fmtAxis(marker.trade_date)
      if (!date) return null
      if (kind === 'g' || kind === 's' || kind === 's_watch') return null
      if (kind === 'buy' || kind === 'sell') {
        const isBuy = kind === 'buy'
        const priced = Number(marker.price)
        const rawY = Number.isFinite(priced)
          ? priced
          : Number(isBuy ? marker.low : marker.high)
        if (!Number.isFinite(rawY)) return null
        const label = isBuy ? '买' : '卖'
        return {
          name: isBuy ? '买入' : '卖出',
          coord: [date, rawY],
          value: label,
          label,
          symbol: 'pin',
          symbolSize: marker.highlighted ? 42 : 34,
          symbolOffset: isBuy ? [0, 10] : [0, -10],
          itemStyle: {
            color: isBuy ? '#ef4444' : '#22c55e',
            borderColor: marker.highlighted ? '#fde68a' : '#f8fafc',
            borderWidth: marker.highlighted ? 2 : 1
          }
        }
      }
      const isTop = marker.direction === 'up'
      const rawY = isTop ? marker.high : marker.low
      const y = Number(rawY)
      if (!Number.isFinite(y)) return null
      return {
        name: marker.grade === 'strong' ? '强九转' : marker.grade === 'perfect' ? '完美九转' : '九转',
        coord: [date, isTop ? y * 1.012 : y * 0.988],
        value: marker.label || 9,
        label: String(marker.label || 9),
        itemStyle: {
          color: isTop ? '#ef4444' : '#22c55e',
          borderColor: marker.grade === 'normal' ? 'rgba(255,255,255,.55)' : '#f8fafc',
          borderWidth: marker.grade === 'normal' ? 1 : 2
        }
      }
    })
    .filter(Boolean)
}

function resolveTooltipBar (params, data, fmtAxis) {
  if (!params?.length || !Array.isArray(data) || !data.length) return null
  const candle = params.find((p) => p.seriesName === 'K线')
  if (candle != null && data[candle.dataIndex]) return data[candle.dataIndex]
  const axisValue = params[0]?.axisValue ?? params[0]?.name
  if (axisValue != null && typeof fmtAxis === 'function') {
    const key = String(axisValue)
    const hit = data.find((row) => fmtAxis(row.trade_date) === key)
    if (hit) return hit
  }
  return data[params[0]?.dataIndex] || null
}

function gsHoverPrice (item) {
  const raw = item?.data
  if (raw && typeof raw === 'object' && !Array.isArray(raw) && raw.price != null) return raw.price
  return null
}

function pctTint (value, text) {
  const n = Number(value)
  if (!Number.isFinite(n) || n === 0) return text
  // A 股习惯：涨红跌绿，与蜡烛 / 区间统计颜色一致
  return `<span style="color:${n > 0 ? '#ef5350' : '#26a69a'}">${text}</span>`
}

function buildShenwanTooltip (data, fmt) {
  return {
    trigger: 'axis',
    axisPointer: { type: 'cross' },
    confine: true,
    backgroundColor: palette().tooltipBg,
    borderColor: palette().tooltipBorder,
    textStyle: { color: palette().tooltipText },
    formatter (params) {
      if (!params || !params.length) return ''
      const {
        fmtAxis,
        formatNum2,
        toNumOrNull,
        formatVolShow,
        formatAmount,
        formatMvWan
      } = fmt
      const d = resolveTooltipBar(params, data, fmtAxis)
      if (!d) return ''
      const t = params.map((p) => {
        if (p.seriesName === 'K线') {
          const o = toNumOrNull(d.open)
          const c = toNumOrNull(d.close)
          const l = toNumOrNull(d.low)
          const h = toNumOrNull(d.high)
          return `开 ${formatNum2(o)}　收 ${formatNum2(c)}<br/>低 ${formatNum2(l)}　高 ${formatNum2(h)}`
        }
        if (p.seriesName === 'G' || p.seriesName === 'S' || p.seriesName === 'S?') {
          const price = gsHoverPrice(p)
          return price == null ? '' : `${p.seriesName} ${formatNum2(price)}`
        }
        if (p.seriesName === '涨跌幅%' && p.data != null) {
          return pctTint(p.data, `涨跌幅 ${Number(p.data).toFixed(2)}%`)
        }
        if (typeof p.seriesName === 'string' && /^MA\d+$/.test(p.seriesName) && p.data != null) {
          return `${p.seriesName} ${formatNum2(p.data)}`
        }
        if ((p.seriesName === '决策线' || p.seriesName === '牛线' || p.seriesName === '熊线') && p.data != null) {
          return `${p.seriesName} ${formatNum2(p.data)}`
        }
        if (p.seriesName === '成交量') {
          const v = p.data
          const val = v && typeof v === 'object' && 'value' in v ? v.value : v
          return `成交 ${formatVolShow(val)}`
        }
        if (p.seriesName && p.seriesName.indexOf('成交额') === 0) {
          const y = toNumOrNull(d.amount)
          return `成交额 ${formatAmount(y, d.amount_unit)}`
        }
        return ''
      }).filter(Boolean)
      const extra = []
      if (d.pct_change != null) extra.push(pctTint(d.pct_change, `涨跌幅(字段) ${formatNum2(d.pct_change)}%`))
      if (d.change != null) extra.push(`涨跌额 ${(Number(d.change) > 0 ? '+' : '')}${formatNum2(d.change)}`)
      if (d.float_mv != null) extra.push(`流通市值 ${formatMvWan(d.float_mv)}`)
      if (d.total_mv != null) extra.push(`总市值 ${formatMvWan(d.total_mv)}`)
      const body = t.concat(extra).filter(Boolean).join('<br/>')
      const partialLabel = d.is_partial ? '（未完周期，日线动态聚合）' : ''
      return `<div class="k-tip"><strong>${fmtAxis(d.trade_date)}${partialLabel}</strong><br/>${body}</div>`
    }
  }
}
