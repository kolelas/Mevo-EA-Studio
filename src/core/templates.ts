import { findCatalogItem } from './catalog';
import type {
  AiConfiguration,
  BacktestConfig,
  ProjectKind,
  StrategyGlobalConfig,
  StrategyGraph,
  StrategyNode,
  StrategyProject,
  StrategyTemplate,
} from './types';

export function makeNodeFromCatalog(
  id: string,
  catalogId: string,
  position: { x: number; y: number },
  overrides?: Record<string, number | string | boolean>,
  customLabel?: string,
): StrategyNode {
  const item = findCatalogItem(catalogId);
  if (!item) {
    throw new Error(`Unknown catalog item: ${catalogId}`);
  }
  return {
    id,
    type: 'strategyNode',
    position,
    data: {
      catalogId: item.id,
      category: item.category,
      label: customLabel ?? item.name,
      shortCode: item.shortCode,
      params: { ...item.defaultParams, ...(overrides ?? {}) },
      inputs: item.inputs,
      outputs: item.outputs,
    },
  };
}

export const DEFAULT_CONFIG: StrategyGlobalConfig = {
  symbol: 'EURUSD',
  timeframe: 'H1',
  magicNumber: 202601,
  riskPercent: 1.0,
  stopLossPips: 35,
  takeProfitPips: 70,
  trailingStopPips: 20,
  maxDailyLossPercent: 3.0,
  maxDrawdownPercent: 8.0,
  maxSpreadPoints: 25,
  useNewsFilter: false,
  sessionStartHour: 7,
  sessionEndHour: 19,
  aiModelName: 'gemini-4-hydrogen',
  aiConfidenceThreshold: 0.68,
  slippagePoints: 10,
  allowLong: true,
  allowShort: true,
};

export const DEFAULT_BACKTEST_CONFIG: BacktestConfig = {
  symbol: 'EURUSD',
  timeframe: 'H1',
  initialBalance: 10000,
  barsCount: 600,
  spreadPoints: 12,
  commissionPerLot: 7.0,
  mode: 'historical',
  walkForwardFolds: 4,
  monteCarloRuns: 100,
  seed: 4207,
};

export const DEFAULT_AI_CONFIG: AiConfiguration = {
  provider: 'gemini',
  activeAgent: 'strategy_architect',
  model: 'gemini-4-hydrogen',
  temperatureNote: 'Deterministic structured synthesis',
};

