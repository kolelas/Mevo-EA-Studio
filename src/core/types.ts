export type ProjectKind = 'ea' | 'indicator';

export type WorkspaceTab = 'canvas' | 'code' | 'backtest' | 'deploy';

export type ComponentCategory =
  | 'trigger'
  | 'indicator'
  | 'candlestick'
  | 'structure'
  | 'ml'
  | 'logic'
  | 'risk'
  | 'order';

export type AiAgentRole =
  | 'strategy_architect'
  | 'mql5_developer'
  | 'python_developer'
  | 'quantitative_analyst'
  | 'risk_analyst'
  | 'code_auditor'
  | 'optimization_agent';

export type AiProviderId = 'gemini' | 'openai' | 'anthropic';

export interface NodeParamDefinition {
  key: string;
  label: string;
  type: 'number' | 'string' | 'boolean' | 'select';
  defaultValue: number | string | boolean;
  min?: number;
  max?: number;
  step?: number;
  options?: string[];
}

export interface ComponentCatalogItem {
  id: string;
  category: ComponentCategory;
  name: string;
  shortCode: string;
  description: string;
  inputs: number;
  outputs: number;
  defaultParams: Record<string, number | string | boolean>;
  paramSchema: NodeParamDefinition[];
}

export interface StrategyNodeData extends Record<string, unknown> {
  catalogId: string;
  category: ComponentCategory;
  label: string;
  shortCode: string;
  params: Record<string, number | string | boolean>;
  inputs: number;
  outputs: number;
  highlighted?: boolean;
  validationStatus?: 'ok' | 'warning' | 'error';
  validationMessage?: string;
}

export interface StrategyNode {
  id: string;
  type: string;
  position: { x: number; y: number };
  selected?: boolean;
  data: StrategyNodeData;
}

export interface StrategyEdge {
  id: string;
  source: string;
  target: string;
  sourceHandle?: string | null;
  targetHandle?: string | null;
  label?: string;
  animated?: boolean;
}

export interface StrategyGraph {
  nodes: StrategyNode[];
  edges: StrategyEdge[];
}

export interface StrategyGlobalConfig {
  symbol: string;
  timeframe: string;
  magicNumber: number;
  riskPercent: number;
  stopLossPips: number;
  takeProfitPips: number;
  trailingStopPips: number;
  maxDailyLossPercent: number;
  maxDrawdownPercent: number;
  maxSpreadPoints: number;
  useNewsFilter: boolean;
  sessionStartHour: number;
  sessionEndHour: number;
  aiModelName: string;
  aiConfidenceThreshold: number;
  slippagePoints: number;
  allowLong: boolean;
  allowShort: boolean;
}

export interface SourceFilesBundle {
  mql5: string;
  mql4: string;
  python: string;
  activeLanguage: 'mql5' | 'mql4' | 'python';
  isCustomEdited: boolean;
}

export interface BacktestConfig {
  symbol: string;
  timeframe: string;
  initialBalance: number;
  barsCount: number;
  spreadPoints: number;
  commissionPerLot: number;
  mode: 'historical' | 'tick_proxy' | 'walk_forward' | 'monte_carlo' | 'optimization';
  walkForwardFolds: number;
  monteCarloRuns: number;
  seed: number;
}

export interface AiConfiguration {
  provider: AiProviderId;
  activeAgent: AiAgentRole;
  model: string;
  temperatureNote: string;
}

export interface StrategyProject {
  id?: number;
  localId: string;
  name: string;
  kind: ProjectKind;
  templateId: string;
  symbol: string;
  timeframe: string;
  description: string;
  strategyConfig: StrategyGlobalConfig;
  graph: StrategyGraph;
  sourceFiles: SourceFilesBundle;
  backtestConfig: BacktestConfig;
  aiConfig: AiConfiguration;
  versionNumber: number;
  updatedAt: string;
}

export interface ValidationIssue {
  id: string;
  severity: 'error' | 'warning' | 'info';
  nodeId?: string;
  message: string;
}

export interface TradeRecord {
  id: number;
  direction: 'LONG' | 'SHORT';
  entryBar: number;
  exitBar: number;
  entryTime: string;
  exitTime: string;
  entryPrice: number;
  exitPrice: number;
  lots: number;
  pnl: number;
  returnPct: number;
  exitReason: 'TP' | 'SL' | 'SIGNAL' | 'MAX_DD' | 'END';
}

export interface EquityPoint {
  time: string;
  bar: number;
  balance: number;
  drawdownPct: number;
}

export interface MonthlyReturnRow {
  month: string;
  trades: number;
  netProfit: number;
  winRate: number;
}

export interface WalkForwardFoldResult {
  fold: number;
  inSampleNetProfit: number;
  outOfSampleNetProfit: number;
  inSampleProfitFactor: number;
  outOfSampleProfitFactor: number;
  outOfSampleTrades: number;
}

export interface MonteCarloSummary {
  runs: number;
  medianEndingBalance: number;
  p5EndingBalance: number;
  p95EndingBalance: number;
  p95MaxDrawdownPct: number;
  ruinProbabilityPct: number;
}

export interface OptimizationCandidate {
  fastPeriod: number;
  slowPeriod: number;
  stopLossPips: number;
  takeProfitPips: number;
  netProfit: number;
  profitFactor: number;
  maxDrawdownPct: number;
  trades: number;
}

export interface BacktestResult {
  dataSource: 'synthetic_ohlcv' | 'uploaded_csv';
  barsProcessed: number;
  initialBalance: number;
  finalBalance: number;
  netProfit: number;
  grossProfit: number;
  grossLoss: number;
  profitFactor: number;
  winRate: number;
  maxDrawdownDollar: number;
  maxDrawdownPct: number;
  recoveryFactor: number;
  sharpeRatio: number;
  sortinoRatio: number;
  totalTrades: number;
  averageTrade: number;
  longTrades: number;
  longWinRate: number;
  longNetProfit: number;
  shortTrades: number;
  shortWinRate: number;
  shortNetProfit: number;
  equityCurve: EquityPoint[];
  trades: TradeRecord[];
  monthlyPerformance: MonthlyReturnRow[];
  walkForward?: WalkForwardFoldResult[];
  monteCarlo?: MonteCarloSummary;
  optimizationTop?: OptimizationCandidate[];
}

export interface CompilerDiagnostic {
  line: number;
  column: number;
  severity: 'error' | 'warning' | 'info';
  code: string;
  message: string;
}

export interface CompileResponse {
  status: 'compiled' | 'compile_failed' | 'bridge_offline';
  bridgeUrl: string | null;
  compilerVersion: string | null;
  diagnostics: CompilerDiagnostic[];
  rawOutput: string;
  executableName?: string;
}

export interface StudioLogEntry {
  id: string;
  timestamp: string;
  level: 'info' | 'warning' | 'error' | 'success';
  category: string;
  message: string;
}

export interface StrategyTemplate {
  id: string;
  name: string;
  category: string;
  kind: ProjectKind;
  description: string;
  symbol: string;
  timeframe: string;
  config: StrategyGlobalConfig;
  graph: StrategyGraph;
}
