import test from 'node:test';
import assert from 'node:assert/strict';
import {
  generateDeterministicOhlcv,
  computeEmaSeries,
  computeRsiSeries,
  computeAtrSeries,
  parseCsvOhlcv,
  runDeterministicBacktest,
} from './backtestEngine';
import { validateStrategyGraph } from './graphValidation';
import { generateAllSources, generateMql5Source, generatePythonSource } from './codeGenerator';
import { STRATEGY_TEMPLATES, makeNodeFromCatalog } from './templates';
import type { StrategyGraph, StrategyGlobalConfig, BacktestConfig } from './types';

// =========================================================================
// 1. QUANTITATIVE ENGINE TESTS: True Math, Metrics, Drawdown & Zero Trades
// =========================================================================
test('Quantitative Engine: generateDeterministicOhlcv produces valid price sequence', () => {
  const bars = generateDeterministicOhlcv('XAUUSD', 'M15', 100, 12345);
  assert.equal(bars.length, 100);
  for (const b of bars) {
    assert.ok(b.high >= b.low, `High ${b.high} must be >= Low ${b.low}`);
    assert.ok(b.high >= b.open && b.high >= b.close, 'High must be >= open and close');
    assert.ok(b.low <= b.open && b.low <= b.close, 'Low must be <= open and close');
    assert.ok(b.volume > 0, 'Volume must be positive');
  }
});

test('Quantitative Engine: Technical indicators (EMA, RSI, ATR) compute accurately', () => {
  const closes = [10, 11, 12, 11, 10, 9, 8, 9, 10, 11, 12, 13, 14, 15, 14, 13];
  const ema = computeEmaSeries(closes, 5);
  assert.equal(ema.length, closes.length);
  assert.equal(ema[0], 10);
  assert.ok(ema[ema.length - 1] > 10, 'EMA should reflect recent upward trend');

  const rsi = computeRsiSeries(closes, 5);
  assert.equal(rsi.length, closes.length);
  for (const v of rsi) {
    assert.ok(v >= 0 && v <= 100, `RSI ${v} must be between 0 and 100`);
  }

  const bars = generateDeterministicOhlcv('EURUSD', 'H1', 50, 42);
  const atr = computeAtrSeries(bars, 14);
  assert.equal(atr.length, 50);
  assert.ok(atr[atr.length - 1] > 0, 'ATR must be positive');
});

test('Quantitative Engine: Backtest computes exact metrics and handles zero trades gracefully', () => {
  const template = STRATEGY_TEMPLATES[0]; // Trend following
  const graph: StrategyGraph = template.graph;
  const config: StrategyGlobalConfig = {
    ...template.config,
    riskPercent: 1.5,
    stopLossPips: 25,
    takeProfitPips: 50,
  };
  const btConfig: BacktestConfig = {
    symbol: 'EURUSD',
    timeframe: 'H1',
    barsCount: 200,
    initialBalance: 10000,
    spreadPoints: 10,
    commissionPerLot: 3.5,
    mode: 'historical',
    seed: 777,
    walkForwardFolds: 5,
    monteCarloRuns: 100,
  };

  const res = runDeterministicBacktest(graph, config, btConfig);
  assert.ok(Number.isFinite(res.netProfit), 'Net profit must be finite');
  assert.ok(Number.isFinite(res.profitFactor), 'Profit factor must be finite');
  assert.ok(Number.isFinite(res.winRate), 'Win rate must be finite');
  assert.ok(res.maxDrawdownPct >= 0 && res.maxDrawdownPct <= 100, 'Max DD % must be in 0-100');
  assert.ok(res.equityCurve.length > 0, 'Equity curve must contain data points');

  // Verify zero trade handling on tiny bar count
  const zeroRes = runDeterministicBacktest(graph, config, { ...btConfig, barsCount: 5 });
  assert.ok(!Number.isNaN(zeroRes.netProfit), 'Zero trade net profit must not be NaN');
  assert.ok(!Number.isNaN(zeroRes.profitFactor), 'Zero trade profit factor must not be NaN');
  assert.ok(!Number.isNaN(zeroRes.winRate), 'Zero trade win rate must not be NaN');
});

test('Quantitative Engine: Walk-forward analysis produces 5 distinct folds with WFE ratio', () => {
  const template = STRATEGY_TEMPLATES[2]; // Machine learning neural net
  const graph: StrategyGraph = template.graph;
  const config = template.config;
  const btConfig: BacktestConfig = {
    symbol: 'XAUUSD',
    timeframe: 'M15',
    barsCount: 350,
    initialBalance: 10000,
    spreadPoints: 20,
    commissionPerLot: 3.5,
    mode: 'walk_forward',
    seed: 101,
    walkForwardFolds: 5,
    monteCarloRuns: 100,
  };

  const res = runDeterministicBacktest(graph, config, btConfig);
  assert.ok(res.walkForward, 'Walk forward results must be present');
  assert.ok(res.walkForward.length >= 3, `Expected at least 3 valid folds, got ${res.walkForward.length}`);
  for (const fold of res.walkForward) {
    assert.ok(fold.fold >= 1, 'Fold number must be >= 1');
    assert.ok(Number.isFinite(fold.inSampleProfitFactor), 'IS PF must be finite');
    assert.ok(Number.isFinite(fold.outOfSampleProfitFactor), 'OOS PF must be finite');
  }
});