export const STRATEGY_TEMPLATES: StrategyTemplate[] = [
  {
    id: 'trend_following',
    name: 'Trend Following EMA + ADX',
    category: 'Trend Following',
    kind: 'ea',
    description: 'Dual EMA crossover confirmed by ADX trend intensity, dynamic position sizing, and ATR trailing risk.',
    symbol: 'EURUSD',
    timeframe: 'H1',
    config: { ...DEFAULT_CONFIG, riskPercent: 1.0, stopLossPips: 40, takeProfitPips: 95 },
    graph: {
      nodes: [
        makeNodeFromCatalog('n_trigger', 'trigger_on_bar', { x: 40, y: 150 }, { timeframe: 'H1', onlyNewBar: true }),
        makeNodeFromCatalog('n_ema', 'ind_ema', { x: 290, y: 70 }, { period: 21, slowPeriod: 55, condition: 'CrossAbove' }),
        makeNodeFromCatalog('n_adx', 'ind_adx', { x: 290, y: 230 }, { period: 14, minAdx: 24 }),
        makeNodeFromCatalog('n_and', 'logic_and', { x: 560, y: 150 }),
        makeNodeFromCatalog('n_risk', 'risk_position_sizing', { x: 800, y: 90 }, { riskPercent: 1.0, maxLots: 5.0 }),
        makeNodeFromCatalog('n_sl', 'risk_stop_loss', { x: 800, y: 230 }, { stopLossPips: 40 }),
        makeNodeFromCatalog('n_order', 'ord_market', { x: 1050, y: 150 }, { direction: 'SignalDriven', slippagePoints: 10 }),
      ],
      edges: [
        { id: 'e1', source: 'n_trigger', target: 'n_ema' },
        { id: 'e2', source: 'n_trigger', target: 'n_adx' },
        { id: 'e3', source: 'n_ema', target: 'n_and', targetHandle: 'in-0' },
        { id: 'e4', source: 'n_adx', target: 'n_and', targetHandle: 'in-1' },
        { id: 'e5', source: 'n_and', target: 'n_risk' },
        { id: 'e6', source: 'n_and', target: 'n_sl' },
        { id: 'e7', source: 'n_risk', target: 'n_order' },
        { id: 'e8', source: 'n_sl', target: 'n_order' },
      ],
    },
  },
  {
    id: 'mean_reversion',
    name: 'Mean Reversion RSI + Bollinger',
    category: 'Mean Reversion',
    kind: 'ea',
    description: 'Fades volatility extremes when price tags Bollinger outer bands while RSI exits oversold/overbought extremes.',
    symbol: 'GBPUSD',
    timeframe: 'M30',
    config: { ...DEFAULT_CONFIG, symbol: 'GBPUSD', timeframe: 'M30', stopLossPips: 30, takeProfitPips: 55 },
    graph: {
      nodes: [
        makeNodeFromCatalog('n_trigger', 'trigger_on_bar', { x: 40, y: 150 }, { timeframe: 'M30', onlyNewBar: true }),
        makeNodeFromCatalog('n_bb', 'ind_bollinger', { x: 290, y: 70 }, { period: 20, deviation: 2.1, condition: 'TouchLowerBand' }),
        makeNodeFromCatalog('n_rsi', 'ind_rsi', { x: 290, y: 230 }, { period: 14, oversold: 30, overbought: 70, condition: 'OversoldExit' }),
        makeNodeFromCatalog('n_and', 'logic_and', { x: 560, y: 150 }),
        makeNodeFromCatalog('n_spread', 'risk_spread', { x: 800, y: 150 }, { maxSpreadPoints: 20 }),
        makeNodeFromCatalog('n_order', 'ord_market', { x: 1050, y: 150 }, { direction: 'SignalDriven' }),
      ],
      edges: [
        { id: 'e1', source: 'n_trigger', target: 'n_bb' },
        { id: 'e2', source: 'n_trigger', target: 'n_rsi' },
        { id: 'e3', source: 'n_bb', target: 'n_and', targetHandle: 'in-0' },
        { id: 'e4', source: 'n_rsi', target: 'n_and', targetHandle: 'in-1' },
        { id: 'e5', source: 'n_and', target: 'n_spread' },
        { id: 'e6', source: 'n_spread', target: 'n_order' },
      ],
    },
  },
  {
    id: 'ml_neural_net',
    name: 'Machine Learning Neural Network',
    category: 'Machine Learning Neural Network',
    kind: 'ea',
    description: 'ONNX MLP inference paired with Market Structure BOS and probability confidence gating.',
    symbol: 'XAUUSD',
    timeframe: 'H1',
    config: { ...DEFAULT_CONFIG, symbol: 'XAUUSD', timeframe: 'H1', stopLossPips: 60, takeProfitPips: 130, aiConfidenceThreshold: 0.72 },
    graph: {
      nodes: [
        makeNodeFromCatalog('n_trigger', 'trigger_on_bar', { x: 40, y: 150 }, { timeframe: 'H1' }),
        makeNodeFromCatalog('n_bos', 'ms_bos', { x: 280, y: 70 }, { swingDepth: 8, bodyBreakOnly: true }),
        makeNodeFromCatalog('n_nn', 'ml_neural_net', { x: 280, y: 230 }, { hiddenLayers: '64,32', lookbackWindow: 30, confidenceThreshold: 0.72 }),
        makeNodeFromCatalog('n_conf', 'ml_confidence', { x: 540, y: 230 }, { minProbability: 0.72 }),
        makeNodeFromCatalog('n_and', 'logic_and', { x: 760, y: 150 }),
        makeNodeFromCatalog('n_dd', 'risk_max_drawdown', { x: 960, y: 150 }, { maxDrawdownPct: 6.0 }),
        makeNodeFromCatalog('n_order', 'ord_market', { x: 1180, y: 150 }),
      ],
      edges: [
        { id: 'e1', source: 'n_trigger', target: 'n_bos' },
        { id: 'e2', source: 'n_trigger', target: 'n_nn' },
        { id: 'e3', source: 'n_nn', target: 'n_conf' },
        { id: 'e4', source: 'n_bos', target: 'n_and', targetHandle: 'in-0' },
        { id: 'e5', source: 'n_conf', target: 'n_and', targetHandle: 'in-1' },
        { id: 'e6', source: 'n_and', target: 'n_dd' },
        { id: 'e7', source: 'n_dd', target: 'n_order' },
      ],
    },
  },
  {
    id: 'sentiment_news',
    name: 'Sentiment & News Momentum',
    category: 'Sentiment & News',
    kind: 'ea',
    description: 'Combines macroeconomic news bias with ATR volatility expansion and session window protection.',
    symbol: 'USDJPY',
    timeframe: 'M15',
    config: { ...DEFAULT_CONFIG, symbol: 'USDJPY', timeframe: 'M15', useNewsFilter: true, stopLossPips: 25, takeProfitPips: 60 },
    graph: {
      nodes: [
        makeNodeFromCatalog('n_news', 'trigger_news_sentiment', { x: 40, y: 90 }, { minImpact: 'High', pauseMinutesBefore: 15, sentimentBias: 'Bullish' }),
        makeNodeFromCatalog('n_brk', 'cs_breakout', { x: 310, y: 90 }, { rangeLookback: 16, closeOutside: true }),
        makeNodeFromCatalog('n_atr', 'ind_atr', { x: 310, y: 240 }, { period: 14, minAtrPips: 10 }),
        makeNodeFromCatalog('n_and', 'logic_and', { x: 590, y: 150 }),
        makeNodeFromCatalog('n_sess', 'risk_session', { x: 830, y: 150 }, { startHour: 8, endHour: 17 }),
        makeNodeFromCatalog('n_order', 'ord_stop', { x: 1070, y: 150 }, { bufferPips: 4 }),
      ],
      edges: [
        { id: 'e1', source: 'n_news', target: 'n_brk' },
        { id: 'e2', source: 'n_news', target: 'n_atr' },
        { id: 'e3', source: 'n_brk', target: 'n_and', targetHandle: 'in-0' },
        { id: 'e4', source: 'n_atr', target: 'n_and', targetHandle: 'in-1' },
        { id: 'e5', source: 'n_and', target: 'n_sess' },
        { id: 'e6', source: 'n_sess', target: 'n_order' },
      ],
    },
  },
  {
    id: 'grid_martingale',
    name: 'Controlled Grid & Exposure Guard',
    category: 'Grid/Martingale',
    kind: 'ea',
    description: 'Bounded grid spacing with strict exposure caps, daily loss circuit breaker, and CCI trigger.',
    symbol: 'EURGBP',
    timeframe: 'M30',
    config: { ...DEFAULT_CONFIG, symbol: 'EURGBP', timeframe: 'M30', stopLossPips: 80, takeProfitPips: 40, maxDailyLossPercent: 4.0 },
    graph: {
      nodes: [
        makeNodeFromCatalog('n_trigger', 'trigger_on_bar', { x: 40, y: 150 }, { timeframe: 'M30' }),
        makeNodeFromCatalog('n_cci', 'ind_cci', { x: 290, y: 150 }, { period: 20, threshold: 120 }),
        makeNodeFromCatalog('n_exp', 'risk_exposure_limit', { x: 540, y: 90 }, { maxOpenPositions: 4, maxLotExposure: 1.5 }),
        makeNodeFromCatalog('n_dloss', 'risk_daily_loss', { x: 540, y: 230 }, { maxDailyLossPct: 4.0 }),
        makeNodeFromCatalog('n_and', 'logic_and', { x: 800, y: 150 }),
        makeNodeFromCatalog('n_pos', 'ord_position_mgmt', { x: 1040, y: 150 }, { closeOnOppositeSignal: false, gridStepPips: 25, martingaleMultiplier: 1.3 }),
      ],
      edges: [
        { id: 'e1', source: 'n_trigger', target: 'n_cci' },
        { id: 'e2', source: 'n_cci', target: 'n_exp' },
        { id: 'e3', source: 'n_cci', target: 'n_dloss' },
        { id: 'e4', source: 'n_exp', target: 'n_and', targetHandle: 'in-0' },
        { id: 'e5', source: 'n_dloss', target: 'n_and', targetHandle: 'in-1' },
        { id: 'e6', source: 'n_and', target: 'n_pos' },
      ],
    },
  },
  {
    id: 'scalper_ai',
    name: 'Scalper AI (FVG + Stochastic)',
    category: 'Scalper AI',
    kind: 'ea',
    description: 'Low-latency M5 scalper combining Fair Value Gaps, Stochastic cross, spread restriction, and break-even.',
    symbol: 'EURUSD',
    timeframe: 'M5',
    config: { ...DEFAULT_CONFIG, symbol: 'EURUSD', timeframe: 'M5', stopLossPips: 14, takeProfitPips: 28, maxSpreadPoints: 12 },
    graph: {
      nodes: [
        makeNodeFromCatalog('n_tick', 'trigger_on_tick', { x: 40, y: 150 }, { throttleMs: 50 }),
        makeNodeFromCatalog('n_fvg', 'ms_fvg', { x: 280, y: 70 }, { minGapPips: 3, mitigationPct: 50 }),
        makeNodeFromCatalog('n_stoch', 'ind_stochastic', { x: 280, y: 230 }, { kPeriod: 9, dPeriod: 3, slowing: 3, oversold: 20, overbought: 80 }),
        makeNodeFromCatalog('n_and', 'logic_and', { x: 540, y: 150 }),
        makeNodeFromCatalog('n_spread', 'risk_spread', { x: 770, y: 150 }, { maxSpreadPoints: 12 }),
        makeNodeFromCatalog('n_order', 'ord_market', { x: 1010, y: 90 }, { direction: 'SignalDriven', slippagePoints: 5 }),
        makeNodeFromCatalog('n_be', 'ord_break_even', { x: 1010, y: 230 }, { triggerPips: 12, lockPips: 2 }),
      ],
      edges: [
        { id: 'e1', source: 'n_tick', target: 'n_fvg' },
        { id: 'e2', source: 'n_tick', target: 'n_stoch' },
        { id: 'e3', source: 'n_fvg', target: 'n_and', targetHandle: 'in-0' },
        { id: 'e4', source: 'n_stoch', target: 'n_and', targetHandle: 'in-1' },
        { id: 'e5', source: 'n_and', target: 'n_spread' },
        { id: 'e6', source: 'n_spread', target: 'n_order' },
        { id: 'e7', source: 'n_spread', target: 'n_be' },
      ],
    },
  },
];

