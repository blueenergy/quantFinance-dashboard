import { defineAsyncComponent } from 'vue'
import EtfView from '../views/EtfView.vue'
import { prefetchEcharts } from './echarts/loadEcharts.js'

function loadWatchListData() {
  return import('../components/WatchListData.vue')
}

function loadStockChart() {
  return import('../components/StockChart.vue')
}

const WatchListData = defineAsyncComponent(loadWatchListData)

export function prefetchWatchlistTab() {
  prefetchEcharts()
  return loadWatchListData()
}

export function prefetchChartTab() {
  prefetchEcharts()
  return loadStockChart()
}

const StockChart = defineAsyncComponent(loadStockChart)
const AIAnalysisHistory = defineAsyncComponent(() => import('../components/AIAnalysisHistory.vue'))
const AnalysisTaskQueue = defineAsyncComponent(() => import('../components/AnalysisTaskQueue.vue'))
const NewsFlash = defineAsyncComponent(() => import('../components/NewsFlash.vue'))
const MarketEvents = defineAsyncComponent(() => import('../components/MarketEvents.vue'))
const CorporateEvents = defineAsyncComponent(() => import('../components/CorporateEvents.vue'))
const MarketAnalysisBulletin = defineAsyncComponent(() => import('../components/MarketAnalysisBulletin.vue'))
const GlobalMarketBrief = defineAsyncComponent(() => import('../components/GlobalMarketBrief.vue'))
const AdminDashboard = defineAsyncComponent(() => import('../components/AdminDashboard.vue'))
const StockRanking = defineAsyncComponent(() => import('../components/StockRanking.vue'))
const EntropyRanking = defineAsyncComponent(() => import('../views/EntropyRanking.vue'))
const ChipMonitor = defineAsyncComponent(() => import('../views/ChipMonitor.vue'))
const FundInventoryBoard = defineAsyncComponent(() => import('../views/FundInventoryBoard.vue'))
const FundCopyworkBoard = defineAsyncComponent(() => import('../views/FundCopyworkBoard.vue'))
const MarketSpectrum = defineAsyncComponent(() => import('../components/MarketSpectrum.vue'))
const IntradayT0 = defineAsyncComponent(() => import('../components/IntradayT0.vue'))
const MarketInsightsRadar = defineAsyncComponent(() => import('../components/MarketInsightsRadar.vue'))
const WatchlistStrategyTable = defineAsyncComponent(() => import('../components/WatchlistStrategyTable.vue'))
const TradeExecutionTable = defineAsyncComponent(() => import('../components/TradeExecutionTable.vue'))
const TradingManualPanel = defineAsyncComponent(() => import('../components/TradingManualPanel.vue'))
const StrategyWorkers = defineAsyncComponent(() => import('../views/StrategyWorkers.vue'))
const SecuritiesAccountDashboard = defineAsyncComponent(() => import('../components/SecuritiesAccountDashboard.vue'))
const UserProfile = defineAsyncComponent(() => import('../components/UserProfile.vue'))
const StrategyLab = defineAsyncComponent(() => import('../views/StrategyLab.vue'))
const PortfolioPlans = defineAsyncComponent(() => import('../views/PortfolioPlans.vue'))
const PortfolioOverview = defineAsyncComponent(() => import('../views/PortfolioOverview.vue'))
const PortfolioResearch = defineAsyncComponent(() => import('../views/PortfolioResearch.vue'))
const ModelTraining = defineAsyncComponent(() => import('../views/ModelTraining.vue'))
const ModelScores = defineAsyncComponent(() => import('../views/ModelScores.vue'))
const FactorBacktest = defineAsyncComponent(() => import('../views/FactorBacktest.vue'))
const FactorRegistry = defineAsyncComponent(() => import('../views/FactorRegistry.vue'))
const DataCatalog = defineAsyncComponent(() => import('../views/DataCatalog.vue'))
const KnowledgeBase = defineAsyncComponent(() => import('../views/KnowledgeBase.vue'))
const StrategyStockPool = defineAsyncComponent(() => import('../components/StrategyStockPool.vue'))
const LimitUpLadder = defineAsyncComponent(() => import('../views/LimitUpLadder.vue'))
const MarketRiskPanel = defineAsyncComponent(() => import('../views/MarketRiskPanel.vue'))
const MarketRegimePanel = defineAsyncComponent(() => import('../views/MarketRegimePanel.vue'))
const MarketTrendPanorama = defineAsyncComponent(() => import('../views/MarketTrendPanorama.vue'))
const MarketIntradayStrength = defineAsyncComponent(() => import('../views/MarketIntradayStrength.vue'))
const NationalTeamView = defineAsyncComponent(() => import('../views/NationalTeamView.vue'))
const SentimentBoard = defineAsyncComponent(() => import('../components/SentimentBoard.vue'))
const MarketStatsPanel = defineAsyncComponent(() => import('../views/MarketStatsPanel.vue'))
const MarketVolumePanel = defineAsyncComponent(() => import('../views/MarketVolumePanel.vue'))
const ChinaMacroPanel = defineAsyncComponent(() => import('../views/ChinaMacroPanel.vue'))
const UsRatesPanel = defineAsyncComponent(() => import('../views/UsRatesPanel.vue'))
const XInfluencerVoicesPanel = defineAsyncComponent(() => import('../views/XInfluencerVoicesPanel.vue'))
const ThemeLagRecommendPanel = defineAsyncComponent(() => import('../components/ThemeLagRecommendPanel.vue'))
const DailyGoldPicksPanel = defineAsyncComponent(() => import('../components/DailyGoldPicksPanel.vue'))
const SectorConceptAnalysis = defineAsyncComponent(() => import('../components/SectorConceptAnalysis.vue'))
const ConceptFollowPrediction = defineAsyncComponent(() => import('../views/ConceptFollowPrediction.vue'))
const HotStockAnalysis = defineAsyncComponent(() => import('../components/HotStockAnalysis.vue'))
const KLineComparison = defineAsyncComponent(() => import('../views/KLineComparison.vue'))
const IndexKline = defineAsyncComponent(() => import('../views/IndexKline.vue'))
const FuturesKline = defineAsyncComponent(() => import('../views/FuturesKline.vue'))
const EarningsHunter = defineAsyncComponent(() => import('../views/EarningsHunter.vue'))
const ShenwanIndustryIndex = defineAsyncComponent(() => import('../views/ShenwanIndustryIndex.vue'))
const HkValuation = defineAsyncComponent(() => import('../views/HkValuation.vue'))
const StockWorkbench = defineAsyncComponent(() => import('../views/StockWorkbench.vue'))
const IndustryChain = defineAsyncComponent(() => import('../views/IndustryChain.vue'))
export const tabViewDefinitions = [
  {
    id: 'watchlist',
    component: WatchListData,
    wrapperClass: 'watchlist-view',
    fallbackClass: 'skeleton-table',
    fallbackText: '自选股加载中...',
  },
  {
    id: 'chart',
    component: StockChart,
    wrapperClass: 'chart-view',
    fallbackClass: 'skeleton-chart',
    fallbackText: '图表加载中...',
  },
  {
    id: 'history',
    component: AIAnalysisHistory,
    wrapperClass: 'history-view',
    fallbackClass: 'skeleton-table',
    fallbackText: '个股深度分析加载中...',
  },
  {
    id: 'stock-workbench',
    component: StockWorkbench,
    wrapperClass: 'stock-workbench-view',
    fallbackClass: 'skeleton-table',
    fallbackText: '股票工作台加载中...',
  },
  {
    id: 'industry-chain',
    component: IndustryChain,
    wrapperClass: 'industry-chain-view',
    fallbackClass: 'skeleton-table',
    fallbackText: '产业链图谱加载中...',
  },
  {
    id: 'analysis-task-queue',
    component: AnalysisTaskQueue,
    fallbackClass: 'skeleton-table',
    fallbackText: '分析任务队列加载中...',
  },
  {
    id: 'admin',
    component: AdminDashboard,
    wrapperClass: 'admin-view',
    fallbackClass: 'skeleton-card',
    fallbackText: '管理面板加载中...',
    adminOnly: true,
  },
  {
    id: 'strategies',
    component: WatchlistStrategyTable,
    wrapperClass: 'strategies-view',
    fallbackClass: 'skeleton-table',
    fallbackText: '策略配置加载中...',
  },
  {
    id: 'etf',
    component: EtfView,
    fallbackClass: 'skeleton-table',
    fallbackText: 'ETF模块加载中...',
  },
  {
    id: 'earnings-hunter',
    component: EarningsHunter,
    fallbackClass: 'skeleton-table',
    fallbackText: '财报猎手加载中...',
  },
  {
    id: 'shenwan-index',
    component: ShenwanIndustryIndex,
    fallbackClass: 'skeleton-table',
    fallbackText: '申万行业研究加载中...',
  },
  {
    id: 'hk-valuation',
    component: HkValuation,
    fallbackClass: 'skeleton-table',
    fallbackText: '港股估值加载中...',
  },
  {
    id: 'ranking',
    component: StockRanking,
    fallbackClass: 'skeleton-table',
    fallbackText: '评分模块加载中...',
  },
  {
    id: 'entropy-ranking',
    component: EntropyRanking,
    fallbackClass: 'skeleton-table',
    fallbackText: '熵值因子排名加载中...',
  },
  {
    id: 'chip-monitor',
    component: ChipMonitor,
    fallbackClass: 'skeleton-table',
    fallbackText: '筹码监控加载中...',
  },
  {
    id: 'fund-inventory',
    component: FundInventoryBoard,
    fallbackClass: 'skeleton-table',
    fallbackText: '公募库存看板加载中...',
  },
  {
    id: 'fund-copywork',
    component: FundCopyworkBoard,
    fallbackClass: 'skeleton-table',
    fallbackText: '抄作业看板加载中...',
  },
  {
    id: 'spectrum',
    component: MarketSpectrum,
    fallbackClass: 'skeleton-chart',
    fallbackText: '市场阴阳谱加载中...',
  },
  {
    id: 'realtime-spectrum',
    component: MarketSpectrum,
    fallbackClass: 'skeleton-chart',
    fallbackText: '实时阴阳谱加载中...',
  },
  {
    id: 'intraday-t0',
    component: IntradayT0,
    fallbackClass: 'skeleton-table',
    fallbackText: '日内T+0加载中...',
  },
  {
    id: 'market-insights',
    component: MarketInsightsRadar,
    fallbackClass: 'skeleton-table',
    fallbackText: '火眼金睛加载中...',
  },
  {
    id: 'securities',
    component: SecuritiesAccountDashboard,
    wrapperClass: 'securities-view',
    fallbackClass: 'skeleton-table',
    fallbackText: '账户工作台加载中...',
  },
  {
    id: 'trade-executions',
    component: TradeExecutionTable,
    fallbackClass: 'skeleton-table',
    fallbackText: '交易执行记录加载中...',
  },
  {
    id: 'trading-manual',
    component: TradingManualPanel,
    fallbackClass: 'skeleton-table',
    fallbackText: '交易执行加载中...',
  },
  {
    id: 'strategy-workers',
    component: StrategyWorkers,
    fallbackClass: 'skeleton-table',
    fallbackText: '策略 Workers 加载中...',
  },
  {
    id: 'user-profile',
    component: UserProfile,
    fallbackClass: 'skeleton-table',
    fallbackText: '用户配置加载中...',
  },
  {
    id: 'strategy-lab',
    component: StrategyLab,
    fallbackClass: 'skeleton-table',
    fallbackText: '策略实验室加载中...',
  },
  {
    id: 'portfolio-plans',
    component: PortfolioPlans,
    fallbackClass: 'skeleton-table',
    fallbackText: '组合交易计划加载中...',
  },
  {
    id: 'portfolio-overview',
    component: PortfolioOverview,
    fallbackClass: 'skeleton-table',
    fallbackText: '组合总览加载中...',
  },
  {
    id: 'factor-backtest',
    component: FactorBacktest,
    fallbackClass: 'skeleton-table',
    fallbackText: '因子回测加载中...',
  },
  {
    id: 'factor-registry',
    component: FactorRegistry,
    fallbackClass: 'skeleton-table',
    fallbackText: '因子注册表加载中...',
  },
  {
    id: 'portfolio-research',
    component: PortfolioResearch,
    fallbackClass: 'skeleton-table',
    fallbackText: '组合研究加载中...',
  },
  {
    id: 'model-training',
    component: ModelTraining,
    fallbackClass: 'skeleton-table',
    fallbackText: '模型工厂加载中...',
  },
  {
    id: 'model-scores',
    component: ModelScores,
    fallbackClass: 'skeleton-table',
    fallbackText: '模型评分加载中...',
  },
  {
    id: 'strategy-pool',
    component: StrategyStockPool,
    fallbackClass: 'skeleton-table',
    fallbackText: '策略股池加载中...',
  },
  {
    id: 'market-events',
    component: MarketEvents,
    fallbackClass: 'skeleton-table',
    fallbackText: '交易日历加载中...',
  },
  {
    id: 'corporate-events',
    component: CorporateEvents,
    fallbackClass: 'skeleton-table',
    fallbackText: '公司公告事件加载中...',
  },
  {
    id: 'global-market-brief',
    component: GlobalMarketBrief,
    fallbackClass: 'skeleton-table',
    fallbackText: '全球市场简报加载中...',
  },
  {
    id: 'news-flash',
    component: NewsFlash,
    fallbackClass: 'skeleton-table',
    fallbackText: '新闻快讯加载中...',
  },
  {
    id: 'market-analysis',
    component: MarketAnalysisBulletin,
    fallbackClass: 'skeleton-table',
    fallbackText: 'AI大盘分析加载中...',
  },
  {
    id: 'limit-up-ladder',
    component: LimitUpLadder,
    fallbackClass: 'skeleton-table',
    fallbackText: '连板天梯加载中...',
  },
  {
    id: 'market-risk',
    component: MarketRiskPanel,
    fallbackClass: 'skeleton-table',
    fallbackText: '市场风险预警加载中...',
  },
  {
    id: 'market-regime',
    component: MarketRegimePanel,
    fallbackClass: 'skeleton-table',
    fallbackText: '广度估值扫描加载中...',
  },
  {
    id: 'market-stats',
    component: MarketStatsPanel,
    fallbackClass: 'skeleton-chart',
    fallbackText: '市场统计加载中...',
  },
  {
    id: 'market-volume',
    component: MarketVolumePanel,
    fallbackClass: 'skeleton-chart',
    fallbackText: '量能水位加载中...',
  },
  {
    id: 'market-trend',
    component: MarketTrendPanorama,
    fallbackClass: 'skeleton-table',
    fallbackText: '趋势全景加载中...',
  },
  {
    id: 'market-intraday',
    component: MarketIntradayStrength,
    fallbackClass: 'skeleton-table',
    fallbackText: '盘中强弱加载中...',
  },
  {
    id: 'national-team',
    component: NationalTeamView,
    fallbackClass: 'skeleton-table',
    fallbackText: '国家队动向加载中...',
  },
  {
    id: 'sentiment-board',
    component: SentimentBoard,
    fallbackClass: 'skeleton-chart',
    fallbackText: '舆情面板加载中...',
  },
  {
    id: 'china-macro',
    component: ChinaMacroPanel,
    fallbackClass: 'skeleton-table',
    fallbackText: '中国宏观加载中...',
  },
  {
    id: 'us-rates',
    component: UsRatesPanel,
    fallbackClass: 'skeleton-table',
    fallbackText: '美国利率加载中...',
  },
  {
    id: 'x-influencer-voices',
    component: XInfluencerVoicesPanel,
    fallbackClass: 'skeleton-table',
    fallbackText: 'X大V情报加载中...',
  },
  {
    id: 'theme-lag-recommend',
    component: ThemeLagRecommendPanel,
    fallbackClass: 'skeleton-table',
    fallbackText: '主题补涨加载中...',
  },
  {
    id: 'daily-gold-picks',
    component: DailyGoldPicksPanel,
    fallbackClass: 'skeleton-table',
    fallbackText: '每日金股加载中...',
  },
  {
    id: 'sector-concept',
    component: SectorConceptAnalysis,
    fallbackClass: 'skeleton-table',
    fallbackText: '概念板块分析加载中...',
  },
  {
    id: 'concept-follow',
    component: ConceptFollowPrediction,
    fallbackClass: 'skeleton-table',
    fallbackText: '概念跟涨预测加载中...',
  },
  {
    id: 'hot-stock',
    component: HotStockAnalysis,
    fallbackClass: 'skeleton-table',
    fallbackText: '热股分析加载中...',
  },
  {
    id: 'kline-comparison',
    component: KLineComparison,
    fallbackClass: 'skeleton-chart',
    fallbackText: '走势对比加载中...',
  },
  {
    id: 'index-kline',
    component: IndexKline,
    fallbackClass: 'skeleton-chart',
    fallbackText: '指数K线加载中...',
  },
  {
    id: 'futures-kline',
    component: FuturesKline,
    fallbackClass: 'skeleton-chart',
    fallbackText: '期货K线加载中...',
  },
  {
    id: 'data-catalog',
    component: DataCatalog,
    fallbackClass: 'skeleton-table',
    fallbackText: '数据目录加载中...',
  },
  {
    id: 'knowledge-base',
    component: KnowledgeBase,
    fallbackClass: 'skeleton-table',
    fallbackText: '投研知识库加载中...',
  },
]

