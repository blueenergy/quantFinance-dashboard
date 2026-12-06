<template>
  <div class="market-spectrum-page">
    <h3 v-if="isRealtimeSpectrumTab" class="page-title">{{ pageTitle }}</h3>

    <template v-if="!isRealtimeSpectrumTab">
      <div class="sd-hero">
        <div class="sd-hero-head">
          <div class="sd-hero-copy">
            <p class="sd-eyebrow">☯️ 阴阳谱 · 市场情绪</p>
            <h1 class="sd-question">指数动了，<span class="sd-nowrap">多少股票真的跟上了？</span></h1>
            <p class="sd-sub">阳谱 = 全市场站上 MA5 的股票占比。指数是结果，阳谱是地基。先看今天有多少股票真的在参与，再看图找历史位置。</p>
          </div>
          <div class="sd-hero-actions">
            <div class="sd-segmented" role="group" aria-label="图表区间">
              <button type="button" :class="{ active: chartRange === 60 }" @click="setChartRange(60)">60 日</button>
              <button type="button" :class="{ active: chartRange === 120 }" @click="setChartRange(120)">120 日</button>
            </div>
          </div>
        </div>

        <div
          v-if="dailyStats"
          class="sd-verdict"
          :class="`sd-verdict--${dailyStats.stateKey}`"
        >
          <div class="sd-verdict-main">
            <div class="sd-verdict-top">
              <span class="sd-state-pill" :class="`sd-state--${dailyStats.stateKey}`">{{ dailyStats.state }}</span>
              <span class="sd-verdict-date">{{ dailyStats.dateLabel }} · {{ dailyStats.marketStatus }}</span>
            </div>
            <div class="sd-big-row">
              <span class="sd-big-number">{{ dailyStats.yangPct }}<span class="sd-unit">%</span></span>
              <span class="sd-big-label">MA5 阳谱</span>
            </div>
            <div class="sd-delta-row">
              <span class="sd-delta" :class="dailyStats.deltaPp == null ? '' : (dailyStats.deltaPp >= 0 ? 'sd-delta--up' : 'sd-delta--down')">
                {{ dailyStats.deltaText }}
              </span>
              <span class="sd-delta-note">较昨日 {{ dailyStats.prevYangPct == null ? '—' : dailyStats.prevYangPct + '%' }}</span>
              <span class="sd-dot" aria-hidden="true"></span>
              <span class="sd-percentile">{{ dailyStats.pctileLabel }} <b>{{ dailyStats.pctile == null ? '—' : dailyStats.pctile + '%' }}</b></span>
            </div>
            <p class="sd-one-liner">{{ dailyStats.oneLiner }}</p>
            <div class="sd-position">
              <div class="sd-position-head"><span>当前位置</span><span>0–100%</span></div>
              <div class="sd-track" role="img" :aria-label="`阳谱 ${dailyStats.yangPct}%，位于${dailyStats.state}区`">
                <div class="sd-marker" :style="{ left: dailyStats.yangPct + '%' }">
                  <span class="sd-marker-label">{{ dailyStats.yangPct }}%</span>
                </div>
              </div>
              <div class="sd-pos-legend" aria-hidden="true">
                <span>退潮 0–35</span><span>分化 35–55</span><span>强势 55–100</span>
              </div>
            </div>
          </div>
          <aside class="sd-verdict-side">
            <div class="sd-stat-row">
              <span class="sd-stat-label">MA30 阳谱（慢线）</span>
              <span class="sd-stat-value">{{ dailyStats.ma30Pct == null ? '—' : dailyStats.ma30Pct + '%' }}</span>
              <span class="sd-stat-small">{{ dailyStats.ma30DeltaText }}</span>
            </div>
            <div class="sd-stat-row">
              <span class="sd-stat-label">站上 MA5</span>
              <span class="sd-stat-value">{{ dailyStats.above }}</span>
              <span class="sd-stat-small">共 {{ dailyStats.total }} 只股票</span>
            </div>
            <div class="sd-stat-row">
              <span class="sd-stat-label">跌停 / 涨停</span>
              <span class="sd-stat-value">{{ dailyStats.limitDown == null ? '—' : dailyStats.limitDown }} / {{ dailyStats.limitUp == null ? '—' : dailyStats.limitUp }}</span>
              <span class="sd-stat-small">上涨 {{ dailyStats.up == null ? '—' : dailyStats.up }} 家 · 下跌 {{ dailyStats.down == null ? '—' : dailyStats.down }} 家</span>
            </div>
          </aside>
        </div>
        <div v-else-if="loading" class="loading text-subtle">加载中...</div>
        <div v-else class="empty text-subtle">暂无数据，请调整日期范围</div>

        <div v-if="dailyStats" class="sd-insight-grid">
          <section class="sd-card" aria-label="指数与阳谱的方向组合">
            <p class="sd-card-eyebrow">今天站在哪一格</p>
            <h2 class="sd-card-title">指数和阳谱，同向还是背离？</h2>
            <p class="sd-card-sub">每格是一个方向组合。{{ dailyStats.quadrantSummary }}</p>
            <div class="sd-matrix">
              <div
                v-for="cell in dailyMatrixCells"
                :key="cell.key"
                class="sd-matrix-cell"
                :class="{ current: dailyStats.quadrant === cell.key }"
              >
                <span v-if="dailyStats.quadrant === cell.key" class="sd-today-tag">今天</span>
                <div class="sd-combo">{{ cell.combo }}</div>
                <div class="sd-matrix-name">{{ cell.name }}</div>
                <div class="sd-matrix-desc">{{ cell.desc }}</div>
              </div>
            </div>
            <p class="sd-matrix-note">这里看的是<b>当日方向</b>，不是水平。方向背离比同向更有信息量，但也要看连续几天是否成立。</p>
          </section>

          <section class="sd-card" aria-label="三十秒读法">
            <p class="sd-card-eyebrow">30 秒读法</p>
            <h2 class="sd-card-title">只看三件事</h2>
            <p class="sd-card-sub">不用研究指标定义，按顺序扫一眼就够。</p>
            <div class="sd-read-list">
              <div class="sd-read-item">
                <span class="sd-read-num">1</span>
                <div>
                  <div class="sd-read-title">看水平</div>
                  <div class="sd-read-text">低于 <b>35%</b> 是退潮区，<b>35–55%</b> 是分化区，高于 <b>55%</b> 是强势区。今天 <b>{{ dailyStats.yangPct }}%</b>，在{{ dailyStats.state }}区。</div>
                </div>
              </div>
              <div class="sd-read-item">
                <span class="sd-read-num">2</span>
                <div>
                  <div class="sd-read-title">看变化</div>
                  <div class="sd-read-text">单日 <b>±20pp</b> 以上属于剧烈切换，连续 <b>3 日</b> 同向才算趋势。今天 <b>{{ dailyStats.deltaText }}</b>，属于{{ dailyStats.deltaMagnitudeText }}。</div>
                </div>
              </div>
              <div class="sd-read-item">
                <span class="sd-read-num">3</span>
                <div>
                  <div class="sd-read-title">看背离</div>
                  <div class="sd-read-text">指数涨、阳谱跌是虚涨；指数跌、阳谱涨是韧性。今天{{ dailyStats.divergenceText }}</div>
                </div>
              </div>
            </div>
          </section>
        </div>

        <section v-if="dailyStats" class="sd-chart-card" aria-label="历史走势">
          <div class="sd-chart-head">
            <div>
              <h2 class="sd-chart-title">阳谱与指数，近 {{ chartRange }} 个交易日</h2>
              <p class="sd-chart-sub">{{ dailyStats.chartSub }}</p>
            </div>
            <div class="sd-legend" aria-label="图例">
              <span class="sd-legend-item"><i class="sd-swatch" style="background:#c27803"></i>MA5 阳谱（快线）</span>
              <span class="sd-legend-item"><i class="sd-swatch sd-swatch--dashed"></i>MA30 阳谱（慢线）</span>
              <span v-if="overlaySymbol" class="sd-legend-item"><i class="sd-swatch" style="background:#7b5ea7"></i>{{ dailyStats.indexName }}（下方）</span>
              <span v-if="dailyStats.hasSectorOverlay" class="sd-legend-item"><i class="sd-swatch" style="background:#0d9488"></i>{{ dailyStats.sectorName }}</span>
            </div>
          </div>
          <div ref="dailyChartRef" class="sd-chart" role="img" aria-label="阳谱与指数历史走势图"></div>
          <div class="sd-chart-foot">
            <span>背景色：<b>退潮</b> &lt;35% · <b>分化</b> 35–55% · <b>强势</b> &gt;55%</span>
            <span>pp = 百分点；MA5 快而抖，MA30 慢而稳，两条线分叉越大，短期波动越极端。</span>
          </div>
          <details class="sd-data-table">
            <summary>查看最近 20 个交易日数据</summary>
            <div class="sd-table-wrap">
              <table>
                <thead>
                  <tr><th>日期</th><th>MA5 阳谱</th><th>MA30 阳谱</th><th>{{ dailyStats.indexName }}</th><th>指数日涨跌</th></tr>
                </thead>
                <tbody>
                  <tr v-for="row in dailyTableRows" :key="row.trade_date">
                    <td>{{ row.dateLabel }}</td>
                    <td>{{ row.yangPct }}%</td>
                    <td>{{ row.ma30Pct == null ? '—' : row.ma30Pct + '%' }}</td>
                    <td>{{ row.index == null ? '—' : row.index.toLocaleString() }}</td>
                    <td :class="row.indexChg == null ? '' : (row.indexChg >= 0 ? 'sd-up' : 'sd-down')">{{ row.indexChgText }}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </details>
        </section>

        <details class="sd-advanced">
          <summary>高级筛选：日期区间 / 叠加指数 / 相关性</summary>
          <div class="sd-advanced-body">
            <label for="sd-start-date">开始</label>
            <input id="sd-start-date" v-model="startDate" type="date" :max="today" />
            <label for="sd-end-date">结束</label>
            <input id="sd-end-date" v-model="endDate" type="date" :max="today" />
            <button class="btn-base btn-sm btn-gradient-blue" :disabled="loading" @click="refreshCurrent">加载</button>
            <button class="btn-base btn-sm btn-gradient-orange" :disabled="loading" @click="setQuickRange(30)">最近 30 天</button>
            <button class="btn-base btn-sm btn-gradient-orange" :disabled="loading" @click="setQuickRange(90)">最近 90 天</button>
            <label for="sd-overlay">叠加指数</label>
            <select id="sd-overlay" v-model="overlaySymbol" class="overlay-sel" @change="onOverlayChange">
              <option value="">— 不叠加 —</option>
              <option v-for="p in OVERLAY_INDICES" :key="p.symbol" :value="p.symbol">{{ p.name }}</option>
            </select>
            <span class="sd-advanced-note">日期区间同时决定图表数据和“近一年分位”的样本。默认拉最近 400 个自然日。</span>
          </div>
          <div v-if="overlayStats" class="overlay-stats sd-overlay-stats">
            <span class="ostat-label">阳谱与 {{ overlayStats.name }} 相关性:</span>
            <span class="ostat-val" :class="corrClass(overlayStats.corrLevel)">
              水平值 r={{ overlayStats.corrLevel.toFixed(3) }}
              <span class="ostat-hint">(阳谱占比高低与指数高低的长期同步)</span>
            </span>
            <span class="ostat-sep">/</span>
            <span class="ostat-val" :class="corrClass(overlayStats.corrChange)">
              日变量 r={{ overlayStats.corrChange.toFixed(3) }}
              <span class="ostat-hint">(当日阳谱变化与指数涨跌同步度)</span>
            </span>
            <span class="ostat-n">N={{ overlayStats.n }}个公共交易日</span>
            <button class="corr-help-btn" @click="showCorrHelp = true" title="查看指标说明">?</button>
          </div>
        </details>

        <details class="sd-limits">
          <summary>这个指标能做什么、不能做什么</summary>
          <div class="sd-limits-grid">
            <div class="sd-limit-block">
              <h3>能做什么</h3>
              <p>判断指数涨跌的广度质量；识别指数与个股的背离；给风格和仓位提供一个环境坐标。</p>
            </div>
            <div class="sd-limit-block sd-limit-block--warn">
              <h3>不能做什么</h3>
              <p>它不是买卖信号。全样本里，阳谱低于 20% 后 20 日的超额只有 +1.7pp，统计功效不足；2018 年以后效应变大，但只压在 11 个独立事件上。单日读数不能用来做交易决策。</p>
            </div>
            <div class="sd-limit-block">
              <h3>数据口径</h3>
              <p>全市场 A 股收盘价对 MA5 / MA30；剔除停牌和无成交；日频盘后更新。数据源：quant_data.market_spectrum、index_prices（当前叠加指数）。</p>
            </div>
          </div>
        </details>
      </div>
    </template>

  <div v-if="isRealtimeSpectrumTab" class="controls flex-column gap-sm">
  <div class="date-range flex-row-center gap-sm wrap">
        <label>开始日期:</label>
        <input type="date" v-model="startDate" :max="today" />
        <label>结束日期:</label>
        <input type="date" v-model="endDate" :max="today" />
  <button @click="fetchSpectrum" :disabled="loading || !startDate || !endDate" class="btn-base btn-sm btn-gradient-blue">加载</button>
  <button @click="refreshCurrent" :disabled="loading" class="btn-base btn-sm btn-gradient-teal">刷新</button>
      </div>
