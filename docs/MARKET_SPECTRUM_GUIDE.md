# 市场阴阳谱（Market Spectrum）

Dashboard Tab `spectrum` — 日线页采用「结论先行」结构；`realtime-spectrum` 仍为实时快照曲线。

## 日线页（2026-12-05 改版）

- 首屏：状态徽章（退潮 / 分化 / 强势）、MA5 阳谱大数、日变化 pp、近一年分位、一句话结论、0–100 位置条。
- 2×2 方向矩阵：指数方向 × 阳谱方向（健康上涨 / 虚涨 / 韧性 / 退潮），当前格高亮。
- 30 秒读法：看水平、看变化、看背离。
- 图表：MA5 实线 + MA30 虚线共用 0–100% 轴；叠加指数（默认中证1000）单独下栏，不使用双轴。
- 高级筛选（折叠）：日期区间、叠加指数、相关性说明。
- 边界说明（折叠）：明确「不是买卖信号」，附统计功效结论。
- **不再展示阴谱线**（`yin_spectrum = 1 - yang_spectrum`，纯镜像）。
- **移除银手指 / 金手指标签与 50% 阈值线**；状态阈值统一为 **35% / 55%**（对齐 `market_insight_engine.py`）。
- 日线默认拉 400 个自然日，用于计算近一年（约 250 交易日）分位；图表默认显示 120 日（窄屏 60 日）。

## 数据

- API：`GET /api/market-spectrum?start_date=YYYYMMDD&end_date=YYYYMMDD&ma_period=5|30`（日线同时取 5 / 30）
- 实时：`GET /api/market-spectrum-minute?start_time=YYYYMMDDHHMM&end_time=...&ma_period=5`
- 前端：`src/components/MarketSpectrum.vue`；`MarketSpectrumChart.vue` 仅用于连板天梯
- `trade_date` 升序展示；`distribution` 字段用于涨停 / 跌停 / 涨跌家数读数

| 字段 | 含义 |
|------|------|
| `yang_spectrum` | 阳谱占比 (0–1) |
| `yin_spectrum` | 阴谱占比 (0–1)，等于 1 − 阳谱 |
| `above_ma5_count` / `below_ma5_count` | 相对 MA5 家数 |
| `total_stocks` | 统计股票数 |
| `distribution` | 涨停 / 跌停 / 各涨跌幅区间家数 |

## 排障

- 图空白：查 API 是否返回 `data` 数组；日线图容器用 `v-if="isRealtimeSpectrumTab"` 与实时图分离，避免 ref 冲突
- 日期乱序：前端需按 `trade_date` 排序
- 分位显示「区间分位」：说明拉取窗口不足 200 个交易日，需把开始日期往前调

架构与指标扩展想法见 git history（原 2025-11 长文已缩短）。