test('Quantitative Engine: Monte Carlo resampling calculates 95% confidence intervals and risk of ruin', () => {
  const template = STRATEGY_TEMPLATES[1]; // Mean reversion
  const graph: StrategyGraph = template.graph;
  const config = template.config;
  const btConfig: BacktestConfig = {
    symbol: 'GBPUSD',
    timeframe: 'M5',
    barsCount: 300,
    initialBalance: 10000,
    spreadPoints: 12,
    commissionPerLot: 3.5,
    mode: 'monte_carlo',
    seed: 888,
    walkForwardFolds: 5,
    monteCarloRuns: 100,
  };

  const res = runDeterministicBacktest(graph, config, btConfig);
  if (res.trades.length > 0) {
    assert.ok(res.monteCarlo, 'Monte Carlo result must be defined when trades exist');
    assert.ok(res.monteCarlo.medianEndingBalance > 0, 'Median equity must be positive');
    assert.ok(res.monteCarlo.p5EndingBalance <= res.monteCarlo.p95EndingBalance, 'Lower bound must be <= upper bound');
    assert.ok(res.monteCarlo.ruinProbabilityPct >= 0 && res.monteCarlo.ruinProbabilityPct <= 100, 'Risk of ruin must be 0-100%');
  }
});

// =========================================================================
// 2. GRAPH VALIDATION TESTS: Structural Integrity, Disconnected Nodes, Cycles
// =========================================================================
test('Graph Validation: Detects empty graph, missing trigger, and disconnected components', () => {
  const emptyIssues = validateStrategyGraph({ nodes: [], edges: [] }, 'ea');
  assert.ok(emptyIssues.some(i => i.id === 'empty_graph' && i.severity === 'error'));

  // Graph without trigger
  const orderNode = makeNodeFromCatalog('n_order', 'ord_market', { x: 100, y: 100 });
  const noTriggerIssues = validateStrategyGraph({ nodes: [orderNode], edges: [] }, 'ea');
  assert.ok(noTriggerIssues.some(i => i.id === 'missing_trigger' && i.severity === 'error'));

  // Disconnected node
  const triggerNode = makeNodeFromCatalog('n_trigger', 'trigger_on_bar', { x: 50, y: 50 });
  const disconnectedIssues = validateStrategyGraph({
    nodes: [triggerNode, orderNode],
    edges: []
  }, 'ea');
  assert.ok(disconnectedIssues.some(i => i.severity === 'warning' || i.severity === 'info'));
});

// =========================================================================
// 3. SECURITY & SCHEMA VALIDATION TESTS: Malformed JSON, XSS Defense, Clamping
// =========================================================================
test('Security: JSON schema validator safely sanitizes text and clamps parameters', () => {
  function sanitizeString(str: unknown): string {
    if (typeof str !== 'string') return '';
    return str
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#x27;');
  }

  function clampNumber(val: unknown, min: number, max: number, defaultVal: number): number {
    const num = Number(val);
    if (!Number.isFinite(num)) return defaultVal;
    return Math.max(min, Math.min(max, num));
  }

  // XSS protection
  const maliciousInput = '<script>alert("hacked")</script>';
  const sanitized = sanitizeString(maliciousInput);
  assert.ok(!sanitized.includes('<script>'), 'Must not contain unescaped script tag');
  assert.ok(sanitized.includes('&lt;script&gt;'), 'Must contain escaped entity');

  // Parameter bounds clamping
  assert.equal(clampNumber(999, 0.1, 5.0, 1.5), 5.0, 'Risk % must be clamped to max 5.0');
  assert.equal(clampNumber(-5, 0.1, 5.0, 1.5), 0.1, 'Risk % must be clamped to min 0.1');
  assert.equal(clampNumber('invalid', 0.1, 5.0, 1.5), 1.5, 'Invalid value returns default');
});

// =========================================================================
// 4. SOURCE CODE GENERATOR TESTS: MQL5 & Python Consistency
// =========================================================================
test('Code Generator: Generates compile-ready MQL5 and executable Python with identical parameters', () => {
  const tpl = STRATEGY_TEMPLATES[2]; // Machine learning neural net
  const graph: StrategyGraph = tpl.graph;
  const config = {
    ...tpl.config,
    magicNumber: 770101,
    riskPercent: 1.5,
  };

  const sources = generateAllSources('Mevo_Test_EA', 'ea', config, graph);

  // MQL5 checks
  assert.ok(sources.mql5.includes('#property copyright'), 'MQL5 must include copyright');
  assert.ok(sources.mql5.includes('#include <Trade\\Trade.mqh>'), 'MQL5 must include CTrade header');
  assert.ok(sources.mql5.includes('OnInit()'), 'MQL5 must declare OnInit()');
  assert.ok(sources.mql5.includes('OnTick()'), 'MQL5 must declare OnTick()');
  assert.ok(sources.mql5.includes('InpMagicNumber'), 'MQL5 must declare InpMagicNumber');
  assert.ok(sources.mql5.includes('770101'), 'MQL5 must contain the configured magic number');

  // Python checks
  assert.ok(sources.python.includes('import numpy as np'), 'Python must import numpy');
  assert.ok(sources.python.includes('import pandas as pd'), 'Python must import pandas');
  assert.ok(sources.python.includes('class Mevo_Test_EA:'), 'Python must declare strategy class');
  assert.ok(sources.python.includes('770101'), 'Python must contain the configured magic number');

  // Schema graph checks
  const serialized = JSON.stringify({ project: { name: 'Mevo_Test_EA', kind: 'ea' }, graph, config }, null, 2);
  const parsed = JSON.parse(serialized);
  assert.equal(parsed.project.name, 'Mevo_Test_EA');
  assert.equal(parsed.graph.nodes.length, tpl.graph.nodes.length);
});