<div class="quick-range flex-row-center gap-sm wrap">
        <span class="qr-label">快捷区间:</span>
        <button @click="setQuickRange(7)" :disabled="loading" class="btn-base btn-sm btn-gradient-orange">最近7天</button>
        <button @click="setQuickRange(30)" :disabled="loading" class="btn-base btn-sm btn-gradient-orange">最近30天</button>
        <button @click="setQuickRange(90)" :disabled="loading" class="btn-base btn-sm btn-gradient-orange">最近90天</button>
      </div>
      <div v-if="!lockedMode" class="mode-toggle flex-row-center gap-sm wrap">
        <span class="qr-label">周期:</span>
        <button @click="setMode('daily')" :disabled="loading || mode === 'daily'" class="btn-base btn-sm btn-gradient-blue">日线</button>
        <button @click="setMode('minute')" :disabled="loading || mode === 'minute'" class="btn-base btn-sm btn-gradient-teal">分钟线</button>
      </div>
      <div class="mode-toggle flex-row-center gap-sm wrap">
        <span class="qr-label">均线:</span>
        <button
          v-for="period in MA_PERIOD_OPTIONS"
          :key="period"
          @click="setMaPeriod(period)"
          :disabled="loading || maPeriod === period"
          :class="['btn-base', 'btn-sm', period === 5 ? 'btn-gradient-blue' : 'btn-gradient-teal', { active: maPeriod === period }]"
        >MA{{ period }}</button>
      </div>
      <div v-if="mode === 'daily'" class="mode-toggle flex-row-center gap-sm wrap">
        <span class="qr-label">叠加指数:</span>
        <select v-model="overlaySymbol" @change="onOverlayChange" class="overlay-sel">
          <option value="">— 不叠加 —</option>
          <option v-for="p in OVERLAY_INDICES" :key="p.symbol" :value="p.symbol">{{ p.name }}</option>
        </select>
      </div>
      <div v-if="hasSectorPanel" class="mode-toggle flex-row-center gap-sm wrap">
        <span class="qr-label">板块层级:</span>
        <button
          @click="setSectorLevel('L1')"
          :disabled="loading"
          :class="['btn-base', 'btn-xs', 'btn-gradient-blue', { active: sectorLevel === 'L1' }]"
        >申万 L1</button>
        <button
          @click="setSectorLevel('L2')"
          :disabled="loading"
          :class="['btn-base', 'btn-xs', 'btn-gradient-orange', { active: sectorLevel === 'L2' }]"
        >申万 L2</button>
      </div>
      <div class="hint">阳谱(yang_spectrum) 是站上 MA{{ maPeriod }} 的股票占比, 阴谱(yin_spectrum) 是未站上占比</div>
      <div v-if="isRealtimeSpectrumTab" class="realtime-spectrum-notes">
        <p class="realtime-spectrum-notes-title">实时阴阳谱 · 数据与 MA 说明</p>
        <ul class="realtime-spectrum-notes-list">
          <li>曲线与表格为盘中按任务写入的<strong>实时日 K 快照</strong>；横轴时间为 <code>YYYYMMDDHHMM</code>，仅在交易时段内有新点。</li>
          <li>全市场阳谱来自 <code>market_spectrum_realtime_daily</code>；下方板块表来自 <code>realtime_sector_strength</code>，与全市场同一批快照对齐。</li>
          <li><strong>「站上 MA{{ maPeriod }}」</strong>与「阴阳谱」日线逻辑一致：取该股最近 <strong>{{ maPeriod - 1 }} 个交易日</strong>已在 <code>volume_price</code> 落库的<strong>收盘</strong>，加上<strong>当前实时快照收盘价</strong>（每只股票在 <code>volume_price_realtime_latest</code> 中当日一条），构成含当日在内的 {{ maPeriod }} 日均价，再判断现价是否高于该均价；<strong>不会</strong>把当日 <code>volume_price</code> 里可能滞后或重复的同日记录算进这条 MA。</li>
          <li>收盘后若日线入库完成且与最后一笔快照一致，该判断与纯日线阴阳谱收敛一致。</li>
        </ul>
      </div>
    </div>

  <!-- 相关性说明弹窗 -->
  <teleport to="body">
    <div v-if="showCorrHelp" class="corr-help-mask" @click.self="showCorrHelp = false">
      <div class="corr-help-modal">
        <div class="corr-help-header">
          <h4>阳谱 × 指数相关性说明</h4>
          <button class="corr-help-close" @click="showCorrHelp = false">×</button>
        </div>
        <div class="corr-help-body">
          <section>
            <h5>什么是阳谱？</h5>
            <p>阳谱（yang_spectrum）是全市场当日站上均线股票数占总股票数的比例，反映市场内部广度（Breadth）。当前按 MA{{ maPeriod }} 统计，即当日收盘价高于 {{ maPeriod }} 日均线计为“阳”。</p>
          </section>
          <section>
            <h5>两个相关系数的区别</h5>
            <table class="help-table">
              <thead><tr><th></th><th>水平值 r</th><th>日变量 r</th></tr></thead>
              <tbody>
                <tr><td>问的问题</td><td>指数在高位时，阳谱会不会也在高位？</td><td>指数今天涨，阳谱今天会不会也涨？</td></tr>
                <tr><td>体现关系</td><td>长期结构性同步</td><td>短期方向一致性</td></tr>
                <tr><td>计算方法</td><td>阳谱绝对值 vs 指数归一化收盘价 Pearson r</td><td>Δ阳谱（今-昼）vs 指数日对数收盘率 Pearson r</td></tr>
                <tr><td>实战价値</td><td>较低，短期檃盘容易影响</td><td>较高，可用于当日强弱验证</td></tr>
              </tbody>
            </table>
          </section>
          <section>
            <h5>不同指数的相关性差异</h5>
            <p><strong>中证1000（小盘）</strong>的相关性天然高于<strong>沪深50（大盘）</strong>，因为：</p>
            <ul>
              <li>阳谱统计全市场 4000+ 只股票，绕大多数是中小盘，与中证1000成分股公共集合更大</li>
              <li>沪深50 由超大盘蓝筹驱动，走势受机构/外资/政策影响，与全市场情绪关联较弱</li>
            </ul>
          </section>
          <section>
            <h5>实战场景解读</h5>
            <table class="help-table">
              <thead><tr><th>阳谱</th><th>指数</th><th>含义</th></tr></thead>
              <tbody>
                <tr><td>↑ 涨</td><td>↑ 涨</td><td>健康上涨，广度支撑，贺锑效应广泛</td></tr>
                <tr><td>→ 不动/↓ 跌</td><td>↑ 涨</td><td>结构分化，指数虚涨，慎追</td></tr>
                <tr><td>小幅↓</td><td>↓ 跌</td><td>广度韧性，市场底部支撑尚存，可能快见底</td></tr>
                <tr><td>↑ 率先回升</td><td>→ 横盘底部</td><td>内部广度修复先于指数，潜在反弹信号</td></tr>
              </tbody>
            </table>
          </section>
          <section>
            <h5>r 値强弱参考</h5>
            <p>
              <span class="corr-pos-strong">≥ 0.5 强正相关</span>　
              <span class="corr-pos-weak">0.2–0.5 弱正相关</span>　
              <span class="corr-neutral">&lt;0.2 近似无相关</span>　
              <span class="corr-neg-weak">−0.5–0.2 弱负相关</span>　
              <span class="corr-neg-strong">≤ −0.5 强负相关</span>
            </p>
            <p class="help-note">建议选择 90 天以上区间，样本量 N 足够后数值才稳定可靠。</p>
          </section>
        </div>
      </div>
    </div>
  </teleport>

  <!-- 折线图展示：使用 v-show 保持 DOM，避免 ref 在首次更新时不存在 -->
  <div v-if="isRealtimeSpectrumTab" ref="chartRef" class="spectrum-chart" v-show="records.length > 0"></div>

  <section v-if="hasSectorPanel" class="sector-panel">
    <div class="sector-panel-header">
      <div>
        <h4>{{ sectorLevel }} 板块阴阳谱</h4>
        <p>{{ sectorPanelHint }}</p>
      </div>
      <span class="sector-date">{{ sectorLoading ? '板块加载中...' : `最新: ${formatDate(latestSectorDate)}` }}</span>
    </div>
    <div
      v-if="hasSectorPanel && !sectorLoading && latestSectorRows.length > 0"
      class="sector-quick-picker"
    >
      <div class="sector-quick-picker-row">
        <label class="sector-quick-label" for="sector-pick-filter">快速切换</label>
        <input
          id="sector-pick-filter"
          v-model="sectorPickerFilter"
          type="search"
          class="sector-quick-filter"
          placeholder="筛选名称或代码"
          autocomplete="off"
          enterkeyhint="search"
        />
        <select
          class="sector-quick-select"
          :value="selectedSectorCode"
          @change="onSectorPickerChange($event.target.value)"
        >
          <option value="">— 未选（不叠加曲线 / 无贡献股）—</option>
          <option
            v-for="row in sectorPickerSelectRows"
            :key="row.sector_code"
            :value="row.sector_code"
          >
            {{ formatSectorPickerOption(row) }}
          </option>
        </select>
      </div>
      <p v-if="sectorPickerFilter.trim() && filteredSectorPickerRows.length === 0 && sectorPickerSelectRows.length === 0" class="sector-quick-empty text-subtle">
        无匹配板块
      </p>
    </div>
    <div v-if="sectorLoading" class="loading text-subtle">板块阴阳谱加载中...</div>
    <div v-else-if="latestSectorRows.length === 0" class="empty text-subtle">暂无板块阴阳谱数据</div>
    <details v-else class="spectrum-fold spectrum-fold--nested">
      <summary class="spectrum-fold-summary">
        {{ sectorLevel }} 板块阴阳谱明细 · 共 {{ latestSectorRows.length }} 行
        <span class="spectrum-fold-hint">（默认折叠，点击展开）</span>
      </summary>
      <table class="spectrum-table sector-table spectrum-fold-table">
        <thead>
          <tr>
            <th>板块</th>
            <th>阳谱%</th>
            <th>阴谱%</th>
            <th>MA上方/样本</th>
            <th>相对全市场</th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="row in latestSectorRows"
            :key="row.sector_code"
            :class="{ selected: selectedSectorCode === row.sector_code }"
            @click="selectSector(row.sector_code)"
          >
            <td>{{ row.sector_name }}</td>
            <td>{{ toPercent(row.yang_spectrum) }}</td>
            <td>{{ toPercent(row.yin_spectrum) }}</td>
            <td>{{ row.above_ma_count }}/{{ row.total_stocks }}</td>
            <td :class="relativeClass(row.yang_spectrum - latestMarketYang)">
              {{ signedPercent(row.yang_spectrum - latestMarketYang) }}
            </td>
          </tr>
        </tbody>
      </table>
    </details>

    <SectorContributorsPanel
      v-if="selectedSectorCode"
      class="sector-contributors"
      :loading="contributorsLoading"
      :error="contributorsError"
      :payload="contributorsPayload"
      :title="`贡献股拆解 · ${selectedSectorName}`"
      :description="contributorsDescription"
      :top-n="contributorTopN"
      :ma-period="contributorMaPeriod"
      :data-key="selectedSectorContributorsKey"
      loading-text="贡献股加载中..."
      @show-reasoning="showLimitUpReasoning"
    />
  </section>

  <template v-if="isRealtimeSpectrumTab">
  <div v-if="loading" class="loading text-subtle">加载中...</div>
  <div v-else-if="records.length === 0" class="empty text-subtle">暂无数据, 请调整日期范围</div>
  <details v-else class="spectrum-fold">
    <summary class="spectrum-fold-summary">
      全市场实时快照明细 · 共 {{ displayRecords.length }} 条（最新在前）
      <span class="spectrum-fold-hint">（默认折叠，点击展开）</span>
    </summary>
    <table class="spectrum-table spectrum-fold-table">
      <thead>
        <tr>
          <th>时间</th>
          <th>阳谱%</th>
          <th>阴谱%</th>
          <th>上涨股票数</th>
          <th>下跌股票数</th>
          <th>总股票数</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="row in displayRecords" :key="row.trade_date">
          <td>{{ formatDate(row.trade_date) }}</td>
          <td>{{ toPercent(row.yang_spectrum) }}</td>
          <td>{{ toPercent(row.yin_spectrum) }}</td>
          <td>{{ row.aboveCount }}</td>
          <td>{{ row.belowCount }}</td>
          <td>{{ row.total_stocks }}</td>
        </tr>
      </tbody>
    </table>
  </details>
  </template>
  <LimitUpReasoningDialog
    :open="limitUpReasoningOpen"
    :loading="limitUpReasoningLoading"
    :error="limitUpReasoningError"
    :symbol="limitUpReasoningStock?.symbol || ''"
    :stock-name="limitUpReasoningStock?.name || ''"
    :trade-date="limitUpReasoningTradeDate"
    :reasoning="limitUpReasoning"
    :news-context="limitUpReasoningNewsContext"
    @close="closeLimitUpReasoning"
  />
  </div>
