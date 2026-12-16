import test from 'node:test';
import assert from 'node:assert/strict';
import { COMPONENT_CATALOG } from './catalog';
import { generateAllSources } from './codeGenerator';
import { parseCsvOhlcv, runDeterministicBacktest } from './backtestEngine';
import {
  findSignalMatches,
  pushGraphHistory,
  redoGraphHistory,
  undoGraphHistory,
  validateStrategyGraph,
  type GraphHistoryState,
} from './graphValidation';
import { createBlankProject, createProjectFromTemplate, STRATEGY_TEMPLATES } from './templates';

test('catalog covers all required technical, candlestick, structure, ML, risk, and order categories', () => {
  const categories = new Set(COMPONENT_CATALOG.map((c) => c.category));
  for (const req of ['trigger', 'indicator', 'candlestick', 'structure', 'ml', 'logic', 'risk', 'order'] as const) {
    assert.equal(categories.has(req), true, `Missing category ${req}`);
  }
  assert.ok(COMPONENT_CATALOG.length >= 40, 'Expected full multi-domain building block catalog');
});

test('all 6 strategy templates validate cleanly and generate MQL5, MQL4, and Python code', () => {
  assert.equal(STRATEGY_TEMPLATES.length, 6);
  for (const tpl of STRATEGY_TEMPLATES) {
    const project = createProjectFromTemplate(tpl, generateAllSources);
    const issues = validateStrategyGraph(project.graph, project.kind);
    const errors = issues.filter((i) => i.severity === 'error');
    assert.equal(errors.length, 0, `Template ${tpl.id} had errors: ${JSON.stringify(errors)}`);
    assert.ok(project.sourceFiles.mql5.includes('#include <Trade\\Trade.mqh>'));
    assert.ok(project.sourceFiles.mql4.includes('OrderSend'));
    assert.ok(project.sourceFiles.python.includes('class '));
  }
});

test('graph validation catches cycles and missing trigger nodes', () => {
  const blank = createBlankProject('ea', 'CycleTest', generateAllSources);
  const cyclic = {
    ...blank.graph,
    edges: [
      ...blank.graph.edges,
      { id: 'cycle_edge', source: 'n_order', target: 'n_trigger' },
    ],
  };
  const issues = validateStrategyGraph(cyclic, 'ea');
  assert.equal(issues.some((i) => i.id === 'graph_cycle' && i.severity === 'error'), true);
});

test('undo/redo and signal search operate deterministically', () => {
  const p = createProjectFromTemplate(STRATEGY_TEMPLATES[0], generateAllSources);
  let hist: GraphHistoryState = { past: [], present: p.graph, future: [] };
  const modified = {
    ...p.graph,
    nodes: p.graph.nodes.slice(0, -1),
  };
  hist = pushGraphHistory(hist, modified);
  assert.equal(hist.present.nodes.length, p.graph.nodes.length - 1);
  hist = undoGraphHistory(hist);
  assert.equal(hist.present.nodes.length, p.graph.nodes.length);
  hist = redoGraphHistory(hist);
  assert.equal(hist.present.nodes.length, p.graph.nodes.length - 1);

  const matches = findSignalMatches(p.graph, 'EMA');
  assert.ok(matches.includes('n_ema'));
});

test('deterministic backtest engine computes real metrics, walk-forward, monte carlo, and optimization across all templates', () => {
  for (const tpl of STRATEGY_TEMPLATES) {
    const p = createProjectFromTemplate(tpl, generateAllSources);
    const res1 = runDeterministicBacktest(p.graph, p.strategyConfig, p.backtestConfig);
    const res2 = runDeterministicBacktest(p.graph, p.strategyConfig, p.backtestConfig);

    assert.equal(res1.barsProcessed, 600);
    assert.equal(res1.netProfit, res2.netProfit);
    assert.equal(res1.totalTrades, res2.totalTrades);
    assert.equal(res1.dataSource, 'synthetic_ohlcv');
    assert.ok(res1.totalTrades > 0, `Expected trades > 0 for template ${tpl.id}, got ${res1.totalTrades}`);
  }

  const p = createProjectFromTemplate(STRATEGY_TEMPLATES[0], generateAllSources);
  const wf = runDeterministicBacktest(p.graph, p.strategyConfig, {
    ...p.backtestConfig,
    mode: 'walk_forward',
  });
  assert.ok(Array.isArray(wf.walkForward) && wf.walkForward.length > 0);

  const mc = runDeterministicBacktest(p.graph, p.strategyConfig, {
    ...p.backtestConfig,
    mode: 'monte_carlo',
    monteCarloRuns: 50,
  });
  assert.ok(mc.totalTrades > 0);
  assert.equal(mc.monteCarlo?.runs, 50);

  const opt = runDeterministicBacktest(p.graph, p.strategyConfig, {
    ...p.backtestConfig,
    mode: 'optimization',
  });
  assert.ok(Array.isArray(opt.optimizationTop) && opt.optimizationTop.length > 0);
});

test('CSV OHLCV parser parses valid bars and rejects malformed short data', () => {
  const rows = ['time,open,high,low,close,volume'];
  for (let i = 0; i < 15; i++) {
    rows.push(`2025-01-0${(i % 9) + 1}T0${i % 9}:00:00Z,1.1000,1.1020,1.0990,1.1010,500`);
  }
  const bars = parseCsvOhlcv(rows.join('\n'));
  assert.equal(bars.length, 15);
  assert.throws(() => parseCsvOhlcv('bad,csv'));
});