export function getRenderableTabViews(visibleTabs) {
  const visibleTabIds = new Set(visibleTabs.map((tab) => tab.id))
  return tabViewDefinitions.filter((tabView) => {
    if (tabView.id === 'chart') return true
    return visibleTabIds.has(tabView.id)
  })
}

export function getTabProps(tabId, context) {
  if (tabId === 'chart') {
    return {
      symbol: context.chartSymbol,
      stockName: context.stockName,
      records: context.chartRecords,
      moneyFlowRecords: context.moneyFlowRecords,
      signalDates: context.signalDates,
      tradeMarkers: context.tradeMarkers,
      prevStock: context.prevStock,
      nextStock: context.nextStock,
      hasPrev: context.hasPrev,
      hasNext: context.hasNext,
      strategyFrom: context.currentStrategy,
      presetFrom: context.currentPreset,
      priceAdjust: context.priceAdjust,
      dataLoading: context.chartLoading,
    }
  }

  if (tabId === 'admin') {
    return {
      currentUser: context.user,
    }
  }

  if (tabId === 'user-profile') {
    return {
      user: context.user,
    }
  }

  if (tabId === 'data-catalog' || tabId === 'knowledge-base') {
    return {
      currentUser: context.user,
    }
  }

  if (tabId === 'etf') {
    return {
      pendingNavigation: context.pendingEtfNavigation,
    }
  }

  if (tabId === 'stock-workbench') {
    return {
      pendingNavigation: context.pendingStockWorkbenchNavigation,
    }
  }

  if (tabId === 'portfolio-overview') {
    return {
      pendingNavigation: context.pendingPortfolioOverviewNavigation,
    }
  }

  if (tabId === 'portfolio-research') {
    return {
      pendingNavigation: context.pendingPortfolioResearchNavigation,
    }
  }

  if (tabId === 'spectrum') {
    return {
      defaultMode: 'daily',
      lockedMode: true,
      title: '☯️ 市场阴阳谱',
    }
  }

  if (tabId === 'realtime-spectrum') {
    return {
      defaultMode: 'minute',
      lockedMode: true,
      title: '⏱️ 实时阴阳谱',
    }
  }

  return {}
}

export function getTabListeners(tabId, handlers) {
  if (tabId === 'watchlist') {
    return {
      'select-chart': handlers.selectStockForChart,
      'open-etf-analysis': handlers.openEtfAnalysis,
    }
  }

  if (tabId === 'chart') {
    return {
      'go-back': handlers.goBackToStrategyPool,
      'load-more': handlers.handleLoadMore,
      'change-adjust': handlers.setPriceAdjust,
    }
  }

  if (tabId === 'ranking') {
    return {
      'view-chart': handlers.selectStockForChart,
    }
  }

  return {}
}