</template>

<script setup>
import { ref, watch, onMounted, onBeforeUnmount, nextTick, computed } from 'vue'
import request from '../utils/request'
import SectorContributorsPanel from './SectorContributorsPanel.vue'
import LimitUpReasoningDialog from './LimitUpReasoningDialog.vue'
import { useLimitUpReasoningDialog } from '../composables/useLimitUpReasoningDialog'
// Lazy-load ECharts to reduce initial bundle size
let echarts
import { chartColors } from '../theme/chartTheme.js'

const props = defineProps({
  defaultMode: {
    type: String,
    default: 'daily',
    validator: (value) => ['daily', 'minute'].includes(value),
  },
  lockedMode: {
    type: Boolean,
    default: false,
  },
  title: {
    type: String,
    default: '市场阴阳谱',
  },
})

const OVERLAY_INDICES = [
  { symbol: '000300.SH', name: '沪深300' },
  { symbol: '000905.SH', name: '中证500' },
  { symbol: '000852.SH', name: '中证1000' },
  { symbol: '000016.SH', name: '上证50' },
  { symbol: '000688.SH', name: '科创50' },
  { symbol: '399006.SZ', name: '创业板指' },
  { symbol: '000001.SH', name: '上证指数' },
]
const OVERLAY_MAP = Object.fromEntries(OVERLAY_INDICES.map(p => [p.symbol, p.name]))
const MA_PERIOD_OPTIONS = [5, 30]

const overlaySymbol = ref(props.defaultMode === 'daily' ? '000852.SH' : '')
const overlayData = ref([]) // [{ trade_date, close }]
const showCorrHelp = ref(false)

// --- 相关性计算 ---
function pearson(xs, ys) {
  const n = xs.length
  if (n < 2) return null
  const mx = xs.reduce((a, b) => a + b, 0) / n
  const my = ys.reduce((a, b) => a + b, 0) / n
  let num = 0, sdx = 0, sdy = 0
  for (let i = 0; i < n; i++) {
    const dx = xs[i] - mx, dy = ys[i] - my
    num += dx * dy; sdx += dx * dx; sdy += dy * dy
  }
  const denom = Math.sqrt(sdx * sdy)
  return denom === 0 ? 0 : num / denom
}

const overlayStats = computed(() => {
  if (!overlayData.value.length || !records.value.length || mode.value !== 'daily') return null
  const name = OVERLAY_MAP[overlaySymbol.value] || overlaySymbol.value

  // 对齐共同交易日
  const specMap = Object.fromEntries(records.value.map(r => [r.trade_date, r.yang_spectrum]))
  const idxMap = Object.fromEntries(overlayData.value.map(r => [r.trade_date, r.close]))
  const common = overlayData.value.map(r => r.trade_date).filter(d => specMap[d] != null).sort()
  if (common.length < 5) return null

  const yang = common.map(d => specMap[d])
  const idx  = common.map(d => idxMap[d])

  // 1. 水平值相关：yang_spectrum 和指数归一化收盘价直接 Pearson
  //    归一化消除量级影响，体现“占比高低―指数高低”的长期同步关系
  const base = idx[0] || 1
  const idxNorm = idx.map(v => v / base)
  const corrLevel = pearson(yang, idxNorm)

  // 2. 日变量相关：Δyang_spectrum 对比指数日对数收益率
  //    体现“当日阳谱变化方向―指数涨跌方向”的短期同步度
  const dYang = yang.slice(1).map((v, i) => v - yang[i])
  const dIdx  = idx.slice(1).map((v, i) => Math.log(v / idx[i]))
  const corrChange = pearson(dYang, dIdx)

  return { name, n: common.length, corrLevel: corrLevel ?? 0, corrChange: corrChange ?? 0 }
})

function corrClass(r) {
  if (r >= 0.5) return 'corr-pos-strong'
  if (r >= 0.2) return 'corr-pos-weak'
  if (r <= -0.5) return 'corr-neg-strong'
  if (r <= -0.2) return 'corr-neg-weak'
  return 'corr-neutral'
}

// 日线新版默认拉 400 个自然日，保证“近一年分位”有约 250 个交易日样本；实时页仍用 30 天
const todayDate = new Date()
const defaultRangeDays = props.defaultMode === 'daily' ? 400 : 30
const startDateObj = new Date()
startDateObj.setDate(startDateObj.getDate() - defaultRangeDays)
const today = todayDate.toISOString().slice(0,10)
const startDate = ref(startDateObj.toISOString().slice(0,10))
const endDate = ref(today)
const records = ref([])
const ma30Records = ref([])
const sectorRecords = ref([])
const selectedSectorSeries = ref([])
const sectorLevel = ref('L1')
const selectedSectorCode = ref('')
const sectorLoading = ref(false)
const sectorSeriesLoading = ref(false)
const contributorsPayload = ref(null)
const contributorsLoading = ref(false)
const contributorsError = ref('')
const maPeriod = ref(5)
const contributorMaPeriod = computed(() => maPeriod.value)
const contributorTopN = 40
const contributorsDescription = computed(() => (
  `与上方板块表同一套 MA${contributorMaPeriod.value} 规则：日线为最近 N 根收盘（含当日）的均值；实时为前 N−1 根已收盘日线 + 当前快照价构成当日均线。下列按成交额、涨跌与距均线空间摘录，便于观察板块内部结构。`
))
const selectedSectorContributorsKey = computed(() => (
  `${selectedSectorCode.value}-${String(contributorsPayload.value?.trade_date || contributorsPayload.value?.snapshot_time || '')}`
))
const {
  limitUpReasoningOpen,
  limitUpReasoningLoading,
  limitUpReasoningError,
  limitUpReasoningStock,
  limitUpReasoning,
  limitUpReasoningNewsContext,
  limitUpReasoningTradeDate,
  showLimitUpReasoning,
  closeLimitUpReasoning,
} = useLimitUpReasoningDialog()
const pageTitle = computed(() => props.title)
const displayRecords = computed(() => {
  const rows = records.value.map(r => ({
    ...r,
    aboveCount: r.above_ma5_count ?? r.above_ma_count,
    belowCount: r.below_ma5_count ?? r.below_ma_count,
  }))
  // 实时快照明细：最新快照排最前面（records 本身保持升序供图表使用）
  return isRealtimeSpectrumTab.value ? rows.reverse() : rows
})
const loading = ref(false)
const chartRef = ref(null)
const dailyChartRef = ref(null)
let chartInstance = null
let dailyChartInstance = null
let chartResizeObserver = null
let dailyChartResizeObserver = null
let resizeListenerBound = false


const mode = ref(props.defaultMode)
const chartRange = ref(props.defaultMode === 'daily' && typeof window !== 'undefined' && window.innerWidth < 640 ? 60 : 120)
/** 实时阴阳谱 Tab：lockedMode + 分钟(实时日K) 曲线 */
const isRealtimeSpectrumTab = computed(() => props.lockedMode && mode.value === 'minute')
const hasSectorPanel = computed(() => mode.value === 'daily' || mode.value === 'minute')
const sectorPanelHint = computed(() => (
  mode.value === 'minute'
    ? '表格只取最新实时快照以保证加载速度。点击板块后，再按需叠加该板块的实时区间曲线。'
    : '表格只取最新交易日以保证加载速度。点击板块后，再按需叠加该板块的区间曲线。'
))

const latestSectorDate = computed(() => {
  const dates = sectorRecords.value.map(row => row.trade_date).filter(Boolean).sort()
  return dates.length ? dates[dates.length - 1] : ''
})

const latestMarketYang = computed(() => {
  const row = records.value.find(item => item.trade_date === latestSectorDate.value)
  return row?.yang_spectrum ?? 0
})

const latestSectorRows = computed(() => {
  const date = latestSectorDate.value
  return sectorRecords.value
    .filter(row => row.trade_date === date)
    .slice()
    .sort((a, b) => (b.yang_spectrum ?? 0) - (a.yang_spectrum ?? 0))
})

/** 板块快速切换：筛选关键字（名称 / 代码） */
const sectorPickerFilter = ref('')
const filteredSectorPickerRows = computed(() => {
  const q = sectorPickerFilter.value.trim().toLowerCase()
  const rows = latestSectorRows.value
  if (!q) return rows
  return rows.filter((r) => {
    const name = String(r.sector_name || '').toLowerCase()
    const code = String(r.sector_code || '').toLowerCase()
    return name.includes(q) || code.includes(q)
  })
})
/** 下拉选项：筛选结果；若当前选中行被筛掉则插在列表前，避免 select 显示异常 */
const sectorPickerSelectRows = computed(() => {
  const list = filteredSectorPickerRows.value
  const code = selectedSectorCode.value
  if (!code) return list
  if (list.some((r) => r.sector_code === code)) return list
  const sel = latestSectorRows.value.find((r) => r.sector_code === code)
  return sel ? [sel, ...list] : list
})

function formatSectorPickerOption(row) {
  const y = row?.yang_spectrum
  const yStr = y == null || Number.isNaN(Number(y)) ? '—' : toPercent(Number(y))
  return `${row.sector_name} · 阳谱 ${yStr}`
}