export function createProjectFromTemplate(
  template: StrategyTemplate,
  generateSource: (name: string, kind: ProjectKind, config: StrategyGlobalConfig, graph: StrategyGraph) => {
    mql5: string;
    mql4: string;
    python: string;
  },
): StrategyProject {
  const clonedGraph: StrategyGraph = JSON.parse(JSON.stringify(template.graph));
  const clonedConfig: StrategyGlobalConfig = { ...template.config };
  const sources = generateSource(template.name, template.kind, clonedConfig, clonedGraph);

  return {
    localId: `proj_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    name: template.name,
    kind: template.kind,
    templateId: template.id,
    symbol: template.symbol,
    timeframe: template.timeframe,
    description: template.description,
    strategyConfig: clonedConfig,
    graph: clonedGraph,
    sourceFiles: {
      ...sources,
      activeLanguage: 'mql5',
      isCustomEdited: false,
    },
    backtestConfig: {
      ...DEFAULT_BACKTEST_CONFIG,
      symbol: template.symbol,
      timeframe: template.timeframe,
    },
    aiConfig: { ...DEFAULT_AI_CONFIG },
    versionNumber: 1,
    updatedAt: new Date().toISOString(),
  };
}

export function createBlankProject(
  kind: ProjectKind,
  name: string,
  generateSource: (name: string, kind: ProjectKind, config: StrategyGlobalConfig, graph: StrategyGraph) => {
    mql5: string;
    mql4: string;
    python: string;
  },
): StrategyProject {
  const graph: StrategyGraph =
    kind === 'ea'
      ? {
          nodes: [
            makeNodeFromCatalog('n_trigger', 'trigger_on_bar', { x: 60, y: 150 }),
            makeNodeFromCatalog('n_ema', 'ind_ema', { x: 340, y: 150 }),
            makeNodeFromCatalog('n_risk', 'risk_position_sizing', { x: 630, y: 150 }),
            makeNodeFromCatalog('n_order', 'ord_market', { x: 920, y: 150 }),
          ],
          edges: [
            { id: 'e1', source: 'n_trigger', target: 'n_ema' },
            { id: 'e2', source: 'n_ema', target: 'n_risk' },
            { id: 'e3', source: 'n_risk', target: 'n_order' },
          ],
        }
      : {
          nodes: [
            makeNodeFromCatalog('n_trigger', 'trigger_on_bar', { x: 80, y: 150 }),
            makeNodeFromCatalog('n_rsi', 'ind_rsi', { x: 380, y: 150 }),
          ],
          edges: [{ id: 'e1', source: 'n_trigger', target: 'n_rsi' }],
        };

  const config = { ...DEFAULT_CONFIG };
  const sources = generateSource(name, kind, config, graph);

  return {
    localId: `proj_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    name,
    kind,
    templateId: 'custom',
    symbol: config.symbol,
    timeframe: config.timeframe,
    description: kind === 'ea' ? 'Custom Expert Advisor workspace.' : 'Custom technical indicator workspace.',
    strategyConfig: config,
    graph,
    sourceFiles: {
      ...sources,
      activeLanguage: 'mql5',
      isCustomEdited: false,
    },
    backtestConfig: { ...DEFAULT_BACKTEST_CONFIG },
    aiConfig: { ...DEFAULT_AI_CONFIG },
    versionNumber: 1,
    updatedAt: new Date().toISOString(),
  };
}