function onSectorPickerChange(raw) {
  const code = (raw || '').trim()
  if (!code) {
    if (selectedSectorCode.value) {
      selectedSectorCode.value = ''
      selectedSectorSeries.value = []
      contributorsPayload.value = null
      contributorsError.value = ''
      updateChart()
    }
    return
  }
  if (selectedSectorCode.value === code) return
  selectSector(code)
}

const selectedSectorRows = computed(() => {
  if (!selectedSectorCode.value) return []
  return selectedSectorSeries.value
    .filter(row => row.sector_code === selectedSectorCode.value)
    .slice()
    .sort((a, b) => String(a.trade_date).localeCompare(String(b.trade_date)))
})

const selectedSectorName = computed(() => {
  const row = sectorRecords.value.find(item => item.sector_code === selectedSectorCode.value)
  return row?.sector_name || ''
})

// --- 日线新版：结论卡 / 2x2 / 图表统计 ---
const dailyMatrixCells = [
  { key: 'healthy', combo: '指数 ↑ · 阳谱 ↑', name: '健康上涨', desc: '多数股票参与，涨得扎实。' },
  { key: 'fake', combo: '指数 ↑ · 阳谱 ↓', name: '虚涨', desc: '少数股撑指数，别把反弹当普涨。' },
  { key: 'resilient', combo: '指数 ↓ · 阳谱 ↑', name: '韧性', desc: '指数在跌，个股没散，可能先修复。' },
  { key: 'ebb', combo: '指数 ↓ · 阳谱 ↓', name: '退潮', desc: '指数和个股一起走弱，先防守。' },
]
const DAILY_MATRIX_NAMES = Object.fromEntries(dailyMatrixCells.map(cell => [cell.key, cell.name]))

function toNum(v) {
  const n = Number(v)
  return Number.isFinite(n) ? n : null
}

function dateKey(v) {
  return String(v || '').replace(/-/g, '').slice(0, 8)
}

function spectrumState(v) {
  const n = toNum(v)
  if (n == null) return '分化'
  return n <= 0.35 ? '退潮' : (n >= 0.55 ? '强势' : '分化')
}

function marketStatusLabel(tradeDate) {
  if (!tradeDate || String(tradeDate).length < 8) return '显示最近交易日'
  const raw = String(tradeDate)
  const latest = new Date(Number(raw.slice(0, 4)), Number(raw.slice(4, 6)) - 1, Number(raw.slice(6, 8)))
  const now = new Date()
  const sameDay = now.getFullYear() === latest.getFullYear()
    && now.getMonth() === latest.getMonth()
    && now.getDate() === latest.getDate()
  if (sameDay) return '今日收盘'
  const week = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'][now.getDay()]
  if (now.getDay() === 0 || now.getDay() === 6) return `${week}休市 · 显示最近交易日`
  return '显示最近交易日'
}

function distSum(dist, keys) {
  if (!dist) return null
  return keys.reduce((sum, key) => sum + Number(dist[key] || 0), 0)
}

const dailyStats = computed(() => {
  if (mode.value !== 'daily' || !records.value.length) return null
  const latest = records.value[records.value.length - 1]
  const prev = records.value.length > 1 ? records.value[records.value.length - 2] : null
  const yang = Number(latest.yang_spectrum)
  const prevYang = prev ? Number(prev.yang_spectrum) : null
  const deltaPp = prevYang == null ? null : (yang - prevYang) * 100
  const yangPct = Number((yang * 100).toFixed(1))
  const prevYangPct = prevYang == null ? null : Number((prevYang * 100).toFixed(1))

  const vals = records.value.slice(-250).map(r => Number(r.yang_spectrum)).filter(Number.isFinite)
  const pctile = vals.length ? Math.round(vals.filter(v => v <= yang).length / vals.length * 100) : null
  const pctileLabel = vals.length >= 200 ? '近一年分位' : '区间分位'

  const ma30Map = Object.fromEntries(
    ma30Records.value.map(r => [dateKey(r.trade_date), toNum(r.yang_spectrum)])
  )
  const ma30LastRow = ma30Records.value.length ? ma30Records.value[ma30Records.value.length - 1] : null
  const ma30 = ma30Map[dateKey(latest.trade_date)] ?? (ma30LastRow ? toNum(ma30LastRow.yang_spectrum) : null)
  const ma30Prev = prev ? ma30Map[dateKey(prev.trade_date)] : null
  const ma30Delta = ma30 != null && ma30Prev != null ? (ma30 - ma30Prev) * 100 : null
  const ma30Pct = ma30 == null ? null : Number((ma30 * 100).toFixed(1))
  const ma30DeltaText = ma30Delta == null
    ? '—'
    : `${ma30Delta >= 0 ? '+' : ''}${ma30Delta.toFixed(1)}pp${ma30 != null && ma30 <= 0.35 ? ' · 也在低位' : ''}`

  const dist = latest.distribution || null
  const limitUp = dist ? Number(dist.limit_up || 0) : null
  const limitDown = dist ? Number(dist.limit_down || 0) : null
  const up = distSum(dist, ['gt_7', 'p5_7', 'p2_5', 'p0_2'])
  const down = distSum(dist, ['m2_0', 'm5_2', 'm7_5', 'lt_m7'])
  const total = Number(latest.total_stocks || 0)
  const above = Number(latest.above_ma_count ?? latest.above_ma5_count ?? 0)

  const idxRows = overlayData.value
    .map(r => ({ d: String(r.trade_date), close: toNum(r.close) }))
    .filter(r => r.d && r.close != null)
    .sort((a, b) => a.d.localeCompare(b.d))
  const idxLast = idxRows.length ? idxRows[idxRows.length - 1] : null
  const idxPrev = idxRows.length > 1 ? idxRows[idxRows.length - 2] : null
  const indexChg = idxLast && idxPrev && idxPrev.close !== 0 ? (idxLast.close / idxPrev.close - 1) * 100 : null
  const indexName = overlaySymbol.value ? (OVERLAY_MAP[overlaySymbol.value] || '叠加指数') : '指数'
  const indexChgText = indexChg == null ? '—' : `${indexChg >= 0 ? '+' : ''}${indexChg.toFixed(2)}%`

  const state = spectrumState(yang)
  const stateKey = state === '退潮' ? 'weak' : (state === '强势' ? 'strong' : 'mixed')
  const stateText = state === '退潮' ? '市场正在全面退潮。' : (state === '强势' ? '广度支撑较强。' : '市场内部在分化。')
  const deltaText = deltaPp == null ? '—' : `${deltaPp >= 0 ? '+' : ''}${deltaPp.toFixed(1)}pp`
  const deltaMagnitudeText = deltaPp == null
    ? '数据不足'
    : (Math.abs(deltaPp) >= 20 ? '剧烈切换' : (Math.abs(deltaPp) >= 5 ? '明显变化' : '小幅变化'))

  let quadrant = ''
  if (indexChg != null && deltaPp != null) {
    const idxDir = indexChg > 0.1 ? 1 : (indexChg < -0.1 ? -1 : 0)
    const specDir = deltaPp > 1 ? 1 : (deltaPp < -1 ? -1 : 0)
    if (idxDir === 1 && specDir === 1) quadrant = 'healthy'
    else if (idxDir === 1 && specDir === -1) quadrant = 'fake'
    else if (idxDir === -1 && specDir === 1) quadrant = 'resilient'
    else if (idxDir === -1 && specDir === -1) quadrant = 'ebb'
  }
  const quadrantSummary = quadrant
    ? `今天：${indexName} ${indexChgText} · 阳谱 ${deltaText}，落在「${DAILY_MATRIX_NAMES[quadrant]}」这一格。`
    : '今天指数与阳谱的方向不明显，先看水平。'
  const divergenceText = quadrant === 'healthy'
    ? '两者同涨，广度在扩散。'
    : quadrant === 'fake'
      ? '指数在涨、阳谱在跌，属于虚涨。'
      : quadrant === 'resilient'
        ? '指数在跌、阳谱在涨，属于韧性。'
        : quadrant === 'ebb'
          ? '两者同跌，退潮得到确认。'
          : '两者方向不明显。'

  const limitDownText = limitDown == null ? '跌停数据未到' : `跌停 ${limitDown} 家`
  const oneLiner = indexChg == null
    ? `阳谱 ${yangPct}%，${limitDownText}。${stateText}`
    : `指数${indexChg >= 0 ? '涨' : '跌'} ${Math.abs(indexChg).toFixed(1)}%，阳谱${prevYangPct == null ? '' : `从 ${prevYangPct}% 到 `}${yangPct}%，${limitDownText}。${stateText}`

  const chartRows = records.value.slice(-chartRange.value)
  const chartSub = chartRows.length
    ? `${formatDate(chartRows[0].trade_date)} → ${formatDate(chartRows[chartRows.length - 1].trade_date)} · 两条阳谱线用同一 0–100% 轴，${overlaySymbol.value ? `${indexName}单独一栏` : '指数未叠加'}`
    : ''

  return {
    dateLabel: formatDate(latest.trade_date),
    marketStatus: marketStatusLabel(latest.trade_date),
    state,
    stateKey,
    stateText,
    yangPct,
    prevYangPct,
    deltaPp,
    deltaText,
    deltaMagnitudeText,
    pctile,
    pctileLabel,
    oneLiner,
    ma30Pct,
    ma30DeltaText,
    above,
    total,
    limitDown,
    limitUp,
    up,
    down,
    indexName,
    indexChg,
    indexChgText,
    quadrant,
    quadrantSummary,
    divergenceText,
    chartSub,
    hasSectorOverlay: Boolean(selectedSectorCode.value && selectedSectorRows.value.length),
    sectorName: selectedSectorName.value,
  }
})

const dailyChartRows = computed(() => {
  const rows = records.value.slice(-chartRange.value)
  if (!rows.length) return []
  const ma30Map = Object.fromEntries(
    ma30Records.value.map(r => [dateKey(r.trade_date), toNum(r.yang_spectrum)])
  )
  const idxMap = Object.fromEntries(
    overlayData.value.map(r => [dateKey(r.trade_date), toNum(r.close)])
  )
  const sectorMap = Object.fromEntries(
    selectedSectorRows.value.map(r => [dateKey(r.trade_date), toNum(r.yang_spectrum)])
  )
  return rows.map((r, i) => {
    const prev = i > 0 ? rows[i - 1] : null
    const idx = idxMap[dateKey(r.trade_date)]
    const prevIdx = prev ? idxMap[dateKey(prev.trade_date)] : null
    const indexChg = idx != null && prevIdx != null && prevIdx !== 0 ? (idx / prevIdx - 1) * 100 : null
    const ma30 = ma30Map[dateKey(r.trade_date)]
    return {
      trade_date: r.trade_date,
      dateLabel: formatDate(r.trade_date),
      yangPct: Number((Number(r.yang_spectrum) * 100).toFixed(2)),
      ma30Pct: ma30 == null ? null : Number((ma30 * 100).toFixed(2)),
      index: idx == null ? null : idx,
      indexChg,
      indexChgText: indexChg == null ? '—' : `${indexChg >= 0 ? '+' : ''}${indexChg.toFixed(2)}%`,
      sectorPct: sectorMap[r.trade_date] == null ? null : Number((sectorMap[r.trade_date] * 100).toFixed(2)),
    }
  })
})

const dailyTableRows = computed(() => {
  const rows = dailyChartRows.value.slice(-20)
  return rows.map(row => ({
    ...row,
    yangPct: row.yangPct.toFixed(1),
    ma30Pct: row.ma30Pct == null ? null : row.ma30Pct.toFixed(1),
    index: row.index == null ? null : row.index,
  }))
})

function setChartRange(n) {
  if (chartRange.value === n) return
  chartRange.value = n
}

function formatDate(ymd) {
  if (!ymd) return ''
  if (typeof ymd !== 'string') ymd = String(ymd)
  if (ymd.includes('-')) return ymd
  const datePart = `${ymd.slice(0,4)}-${ymd.slice(4,6)}-${ymd.slice(6,8)}`
  if (ymd.length > 8) {
    const timePart = `${ymd.slice(8,10)}:${ymd.slice(10,12)}`
    return `${datePart} ${timePart}`
  }
  return datePart
}
function toPercent(v) { return (v * 100).toFixed(2) + '%' }
function signedPercent(v) {
  const n = Number(v || 0)
  return `${n >= 0 ? '+' : ''}${(n * 100).toFixed(2)}%`
}
function relativeClass(v) {
  if (v >= 0.05) return 'relative-strong'
  if (v <= -0.05) return 'relative-weak'
  return 'relative-neutral'
}
function ymd(dateStr) { return dateStr.replace(/-/g,'') }

function buildMinuteRange() {
  const start = ymd(startDate.value) + '0930'
  let endMinute = '1500'
  // During after-hours testing, realtime daily-K snapshots may be written after 15:00.
  // Keep historical ranges capped at 15:00, but allow today's query to include current test snapshots.
  if (endDate.value === today) {
    const now = new Date()
    const hh = String(now.getHours()).padStart(2, '0')
    const mm = String(now.getMinutes()).padStart(2, '0')
    const currentMinute = `${hh}${mm}`
    if (currentMinute > endMinute) {
      endMinute = currentMinute
    }
  }
  const end = ymd(endDate.value) + endMinute
  return { start, end }
}

async function fetchOverlay() {
  if (!overlaySymbol.value || mode.value !== 'daily') {
    overlayData.value = []
    return
  }
  const sd = ymd(startDate.value)
  const ed = ymd(endDate.value)
  try {
    const body = await request({
      method: 'get',
      url: `/kline-series?symbol=${overlaySymbol.value}&start_date=${sd}&end_date=${ed}&limit=2000`,
    })
    overlayData.value = body?.data || []
  } catch (e) {
    console.error('获取叠加指数失败', e)
    overlayData.value = []
  }
}

async function fetchSectorSpectrum() {
  if (!hasSectorPanel.value) {
    sectorRecords.value = []
    selectedSectorSeries.value = []
    selectedSectorCode.value = ''
    return
  }
  const latestDate = records.value[records.value.length - 1]?.trade_date
  if (!latestDate) {
    sectorRecords.value = []
    return
  }
  sectorLoading.value = true
  try {
    const url = mode.value === 'minute'
      ? `/market-spectrum/realtime-sectors?start_time=${latestDate}&end_time=${latestDate}&level=${sectorLevel.value}&ma_period=${maPeriod.value}&limit=120`
      : `/market-spectrum/sectors?start_date=${latestDate}&end_date=${latestDate}&level=${sectorLevel.value}&ma_period=${maPeriod.value}&limit=120`
    const body = await request({ method: 'get', url })
    const arr = Array.isArray(body?.data) ? body.data : []
    arr.sort((a, b) => String(a.trade_date).localeCompare(String(b.trade_date)) || String(a.sector_code).localeCompare(String(b.sector_code)))
    sectorRecords.value = arr
    if (!arr.some(row => row.sector_code === selectedSectorCode.value)) {
      selectedSectorCode.value = ''
      selectedSectorSeries.value = []
    }
  } catch (e) {
    console.error('获取板块阴阳谱失败', e)
    sectorRecords.value = []
    selectedSectorSeries.value = []
    selectedSectorCode.value = ''
  } finally {
    sectorLoading.value = false
    if (selectedSectorCode.value) {
      fetchSectorContributors().catch(err => console.error('贡献股刷新失败', err))
    }
  }
}

async function fetchSectorContributors() {
  if (!selectedSectorCode.value || !hasSectorPanel.value) {
    contributorsPayload.value = null
    return
  }
  const latestDate = records.value[records.value.length - 1]?.trade_date
  if (!latestDate) {
    contributorsPayload.value = null
    return
  }
  contributorsLoading.value = true
  contributorsError.value = ''
  try {
    const code = encodeURIComponent(selectedSectorCode.value)
    const lv = sectorLevel.value
    const mp = contributorMaPeriod.value
    const tn = contributorTopN
    let url
    if (mode.value === 'minute') {
      url = `/market-spectrum/sector-contributors?mode=realtime&level=${lv}&sector_code=${code}&snapshot_time=${latestDate}&ma_period=${mp}&top_n=${tn}`
    } else {
      const td = String(latestDate).replace(/-/g, '').slice(0, 8)
      url = `/market-spectrum/sector-contributors?mode=daily&level=${lv}&sector_code=${code}&trade_date=${td}&ma_period=${mp}&top_n=${tn}`
    }
    const body = await request({ method: 'get', url })
    contributorsPayload.value = body
  } catch (e) {
    console.error('获取板块贡献股失败', e)
    contributorsError.value = e?.response?.data?.detail || e.message || '加载失败'
    contributorsPayload.value = null
  } finally {
    contributorsLoading.value = false
  }
}

async function fetchSelectedSectorSeries(code) {
  if (!code || !hasSectorPanel.value) {
    selectedSectorSeries.value = []
    return
  }
  sectorSeriesLoading.value = true
  try {
    let url
    if (mode.value === 'minute') {
      const { start, end } = buildMinuteRange()
      url = `/market-spectrum/realtime-sectors?start_time=${start}&end_time=${end}&level=${sectorLevel.value}&ma_period=${maPeriod.value}&limit=300&sector_code=${encodeURIComponent(code)}`
    } else {
      const sd = ymd(startDate.value)
      const ed = ymd(endDate.value)
      url = `/market-spectrum/sectors?start_date=${sd}&end_date=${ed}&level=${sectorLevel.value}&ma_period=${maPeriod.value}&limit=300&sector_code=${encodeURIComponent(code)}`
    }
    const body = await request({ method: 'get', url })
    const arr = Array.isArray(body?.data) ? body.data : []
    arr.sort((a, b) => String(a.trade_date).localeCompare(String(b.trade_date)))
    selectedSectorSeries.value = arr
  } catch (e) {
    console.error('获取板块区间曲线失败', e)
    selectedSectorSeries.value = []
  } finally {
    sectorSeriesLoading.value = false
  }
}

function onOverlayChange() {
  if (!overlaySymbol.value) {
    overlayData.value = []
  } else {
    fetchOverlay().then(() => updateChart())
  }
  updateChart()
}

async function fetchSpectrum() {
  if (!startDate.value || !endDate.value) return
  loading.value = true
  try {
    if (mode.value === 'daily') {
      const qs = `start_date=${ymd(startDate.value)}&end_date=${ymd(endDate.value)}`
      const [body5, body30] = await Promise.allSettled([
        request({ method: 'get', url: `/market-spectrum?${qs}&ma_period=5` }),
        request({ method: 'get', url: `/market-spectrum?${qs}&ma_period=30` }),
      ])
      if (body5.status !== 'fulfilled') throw body5.reason
      const arr5 = Array.isArray(body5.value?.data) ? body5.value.data : []
      arr5.sort((a, b) => a.trade_date.localeCompare(b.trade_date))
      records.value = arr5
      const arr30 = body30.status === 'fulfilled' && Array.isArray(body30.value?.data) ? body30.value.data : []
      arr30.sort((a, b) => a.trade_date.localeCompare(b.trade_date))
      ma30Records.value = arr30
    } else {
      const { start, end } = buildMinuteRange()
      const body = await request({
        method: 'get',
        url: `/market-spectrum-minute?start_time=${start}&end_time=${end}&ma_period=${maPeriod.value}`,
      })
      const arr = Array.isArray(body?.data) ? body.data : []
      arr.sort((a, b) => a.trade_date.localeCompare(b.trade_date))
      records.value = arr
      ma30Records.value = []
    }
    await fetchOverlay()
    await nextTick() // 确保图表容器已渲染
    updateChart()
    fetchSectorSpectrum().then(() => {
      updateChart()
      if (selectedSectorCode.value) {
        return fetchSectorContributors()
      }
    })
  } catch (e) {
    console.error('获取阴阳谱失败', e)
    records.value = []
    ma30Records.value = []
    await nextTick()
    updateChart()
  } finally {
    loading.value = false
  }
}

function refreshCurrent() {
  if (!startDate.value || !endDate.value) return
  fetchSpectrum().catch(err => console.error('刷新失败', err))
}

function setQuickRange(days) {
  const end = new Date()
  const start = new Date()
  start.setDate(end.getDate() - days + 1) // 包含今天在内的最近 N 天
  startDate.value = start.toISOString().slice(0,10)
  endDate.value = end.toISOString().slice(0,10)
  refreshCurrent()
}

function setMode(m) {
  if (mode.value === m) return
  if (props.lockedMode) return
  mode.value = m
  // 切换模式后自动刷新当前选择区间
  refreshCurrent()
}

function setMaPeriod(period) {
  const next = Number(period)
  if (!MA_PERIOD_OPTIONS.includes(next) || maPeriod.value === next) return
  maPeriod.value = next
  refreshCurrent()
}

function setSectorLevel(level) {
  if (sectorLevel.value === level) return
  sectorLevel.value = level
  sectorPickerFilter.value = ''
  selectedSectorCode.value = ''
  selectedSectorSeries.value = []
  fetchSectorSpectrum().then(() => updateChart())
}

function selectSector(code) {
  if (selectedSectorCode.value === code) {
    selectedSectorCode.value = ''
    selectedSectorSeries.value = []
    contributorsPayload.value = null
    contributorsError.value = ''
    updateChart()
    return
  }
  selectedSectorCode.value = code
  contributorsPayload.value = null
  contributorsError.value = ''
  fetchSelectedSectorSeries(code).then(() => {
    updateChart()
    return fetchSectorContributors()
  })
}

async function updateChart() {
  if (isRealtimeSpectrumTab.value) {
    await updateRealtimeChart()
  } else {
    await updateDailyChart()
  }
}

async function updateRealtimeChart() {
  // records drive `v-show` on the chart div; wait for that DOM update so
  // echarts.init does not measure a display:none container as 0 width.
  await nextTick()
  if (!chartRef.value) return
  if (!chartInstance) {
    if (!echarts) {
      const mod = await import('echarts')
      echarts = mod.default || mod
    }
    // HMR / remount can leave an old ECharts instance on this DOM node;
    // echarts.init would reuse it and keep its stale canvas width.
    const existingChart = echarts.getInstanceByDom(chartRef.value)
    if (existingChart) existingChart.dispose()
    if (chartResizeObserver) {
      chartResizeObserver.disconnect()
      chartResizeObserver = null
    }
    chartInstance = echarts.init(chartRef.value)
    bindResizeListener()
    // The sidebar / page padding can change the chart container width
    // without a window resize. Keep the canvas in sync.
    if (typeof ResizeObserver !== 'undefined') {
      chartResizeObserver = new ResizeObserver(() => {
        if (chartInstance) chartInstance.resize()
      })
      chartResizeObserver.observe(chartRef.value)
    }
  }
  if (!records.value || records.value.length === 0) {
    chartInstance.clear()
    return
  }
  const dates = records.value.map(r => formatDate(r.trade_date))
  const yangVals = records.value.map(r => r.yang_spectrum)
  const yinVals = records.value.map(r => r.yin_spectrum)
  const selectedSectorMap = Object.fromEntries(
    selectedSectorRows.value.map(row => [formatDate(row.trade_date), row.yang_spectrum])
  )
  const selectedSectorVals = dates.map(d => selectedSectorMap[d] ?? null)
  const hasSectorOverlay = hasSectorPanel.value && selectedSectorCode.value && selectedSectorRows.value.length > 0

  // 叠加指数：将指数收盘价对齐到阴阳谱的日期轴
  const hasOverlay = overlayData.value.length > 0 && mode.value === 'daily'
  const overlayName = OVERLAY_MAP[overlaySymbol.value] || overlaySymbol.value
  let overlayVals = []
  if (hasOverlay) {
    const closeMap = Object.fromEntries(
      overlayData.value.map(r => [formatDate(r.trade_date), r.close])
    )
    overlayVals = dates.map(d => closeMap[d] ?? null)
  }

  const legendData = ['阳谱', '阴谱']
  if (hasSectorOverlay) legendData.push(selectedSectorName.value)
  if (sectorSeriesLoading.value) legendData.push('板块曲线加载中')
  if (hasOverlay) legendData.push(overlayName)

  const yAxisArr = [
    {
      type: 'value',
      min: 0,
      max: 1,
      axisLabel: { formatter: v => (v * 100).toFixed(0) + '%' },
      splitLine: { lineStyle: { color: chartColors.gridLine } }
    }
  ]
  if (hasOverlay) {
    yAxisArr.push({
      type: 'value',
      scale: true,
      axisLabel: { fontSize: 11, color: '#7b5ea7' },
      splitLine: { show: false },
      axisLine: { lineStyle: { color: '#7b5ea7' } }
    })
  }

  const seriesArr = [
    {
      name: '阳谱',
      type: 'line',
      smooth: true,
      yAxisIndex: 0,
      data: yangVals,
      lineStyle: { width: 2, color: chartColors.yangLine },
      areaStyle: { opacity: 0.15, color: chartColors.yangArea },
      markLine: {
        silent: true,
        symbol: 'none',
        lineStyle: { type: 'dashed', color: chartColors.thresholdLine },
        data: [
          { yAxis: 0.35, name: '退潮线 35%' },
          { yAxis: 0.55, name: '强势线 55%' }
        ],
        label: { formatter: ({ value }) => (value * 100) + '%', position: 'end' }
      }
    },
    {
      name: '阴谱',
      type: 'line',
      smooth: true,
      yAxisIndex: 0,
      data: yinVals,
      lineStyle: { width: 2, color: chartColors.yinLine },
      areaStyle: { opacity: 0.10, color: chartColors.yinArea }
    }
  ]
  if (hasSectorOverlay) {
    seriesArr.push({
      name: selectedSectorName.value,
      type: 'line',
      smooth: true,
      yAxisIndex: 0,
      data: selectedSectorVals,
      connectNulls: false,
      lineStyle: { width: 2, color: '#f59e0b' },
      areaStyle: { opacity: 0.08, color: '#f59e0b' },
    })
  }
  if (hasOverlay) {
    seriesArr.push({
      name: overlayName,
      type: 'line',
      smooth: false,
      symbol: 'none',
      yAxisIndex: 1,
      data: overlayVals,
      connectNulls: false,
      lineStyle: { width: 1.5, color: '#7b5ea7' },
      color: '#7b5ea7',
    })
  }

  const option = {
    backgroundColor: '#ffffff',
    tooltip: {
      trigger: 'axis',
      formatter: (params) => {
        let s = `<b>${params[0]?.axisValue}</b><br/>`
        for (const p of params) {
          if (p.value == null) continue
          const isSpectrum = p.seriesName === '阳谱' || p.seriesName === '阴谱' || p.seriesName === selectedSectorName.value
          const val = isSpectrum ? (p.value * 100).toFixed(2) + '%' : p.value.toFixed(2)
          s += `${p.marker}${p.seriesName}: ${val}<br/>`
        }
        return s
      }
    },
    legend: { data: legendData },
    grid: { left: '6%', right: hasOverlay ? '7%' : '4%', top: 50, bottom: 70 },
    xAxis: {
      type: 'category',
      data: dates,
      boundaryGap: false,
      axisLabel: { rotate: dates.length > 14 ? 45 : 0 }
    },
    yAxis: yAxisArr,
    dataZoom: [
      { type: 'slider', start: 0, end: 100, height: 18, bottom: 40 },
      { type: 'inside' }
    ],
    series: seriesArr
  }
  chartInstance.setOption(option, true)
  requestAnimationFrame(() => {
    if (chartInstance) chartInstance.resize()
  })
}

async function updateDailyChart() {
  await nextTick()
  if (!dailyChartRef.value) return
  if (!dailyChartInstance) {
    if (!echarts) {
      const mod = await import('echarts')
      echarts = mod.default || mod
    }
    const existing = echarts.getInstanceByDom(dailyChartRef.value)
    if (existing) existing.dispose()
    if (dailyChartResizeObserver) {
      dailyChartResizeObserver.disconnect()
      dailyChartResizeObserver = null
    }
    dailyChartInstance = echarts.init(dailyChartRef.value)
    bindResizeListener()
    if (typeof ResizeObserver !== 'undefined') {
      dailyChartResizeObserver = new ResizeObserver(() => {
        if (dailyChartInstance) dailyChartInstance.resize()
      })
      dailyChartResizeObserver.observe(dailyChartRef.value)
    }
  }

  const rows = dailyChartRows.value
  if (!rows.length) {
    dailyChartInstance.clear()
    return
  }

  const dates = rows.map(r => r.dateLabel)
  const ma5 = rows.map(r => r.yangPct)
  const ma30 = rows.map(r => r.ma30Pct)
  const idx = rows.map(r => r.index)
  const sector = rows.map(r => r.sectorPct)
  const last = rows[rows.length - 1]
  const hasIndex = idx.some(v => v != null)
  const hasSector = Boolean(dailyStats.value?.hasSectorOverlay && sector.some(v => v != null))
  const indexName = dailyStats.value?.indexName || '叠加指数'
  const sectorName = dailyStats.value?.sectorName || '板块'
  const narrow = typeof window !== 'undefined' && window.innerWidth < 640

  const idxValues = idx.filter(v => v != null)
  const idxMin = hasIndex ? Math.floor(Math.min(...idxValues) / 1000) * 1000 : 0
  const idxMax = hasIndex ? Math.max(Math.ceil(Math.max(...idxValues) / 1000) * 1000, idxMin + 1000) : 1
  let maxIdx = 0
  let minIdx = 0
  rows.forEach((row, i) => {
    if (row.yangPct > rows[maxIdx].yangPct) maxIdx = i
    if (row.yangPct < rows[minIdx].yangPct) minIdx = i
  })

  const yAxis = [
    {
      type: 'value', min: 0, max: 100, interval: 25, gridIndex: 0,
      axisLabel: { formatter: '{value}%', color: '#64748b', fontSize: 10 },
      splitLine: { lineStyle: { color: '#e2e8f0' } },
      axisLine: { show: false }, axisTick: { show: false },
    },
    hasIndex
      ? {
          type: 'value', min: idxMin, max: idxMax, interval: 1000, gridIndex: 1,
          axisLabel: { formatter: v => (v / 1000).toFixed(1) + 'k', color: '#64748b', fontSize: 10 },
          splitLine: { lineStyle: { color: '#eef2f7' } },
          axisLine: { show: false }, axisTick: { show: false },
        }
      : {
          type: 'value', min: 0, max: 1, gridIndex: 1,
          axisLabel: { show: false }, splitLine: { show: false },
          axisLine: { show: false }, axisTick: { show: false },
        },
  ]

  const series = [
    {
      name: 'MA5 阳谱', type: 'line', data: ma5, xAxisIndex: 0, yAxisIndex: 0,
      showSymbol: false, smooth: false, z: 4,
      lineStyle: { width: 2.6, color: '#c27803' },
      areaStyle: { color: 'rgba(194,120,3,.07)' },
      endLabel: {
        show: true, distance: 6, color: '#c27803', fontWeight: 700, fontSize: 11,
        formatter: () => `MA5 ${last.yangPct.toFixed(1)}%`,
      },
      markLine: {
        silent: true, symbol: 'none',
        lineStyle: { type: 'dashed', color: '#94a3b8', width: 1 },
        label: { show: !narrow, color: '#64748b', fontSize: 9.5, position: 'insideEndTop' },
        data: [
          { yAxis: 35, label: { formatter: '退潮线 35%' } },
          { yAxis: 55, label: { formatter: '强势线 55%' } },
        ],
      },
      markArea: {
        silent: true,
        data: [
          [{ yAxis: 0, itemStyle: { color: 'rgba(220,38,38,.045)' } }, { yAxis: 35 }],
          [{ yAxis: 35, itemStyle: { color: 'rgba(180,83,9,.035)' } }, { yAxis: 55 }],
          [{ yAxis: 55, itemStyle: { color: 'rgba(21,128,61,.035)' } }, { yAxis: 100 }],
        ],
      },
      markPoint: {
        symbol: 'circle', symbolSize: 6,
        itemStyle: { color: '#c27803' },
        label: { show: false },
        data: [
          {
            coord: [maxIdx, rows[maxIdx].yangPct],
            label: { show: true, position: 'left', formatter: rows[maxIdx].yangPct.toFixed(1) + '%', color: '#92400e', fontSize: 9.5, fontWeight: 600 },
          },
          {
            coord: [minIdx, rows[minIdx].yangPct],
            label: { show: true, position: 'bottom', formatter: rows[minIdx].yangPct.toFixed(1) + '%', color: '#64748b', fontSize: 9.5, fontWeight: 600 },
          },
          { coord: [dates.length - 1, last.yangPct] },
        ],
      },
    },
    {
      name: 'MA30 阳谱', type: 'line', data: ma30, xAxisIndex: 0, yAxisIndex: 0,
      showSymbol: false, smooth: false, z: 3,
      lineStyle: { width: 1.5, color: '#64748b', type: 'dashed' },
      endLabel: {
        show: true, distance: 6, color: '#64748b', fontWeight: 600, fontSize: 10,
        formatter: () => (last.ma30Pct == null ? 'MA30 —' : `MA30 ${last.ma30Pct.toFixed(1)}%`),
      },
    },
  ]

  if (hasSector) {
    series.push({
      name: sectorName, type: 'line', data: sector, xAxisIndex: 0, yAxisIndex: 0,
      showSymbol: false, smooth: false, connectNulls: false, z: 2,
      lineStyle: { width: 1.5, color: '#0d9488' },
      areaStyle: { color: 'rgba(13,148,136,.07)' },
    })
  }
  if (hasIndex) {
    series.push({
      name: indexName, type: 'line', data: idx, xAxisIndex: 1, yAxisIndex: 1,
      showSymbol: false, smooth: false, connectNulls: false, z: 3,
      lineStyle: { width: 1.8, color: '#7b5ea7' },
      areaStyle: { color: 'rgba(123,94,167,.09)' },
      endLabel: {
        show: true, distance: 6, color: '#7b5ea7', fontWeight: 700, fontSize: 10.5,
        formatter: () => (last.index == null ? '' : last.index.toLocaleString()),
      },
    })
  }

  const option = {
    animation: false,
    backgroundColor: 'transparent',
    textStyle: { fontFamily: '"Noto Sans SC", system-ui, sans-serif' },
    axisPointer: {
      link: [{ xAxisIndex: 'all' }],
      label: { backgroundColor: '#172033', borderWidth: 0, color: '#fff', fontSize: 11 },
    },
    tooltip: {
      trigger: 'axis',
      backgroundColor: 'rgba(15,15,35,.95)',
      borderWidth: 0,
      padding: [10, 12],
      textStyle: { color: '#e6e6fa', fontSize: 12 },
      extraCssText: 'border-radius:10px;box-shadow:0 8px 24px rgba(0,0,0,.22);',
      formatter: params => {
        const i = params[0]?.dataIndex
        if (i == null) return ''
        const row = rows[i]
        const parts = [
          `<b>${row.dateLabel}</b><br/>`,
          `MA5 阳谱：<b>${row.yangPct.toFixed(1)}%</b> · ${spectrumState(row.yangPct / 100)}<br/>`,
          `MA30 阳谱：${row.ma30Pct == null ? '—' : row.ma30Pct.toFixed(1) + '%'}<br/>`,
        ]
        if (hasIndex) {
          parts.push(`${indexName}：${row.index == null ? '—' : row.index.toLocaleString()}（${row.indexChgText}）<br/>`)
        }
        if (hasSector) {
          parts.push(`${sectorName}：${row.sectorPct == null ? '—' : row.sectorPct.toFixed(1) + '%'}`)
        }
        return parts.join('')
      },
    },
    grid: [
      { left: 50, right: 70, top: 24, height: '50%' },
      { left: 50, right: 70, top: '65%', height: '23%' },
    ],
    xAxis: [
      {
        type: 'category', data: dates, boundaryGap: false, gridIndex: 0,
        axisLabel: { show: false }, axisLine: { lineStyle: { color: '#cbd5e1' } },
        axisTick: { show: false }, splitLine: { show: false },
      },
      {
        type: 'category', data: dates, boundaryGap: false, gridIndex: 1,
        axisLabel: { color: '#64748b', fontSize: 10, interval: 'auto', hideOverlap: true, showMaxLabel: true, showMinLabel: true, margin: 10 },
        axisLine: { lineStyle: { color: '#cbd5e1' } }, axisTick: { show: false }, splitLine: { show: false },
      },
    ],
    yAxis,
    graphic: hasIndex ? [] : [{
      type: 'text', left: 'center', top: '78%',
      style: { text: '未叠加指数', fill: '#94a3b8', fontSize: 12 },
    }],
    series,
  }

  dailyChartInstance.setOption(option, true)
  requestAnimationFrame(() => {
    if (dailyChartInstance) dailyChartInstance.resize()
  })
}

function bindResizeListener() {
  if (resizeListenerBound || typeof window === 'undefined') return
  window.addEventListener('resize', handleResize)
  resizeListenerBound = true
}

function handleResize() {
  if (chartInstance) chartInstance.resize()
  if (dailyChartInstance) dailyChartInstance.resize()
}

watch([records, ma30Records, overlayData, selectedSectorRows, chartRange], () => {
  updateChart()
}, { deep: true })

onMounted(() => {
  // 首次自动加载默认区间数据
  fetchSpectrum().catch(err => console.error('首次加载失败', err))
})

onBeforeUnmount(() => {
  if (chartResizeObserver) {
    chartResizeObserver.disconnect()
    chartResizeObserver = null
  }
  if (dailyChartResizeObserver) {
    dailyChartResizeObserver.disconnect()
    dailyChartResizeObserver = null
  }
  if (resizeListenerBound && typeof window !== 'undefined') {
    window.removeEventListener('resize', handleResize)
    resizeListenerBound = false
  }
  if (chartInstance) {
    chartInstance.dispose()
    chartInstance = null
  }
  if (dailyChartInstance) {
    dailyChartInstance.dispose()
    dailyChartInstance = null
  }
})
</script>

<style scoped>
.market-spectrum-page {
  width: 100%;
  max-width: none;
  box-sizing: border-box;
  background: var(--surface-bg);
  padding:16px;
  border-radius:8px;
}
.page-title { margin:0 0 16px; font-size:20px; }
.controls { margin-bottom:12px; display:flex; flex-direction:column; gap:8px; }
.date-range { display:flex; align-items:center; gap:8px; flex-wrap:wrap; }
.date-range input { padding:6px 8px; border:1px solid #ccc; border-radius:4px; }
/* buttons now use global utilities; keep disabled override */
.date-range button:disabled { opacity:.55; cursor:not-allowed; }
.quick-range { margin-top:4px; }
.mode-toggle { margin-top:4px; }
.overlay-sel { padding:4px 8px; border:1px solid #ccc; border-radius:4px; font-size:13px; }
.hint { font-size:12px; color:#666; }
.mode-toggle .btn-xs { padding:2px 6px; font-size:11px; }
.mode-toggle .btn-base.active {
  box-shadow: 0 0 0 2px rgba(37, 99, 235, .35);
  filter: saturate(1.15);
}
.loading, .empty { padding:20px; text-align:center; color:#555; }
.spectrum-chart { width:100%; height:320px; margin-bottom:16px; border:1px solid #e2e8f0; border-radius:6px; }
.spectrum-table { width:100%; border-collapse:collapse; }
.spectrum-table th, .spectrum-table td { border:1px solid #e2e8f0; padding:6px 8px; font-size:13px; text-align:center; }
.spectrum-table th { background:#f1f5f9; }
.spectrum-fold { margin:0 0 16px; border:1px solid #e2e8f0; border-radius:8px; overflow:hidden; background:#fff; }
.spectrum-fold-summary { padding:10px 14px; cursor:pointer; background:#f8fafc; font-size:13px; font-weight:600; color:#334155; border-bottom:1px solid #e2e8f0; list-style:none; user-select:none; }
.spectrum-fold-summary::-webkit-details-marker { display:none; }
.spectrum-fold-summary::marker { content:''; }
.spectrum-fold-hint { font-weight:400; color:#64748b; font-size:12px; margin-left:6px; }
.spectrum-fold:not([open]) .spectrum-fold-summary { border-bottom:none; }
.spectrum-fold-table { margin:0; }
.spectrum-fold--nested { margin:0; border:none; border-radius:0; background:transparent; overflow:visible; }
.sector-panel { margin:0 0 16px; border:1px solid #e2e8f0; border-radius:8px; overflow:hidden; }
.sector-panel-header { display:flex; align-items:center; justify-content:space-between; gap:12px; padding:12px 14px; background:#f8fafc; border-bottom:1px solid #e2e8f0; }
.sector-quick-picker { padding:10px 14px; background:#fff; border-bottom:1px solid #e2e8f0; }
.sector-quick-picker-row { display:flex; flex-wrap:wrap; align-items:center; gap:8px 10px; }
.sector-quick-label { font-size:12px; font-weight:600; color:#475569; white-space:nowrap; }
.sector-quick-filter { flex:1 1 140px; min-width:120px; max-width:100%; padding:6px 10px; border:1px solid #cbd5e1; border-radius:6px; font-size:13px; }
.sector-quick-select { flex:2 1 200px; min-width:160px; max-width:100%; padding:6px 8px; border:1px solid #cbd5e1; border-radius:6px; font-size:13px; background:#fff; color:#334155; }
.sector-quick-empty { margin:6px 0 0; font-size:12px; }
.sector-panel-header h4 { margin:0 0 4px; font-size:15px; }
.sector-panel-header p { margin:0; font-size:12px; color:#64748b; }
.sector-date { font-size:12px; color:#64748b; white-space:nowrap; }
.sector-table { margin:0; }
.sector-table tbody tr { cursor:pointer; }
.sector-table tbody tr:hover { background:#fff7ed; }
.sector-table tbody tr.selected { background:#ffedd5; }
.relative-strong { color:#dc2626; font-weight:700; }
.relative-weak { color:#2563eb; font-weight:700; }
.relative-neutral { color:#64748b; }
.overlay-stats { display:flex; flex-wrap:wrap; align-items:center; gap:10px; padding:8px 12px; background:#f8fafc; border-radius:6px; margin-bottom:10px; font-size:13px; }
.ostat-label { color:#555; }
.ostat-val { font-weight:600; display:flex; align-items:center; gap:4px; }
.ostat-hint { font-size:11px; font-weight:400; color:#999; }
.ostat-sep { color:#ccc; }
.ostat-n { color:#aaa; font-size:12px; margin-left:4px; }
.corr-pos-strong { color:#c62828; }
.corr-pos-weak   { color:#e57373; }
.corr-neg-strong { color:#1565c0; }
.corr-neg-weak   { color:#64b5f6; }
.corr-neutral    { color:#888; }
.corr-help-btn { margin-left:4px; width:18px; height:18px; border-radius:50%; border:1px solid #aaa; background:#f0f0f0; color:#555; font-size:11px; font-weight:700; cursor:pointer; line-height:1; padding:0; flex-shrink:0; }
.corr-help-btn:hover { background:#ddd; }
.corr-help-mask { position:fixed; inset:0; background:rgba(0,0,0,0.45); z-index:9999; display:flex; align-items:center; justify-content:center; }
.corr-help-modal { background:#fff; border-radius:10px; width:min(680px,92vw); max-height:80vh; overflow-y:auto; box-shadow:0 8px 32px rgba(0,0,0,0.18); display:flex; flex-direction:column; }
.corr-help-header { display:flex; align-items:center; justify-content:space-between; padding:16px 20px 12px; border-bottom:1px solid #e2e8f0; position:sticky; top:0; background:#fff; z-index:1; }
.corr-help-header h4 { margin:0; font-size:16px; }
.corr-help-close { background:none; border:none; font-size:20px; cursor:pointer; color:#666; line-height:1; padding:0 4px; }
.corr-help-close:hover { color:#333; }
.corr-help-body { padding:16px 20px; display:flex; flex-direction:column; gap:16px; font-size:13px; line-height:1.7; }
.corr-help-body section h5 { margin:0 0 8px; font-size:14px; color:#333; border-left:3px solid #7b5ea7; padding-left:8px; }
.corr-help-body section p { margin:0 0 6px; color:#444; }
.corr-help-body section ul { margin:4px 0 0 16px; padding:0; color:#444; }
.corr-help-body section ul li { margin-bottom:4px; }
.help-table { width:100%; border-collapse:collapse; font-size:12px; }
.help-table th, .help-table td { border:1px solid #e2e8f0; padding:5px 8px; text-align:left; }
.help-table th { background:#f8fafc; font-weight:600; }
.help-note { font-size:11px; color:#999; margin-top:6px !important; }
.sector-contributors { margin-top:14px; padding:12px 14px; background:#fafafa; border-top:1px solid #e2e8f0; }

/* --- 日线新版：结论先行 --- */
.sd-hero { max-width:1180px; margin:0 auto; }
.sd-hero-head { display:grid; grid-template-columns:minmax(0,1fr) auto; gap:24px; align-items:start; }
.sd-hero-copy { min-width:0; }
.sd-eyebrow { font-size:12px; font-weight:700; color:#8a2be2; letter-spacing:.09em; margin:0; }
.sd-question { margin:8px 0 10px; font-size:clamp(26px,3.4vw,38px); line-height:1.28; letter-spacing:-.02em; text-wrap:balance; color:var(--text-primary); }
.sd-sub { margin:0; font-size:14px; line-height:1.75; color:var(--text-muted); max-width:700px; }
.sd-nowrap { white-space:nowrap; }
.sd-hero-actions { display:flex; flex-direction:column; gap:10px; align-items:flex-end; }
.sd-segmented { display:inline-flex; background:#f1f5f9; border:1px solid #e2e8f0; border-radius:11px; padding:3px; }
.sd-segmented button { appearance:none; border:0; background:transparent; color:#64748b; font-family:inherit; font-size:12px; font-weight:600; padding:7px 12px; border-radius:8px; cursor:pointer; }
.sd-segmented button.active { background:#fff; color:#172033; box-shadow:0 1px 4px rgba(15,23,42,.10); }
.sd-segmented button:focus-visible { outline:2px solid #8a2be2; outline-offset:2px; }
.sd-verdict {
  margin-top:22px; display:grid; grid-template-columns:minmax(0,1.55fr) minmax(0,1fr); gap:26px;
  padding:22px 24px; border-radius:18px; background:linear-gradient(135deg,#fff 0%,#fbfaff 100%);
  border:1px solid #e4e0f5; border-left:4px solid var(--sd-accent); box-shadow:0 8px 26px rgba(15,23,42,.06);
}
.sd-verdict--weak { --sd-accent:#dc2626; --sd-accent-soft:#fef2f2; --sd-accent-line:#fecaca; }
.sd-verdict--mixed { --sd-accent:#b45309; --sd-accent-soft:#fffbeb; --sd-accent-line:#fde68a; }
.sd-verdict--strong { --sd-accent:#15803d; --sd-accent-soft:#f0fdf4; --sd-accent-line:#bbf7d0; }
.sd-verdict-top { display:flex; align-items:center; gap:10px; flex-wrap:wrap; }
.sd-state-pill {
  display:inline-flex; align-items:center; gap:6px; padding:5px 12px; border-radius:999px;
  font-size:13px; font-weight:800; color:var(--sd-accent); background:var(--sd-accent-soft); border:1px solid var(--sd-accent-line);
}
.sd-state-pill::before { content:""; width:7px; height:7px; border-radius:50%; background:var(--sd-accent); }
.sd-verdict-date { font-size:11px; color:#64748b; }
.sd-big-row { display:flex; align-items:baseline; gap:12px; flex-wrap:wrap; margin-top:16px; }
.sd-big-number { font-family:"IBM Plex Mono", ui-monospace, monospace; font-size:clamp(46px,6vw,74px); font-weight:600; letter-spacing:-.055em; line-height:.95; color:var(--sd-accent); }
.sd-unit { font-size:22px; font-weight:500; color:#64748b; margin-left:2px; }
.sd-big-label { font-size:13px; font-weight:600; color:#64748b; padding-bottom:4px; }
.sd-delta-row { display:flex; align-items:center; gap:9px; flex-wrap:wrap; margin-top:12px; font-size:12px; color:#64748b; }
.sd-delta { padding:3px 8px; border-radius:6px; font-family:"IBM Plex Mono", monospace; font-weight:600; font-size:12px; }
.sd-delta--up { color:#15803d; background:#f0fdf4; }
.sd-delta--down { color:#dc2626; background:#fef2f2; }
.sd-delta-note { font-size:11px; }
.sd-dot { width:3px; height:3px; border-radius:50%; background:#cbd5e1; }
.sd-percentile b { color:#172033; font-family:"IBM Plex Mono", monospace; font-weight:600; }
.sd-one-liner { margin:16px 0 0; padding-left:13px; border-left:3px solid #8a2be2; font-size:15px; line-height:1.78; color:#172033; max-width:640px; }
.sd-position { margin-top:19px; max-width:640px; }
.sd-position-head { display:flex; justify-content:space-between; font-size:10px; color:#64748b; margin-bottom:6px; }
.sd-track { position:relative; height:9px; border-radius:7px; background:linear-gradient(90deg,#fecaca 0 35%,#fde68a 35% 55%,#bbf7d0 55% 100%); }
.sd-marker { position:absolute; top:-6px; width:2px; height:21px; background:#172033; border-radius:2px; transform:translateX(-50%); }
.sd-marker::after { content:""; position:absolute; top:-5px; left:50%; transform:translateX(-50%); width:7px; height:7px; border-radius:50%; background:#172033; }
.sd-marker-label { position:absolute; bottom:20px; left:50%; transform:translateX(-50%); font-family:"IBM Plex Mono", monospace; font-size:10px; font-weight:600; color:#172033; background:#fff; border:1px solid #e2e8f0; border-radius:5px; padding:2px 5px; white-space:nowrap; }
.sd-pos-legend { display:flex; margin-top:7px; font-size:10px; color:#64748b; }
.sd-pos-legend span:nth-child(1) { flex:35; }
.sd-pos-legend span:nth-child(2) { flex:20; }
.sd-pos-legend span:nth-child(3) { flex:45; }
.sd-verdict-side { border-left:1px dashed #e2e8f0; padding-left:24px; display:flex; flex-direction:column; justify-content:center; }
.sd-stat-row { display:grid; grid-template-columns:minmax(0,1fr) auto; gap:8px 12px; align-items:baseline; padding:12px 0; border-top:1px solid #eef2f7; }
.sd-stat-row:first-child { border-top:0; padding-top:0; }
.sd-stat-row:last-child { padding-bottom:0; }
.sd-stat-label { font-size:11px; color:#64748b; }
.sd-stat-value { font-family:"IBM Plex Mono", monospace; font-size:19px; font-weight:600; color:#172033; text-align:right; }
.sd-stat-small { grid-column:2; font-size:10px; color:#64748b; text-align:right; margin-top:-6px; }
.sd-insight-grid { display:grid; grid-template-columns:minmax(0,1.12fr) minmax(0,1fr); gap:16px; margin-top:16px; }
.sd-card { background:#fff; border:1px solid #e2e8f0; border-radius:14px; padding:18px 20px; box-shadow:0 3px 12px rgba(15,23,42,.04); min-width:0; }
.sd-card-eyebrow { font-size:10px; font-weight:700; color:#8a2be2; letter-spacing:.08em; margin:0; }
.sd-card-title { font-size:17px; line-height:1.4; margin:5px 0 4px; color:#172033; }
.sd-card-sub { font-size:11px; line-height:1.6; color:#64748b; margin:0 0 12px; }
.sd-matrix { display:grid; grid-template-columns:1fr 1fr; gap:8px; }
.sd-matrix-cell { position:relative; border:1px solid #e2e8f0; border-radius:10px; padding:10px 12px 11px; background:#fbfcfe; }
.sd-matrix-cell.current { border-color:#8a2be2; background:#f6f1fd; box-shadow:0 0 0 1px rgba(138,43,226,.12); }
.sd-today-tag { position:absolute; top:8px; right:8px; font-size:9px; font-weight:700; color:#8a2be2; background:#fff; border:1px solid #dccbf5; border-radius:999px; padding:2px 6px; }
.sd-combo { font-size:9px; color:#64748b; letter-spacing:.02em; font-family:"IBM Plex Mono", monospace; }
.sd-matrix-name { font-size:14px; font-weight:700; margin-top:2px; color:#172033; }
.sd-matrix-cell.current .sd-matrix-name { color:#6d28d9; }
.sd-matrix-desc { font-size:11px; line-height:1.55; color:#64748b; margin-top:4px; }
.sd-matrix-note { font-size:11px; line-height:1.65; color:#64748b; margin:12px 0 0; }
.sd-matrix-note b { color:#172033; }
.sd-read-list { display:flex; flex-direction:column; }
.sd-read-item { display:grid; grid-template-columns:24px minmax(0,1fr); gap:10px; padding:11px 0; border-top:1px solid #eef2f7; }
.sd-read-item:first-child { border-top:0; padding-top:0; }
.sd-read-item:last-child { padding-bottom:0; }
.sd-read-num { width:24px; height:24px; border-radius:50%; display:grid; place-items:center; background:#f3eefc; color:#8a2be2; font-family:"IBM Plex Mono", monospace; font-size:10px; font-weight:600; }
.sd-read-title { font-size:13px; font-weight:700; line-height:1.4; color:#172033; }
.sd-read-text { font-size:11.5px; line-height:1.68; color:#64748b; margin-top:3px; }
.sd-read-text b { color:#172033; font-family:"IBM Plex Mono", monospace; font-weight:600; }
.sd-chart-card { margin-top:16px; background:#fff; border:1px solid #e2e8f0; border-radius:14px; padding:18px 20px 14px; box-shadow:0 3px 12px rgba(15,23,42,.04); min-width:0; }
.sd-chart-head { display:flex; align-items:flex-end; justify-content:space-between; gap:16px; flex-wrap:wrap; }
.sd-chart-title { font-size:17px; margin:0; color:#172033; }
.sd-chart-sub { font-size:11px; color:#64748b; margin:4px 0 0; }
.sd-legend { display:flex; gap:14px; flex-wrap:wrap; font-size:10.5px; color:#475569; }
.sd-legend-item { display:inline-flex; align-items:center; gap:6px; white-space:nowrap; }
.sd-swatch { display:inline-block; width:18px; height:2px; border-radius:2px; }
.sd-swatch--dashed { height:0; border-top:2px dashed #64748b; }
.sd-chart { width:100%; height:460px; margin-top:8px; }
.sd-chart-foot { display:flex; justify-content:space-between; gap:10px 18px; flex-wrap:wrap; border-top:1px solid #eef2f7; padding-top:10px; margin-top:2px; font-size:10.5px; line-height:1.6; color:#64748b; }
.sd-chart-foot b { color:#172033; font-weight:600; }
.sd-data-table { margin-top:10px; border-top:1px solid #eef2f7; padding-top:2px; }
.sd-data-table summary, .sd-advanced summary, .sd-limits summary { cursor:pointer; font-size:12px; font-weight:600; color:#475569; padding:10px 2px; list-style:none; user-select:none; }
.sd-data-table summary::-webkit-details-marker, .sd-advanced summary::-webkit-details-marker, .sd-limits summary::-webkit-details-marker { display:none; }
.sd-data-table summary::after, .sd-advanced summary::after, .sd-limits summary::after { content:"＋"; float:right; color:#64748b; font-weight:500; }
.sd-data-table[open] summary::after, .sd-advanced[open] summary::after, .sd-limits[open] summary::after { content:"－"; }
.sd-table-wrap { overflow-x:auto; margin-top:4px; }
.sd-table-wrap table { width:100%; border-collapse:collapse; font-size:11.5px; min-width:560px; }
.sd-table-wrap th, .sd-table-wrap td { text-align:right; padding:7px 9px; border-bottom:1px solid #eef2f7; font-family:"IBM Plex Mono", monospace; font-variant-numeric:tabular-nums; }
.sd-table-wrap th:first-child, .sd-table-wrap td:first-child { text-align:left; }
.sd-table-wrap th { color:#64748b; font-weight:500; background:#f8fafc; }
.sd-up { color:#dc2626; }
.sd-down { color:#15803d; }
.sd-advanced, .sd-limits { margin-top:14px; border:1px dashed #e2e8f0; border-radius:12px; background:#fbfcfe; padding:0 16px; }
.sd-advanced-body { display:flex; gap:9px; flex-wrap:wrap; align-items:center; padding:0 0 14px; }
.sd-advanced-body label { font-size:11px; color:#64748b; }
.sd-advanced-body input, .sd-advanced-body select { font-family:inherit; font-size:11px; color:#475569; background:#fff; border:1px solid #e2e8f0; border-radius:8px; padding:6px 8px; max-width:100%; }
.sd-advanced-note { font-size:10px; color:#94a3b8; width:100%; margin-top:2px; }
.sd-overlay-stats { margin:0 0 14px; background:#fff; border:1px solid #eef2f7; }
.sd-limits-grid { display:grid; grid-template-columns:repeat(3,minmax(0,1fr)); gap:14px; padding:2px 0 16px; }
.sd-limit-block { border-top:1px solid #e2e8f0; padding-top:10px; }
.sd-limit-block h3 { font-size:12px; margin:0 0 5px; color:#172033; }
.sd-limit-block p { font-size:11px; line-height:1.7; color:#64748b; margin:0; }
.sd-limit-block--warn h3 { color:#dc2626; }
@media (max-width:820px) {
  .sd-hero-head { grid-template-columns:minmax(0,1fr); gap:14px; }
  .sd-hero-actions { flex-direction:row; align-items:center; justify-content:flex-start; flex-wrap:wrap; }
  .sd-verdict { grid-template-columns:minmax(0,1fr); gap:18px; padding:18px; }
  .sd-verdict-side { border-left:0; border-top:1px dashed #e2e8f0; padding-left:0; padding-top:16px; }
  .sd-insight-grid { grid-template-columns:minmax(0,1fr); }
  .sd-limits-grid { grid-template-columns:minmax(0,1fr); }
}
@media (max-width:520px) {
  .sd-big-number { font-size:56px; }
  .sd-matrix { grid-template-columns:minmax(0,1fr); }
  .sd-matrix-cell.current { order:-1; }
  .sd-position { max-width:none; }
}
@media (max-width:380px) {
  .sd-question { font-size:24px; }
  .sd-nowrap { white-space:normal; }
}
</style>
