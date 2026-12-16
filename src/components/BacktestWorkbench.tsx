import React, { useEffect, useRef, useState } from 'react';
import { AreaSeries, createChart, ColorType } from 'lightweight-charts';
import { Play, Upload, BarChart3, CheckCircle2 } from 'lucide-react';
import { parseCsvOhlcv, type OhlcvBar } from '../core/backtestEngine';
import type { BacktestConfig, BacktestResult, StrategyGlobalConfig } from '../core/types';

interface BacktestWorkbenchProps {
  config: BacktestConfig;
  strategyConfig: StrategyGlobalConfig;
  result: BacktestResult | null;
  customBars: OhlcvBar[] | null;
  onUpdateConfig: (patch: Partial<BacktestConfig>) => void;
  onUploadCsvBars: (bars: OhlcvBar[], fileName: string) => void;
  onClearCsvBars: () => void;
  onRunBacktest: () => void;
  onApplyOptimizedParams: (patch: Partial<StrategyGlobalConfig>) => void;
}

export const BacktestWorkbench: React.FC<BacktestWorkbenchProps> = ({
  config,
  result,
  customBars,
  onUpdateConfig,
  onUploadCsvBars,
  onClearCsvBars,
  onRunBacktest,
  onApplyOptimizedParams,
}) => {
  const chartContainerRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [csvError, setCsvError] = useState<string | null>(null);
  const [csvFileName, setCsvFileName] = useState<string | null>(null);
  const [activeSubTab, setActiveSubTab] = useState<'overview' | 'trades' | 'monthly' | 'advanced'>('overview');

  useEffect(() => {
    if (!result || !chartContainerRef.current || result.equityCurve.length === 0) return;

    const chart = createChart(chartContainerRef.current, {
      layout: {
        background: { type: ColorType.Solid, color: '#FFFFFF' },
        textColor: '#655975',
        fontFamily: "'IBM Plex Mono', monospace",
      },
      grid: {
        vertLines: { color: '#F1ECF9' },
        horzLines: { color: '#F1ECF9' },
      },
      width: chartContainerRef.current.clientWidth,
      height: 260,
      rightPriceScale: { borderColor: '#E5DFF0' },
      timeScale: { borderColor: '#E5DFF0' },
    });

    const series = chart.addSeries(AreaSeries, {
      lineColor: '#7350B5',
      topColor: 'rgba(115, 80, 181, 0.28)',
      bottomColor: 'rgba(115, 80, 181, 0.02)',
      lineWidth: 2,
    });

    // Ensure strictly ascending UTCTimestamp seconds for Lightweight Charts
    const baseSec = Math.floor(new Date(result.equityCurve[0].time).getTime() / 1000) || 1735689600;
    const data = result.equityCurve.map((pt, idx) => ({
      time: (baseSec + idx * 3600) as unknown as import('lightweight-charts').UTCTimestamp,
      value: pt.balance,
    }));
    series.setData(data);
    chart.timeScale().fitContent();

    const handleResize = () => {
      if (chartContainerRef.current) {
        chart.applyOptions({ width: chartContainerRef.current.clientWidth });
      }
    };
    window.addEventListener('resize', handleResize);

    return () => {
      window.removeEventListener('resize', handleResize);
      chart.remove();
    };
  }, [result]);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      setCsvError(null);
      const text = await file.text();
      const parsed = parseCsvOhlcv(text);
      setCsvFileName(file.name);
      onUploadCsvBars(parsed, file.name);
    } catch (err) {
      setCsvError(err instanceof Error ? err.message : 'Failed to parse CSV');
    }
    e.target.value = '';
  };

  return (
    <div className="flex flex-col h-full bg-[#F7F5FA] overflow-y-auto">
      {/* Configuration Header */}
      <div className="px-5 py-3 bg-white border-b border-[#E5DFF0] flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-wrap items-end gap-3 text-xs">
          <div>
            <label htmlFor="bt-mode" className="block text-[11px] text-[#655975] mb-1">
              Analysis Mode
            </label>
            <select
              id="bt-mode"
              value={config.mode}
              onChange={(e) => onUpdateConfig({ mode: e.target.value as BacktestConfig['mode'] })}
              className="px-2.5 py-1.5 rounded border border-[#E5DFF0] bg-[#FAF8FD] font-medium text-[#1B1324]"
            >
              <option value="historical">Historical Simulation</option>
              <option value="tick_proxy">Tick-Level Proxy</option>
              <option value="walk_forward">Walk-Forward Analysis</option>
              <option value="monte_carlo">Monte Carlo Bootstrap</option>
              <option value="optimization">Parameter Optimization</option>
            </select>
          </div>

          <div>
            <label htmlFor="bt-bal" className="block text-[11px] text-[#655975] mb-1">
              Initial Balance ($)
            </label>
            <input
              id="bt-bal"
              type="number"
              min={100}
              step={500}
              value={config.initialBalance}
              onChange={(e) => onUpdateConfig({ initialBalance: Number(e.target.value) || 10000 })}
              className="w-28 px-2.5 py-1.5 rounded border border-[#E5DFF0] bg-[#FAF8FD] font-mono text-xs"
            />
          </div>

          <div>
            <label htmlFor="bt-bars" className="block text-[11px] text-[#655975] mb-1">
              Sample Bars
            </label>
            <input
              id="bt-bars"
              type="number"
              min={100}
              max={5000}
              step={100}
              value={config.barsCount}
              onChange={(e) => onUpdateConfig({ barsCount: Number(e.target.value) || 600 })}
              className="w-24 px-2.5 py-1.5 rounded border border-[#E5DFF0] bg-[#FAF8FD] font-mono text-xs"
            />
          </div>

          <div>
            <label htmlFor="bt-spread" className="block text-[11px] text-[#655975] mb-1">
              Spread (pts)
            </label>
            <input
              id="bt-spread"
              type="number"
              min={0}
              max={200}
              value={config.spreadPoints}
              onChange={(e) => onUpdateConfig({ spreadPoints: Number(e.target.value) || 12 })}
              className="w-20 px-2.5 py-1.5 rounded border border-[#E5DFF0] bg-[#FAF8FD] font-mono text-xs"
            />
          </div>

          <div>
            <label htmlFor="bt-seed" className="block text-[11px] text-[#655975] mb-1">
              Market Seed
            </label>
            <input
              id="bt-seed"
              type="number"
              value={config.seed}
              onChange={(e) => onUpdateConfig({ seed: Number(e.target.value) || 4207 })}
              className="w-24 px-2.5 py-1.5 rounded border border-[#E5DFF0] bg-[#FAF8FD] font-mono text-xs"
            />
          </div>
        </div>

        <div className="flex items-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept=".csv,.txt"
            className="hidden"
            onChange={handleFileChange}
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded border border-[#E5DFF0] bg-white hover:bg-[#FAF8FD] text-xs font-medium text-[#251A30] cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5 text-[#7350B5]" />
            <span>{customBars ? `CSV: ${csvFileName}` : 'Import OHLCV CSV'}</span>
          </button>

          {customBars && (
            <button
              type="button"
              onClick={() => {
                setCsvFileName(null);
                onClearCsvBars();
              }}
              className="px-2 py-1.5 text-xs text-[#655975] hover:text-[#251A30] cursor-pointer"
            >
              Use Synthetic
            </button>
          )}

          <button
            type="button"
            onClick={onRunBacktest}
            className="flex items-center gap-1.5 px-4 py-1.5 rounded bg-[#7350B5] hover:bg-[#8462C5] text-white text-xs font-semibold cursor-pointer"
          >
            <Play className="w-3.5 h-3.5" />
            <span>Run Simulation</span>
          </button>
        </div>
      </div>

      {csvError && (
        <div className="mx-5 mt-3 px-3 py-2 rounded border border-red-200 bg-red-50 text-xs text-red-700">
          {csvError}
        </div>
      )}

      {!result ? (
        <div className="flex-1 flex flex-col items-center justify-center p-10 text-center">
          <BarChart3 className="w-10 h-10 text-[#A985E6] mb-3" />
          <h3 className="font-display text-base font-semibold text-[#251A30]">
            Ready to Simulate Strategy Graph
          </h3>
          <p className="text-xs text-[#655975] max-w-md mt-1 leading-relaxed">
            Execute deterministic OHLCV historical simulation, Walk-Forward validation, Monte Carlo trade resampling, or parameter grid optimization directly from your visual node graph.
          </p>
          <button
            type="button"
            onClick={onRunBacktest}
            className="mt-4 px-4 py-2 rounded-md bg-[#7350B5] text-white text-xs font-semibold hover:bg-[#8462C5] cursor-pointer"
          >
            Run Initial Backtest
          </button>
        </div>
      ) : (
        <div className="p-5 space-y-5">
          {/* Honest Data Source Notice */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#655975]">
            <div>
              Data Source:{' '}
              <span className="font-semibold text-[#251A30]">
                {result.dataSource === 'uploaded_csv'
                  ? `Uploaded Historical CSV (${result.barsProcessed} bars)`
                  : `Deterministic Benchmark OHLCV Series (Seed ${config.seed} · ${result.barsProcessed} bars)`}
              </span>
            </div>
            <div className="font-mono tabular-nums">
              {config.symbol} · {config.timeframe} · Mode: {config.mode}
            </div>
          </div>

          {/* Primary KPI Strip */}
          <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-3">
            {[
              {
                label: 'Net Profit',
                value: `${result.netProfit >= 0 ? '+' : ''}$${result.netProfit.toFixed(2)}`,
                tone: result.netProfit >= 0 ? 'text-emerald-700' : 'text-red-700',
              },
              {
                label: 'Profit Factor',
                value: result.profitFactor.toFixed(2),
                tone: result.profitFactor >= 1.2 ? 'text-[#251A30]' : 'text-amber-700',
              },
              {
                label: 'Win Rate',
                value: `${result.winRate.toFixed(1)}%`,
                tone: 'text-[#251A30]',
              },
              {
                label: 'Max Drawdown',
                value: `${result.maxDrawdownPct.toFixed(2)}% ($${result.maxDrawdownDollar.toFixed(0)})`,
                tone: 'text-red-700',
              },
              {
                label: 'Sharpe / Sortino',
                value: `${result.sharpeRatio.toFixed(2)} / ${result.sortinoRatio.toFixed(2)}`,
                tone: 'text-[#251A30]',
              },
              {
                label: 'Total Trades',
                value: `${result.totalTrades} (Avg $${result.averageTrade.toFixed(2)})`,
                tone: 'text-[#251A30]',
              },
            ].map((kpi) => (
              <div
                key={kpi.label}
                className="bg-white border border-[#E5DFF0] rounded-lg px-3.5 py-3"
              >
                <div className="text-[11px] text-[#655975]">{kpi.label}</div>
                <div className={`font-mono tabular-nums text-sm font-semibold mt-1 ${kpi.tone}`}>
                  {kpi.value}
                </div>
              </div>
            ))}
          </div>

          {/* Equity Curve Chart */}
          <div className="bg-white border border-[#E5DFF0] rounded-lg p-4">
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-display text-xs font-semibold text-[#251A30]">
                Account Equity Curve
              </h3>
              <span className="font-mono text-xs text-[#655975] tabular-nums">
                Start ${result.initialBalance.toFixed(2)} · End ${result.finalBalance.toFixed(2)}
              </span>
            </div>
            <div ref={chartContainerRef} className="w-full h-[260px]" />
          </div>

          {/* Sub-tabs for Metrics, Monthly, Trades, Walk-Forward/MC/Optimization */}
          <div className="bg-white border border-[#E5DFF0] rounded-lg overflow-hidden">
            <div className="px-4 py-2 border-b border-[#EFEBF7] bg-[#FAF8FD] flex items-center gap-2">
              {(
                [
                  { id: 'overview', label: 'Long / Short & Risk Metrics' },
                  { id: 'monthly', label: 'Monthly Performance' },
                  { id: 'trades', label: `Trade Ledger (${result.trades.length})` },
                  { id: 'advanced', label: 'Walk-Forward / Monte Carlo / Optimization' },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setActiveSubTab(t.id)}
                  className={`px-3 py-1.5 rounded text-xs font-medium cursor-pointer ${
                    activeSubTab === t.id
                      ? 'bg-[#7350B5] text-white'
                      : 'text-[#655975] hover:text-[#251A30]'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <div className="p-4">
              {activeSubTab === 'overview' && (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
                  <div className="space-y-2 border border-[#EFEBF7] rounded-md p-3">
                    <div className="font-semibold text-[#251A30]">Profit & Loss Breakdown</div>
                    <div className="flex justify-between">
                      <span className="text-[#655975]">Gross Profit</span>
                      <span className="font-mono text-emerald-700">${result.grossProfit.toFixed(2)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[#655975]">Gross Loss</span>
                      <span className="font-mono text-red-700">-${result.grossLoss.toFixed(2)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[#655975]">Recovery Factor</span>
                      <span className="font-mono">{result.recoveryFactor.toFixed(2)}</span>
                    </div>
                  </div>

                  <div className="space-y-2 border border-[#EFEBF7] rounded-md p-3">
                    <div className="font-semibold text-[#251A30]">Long Positions</div>
                    <div className="flex justify-between">
                      <span className="text-[#655975]">Long Trades</span>
                      <span className="font-mono">{result.longTrades}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[#655975]">Long Win Rate</span>
                      <span className="font-mono">{result.longWinRate.toFixed(1)}%</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[#655975]">Long Net Profit</span>
                      <span className="font-mono">${result.longNetProfit.toFixed(2)}</span>
                    </div>
                  </div>

                  <div className="space-y-2 border border-[#EFEBF7] rounded-md p-3">
                    <div className="font-semibold text-[#251A30]">Short Positions</div>
                    <div className="flex justify-between">
                      <span className="text-[#655975]">Short Trades</span>
                      <span className="font-mono">{result.shortTrades}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[#655975]">Short Win Rate</span>
                      <span className="font-mono">{result.shortWinRate.toFixed(1)}%</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[#655975]">Short Net Profit</span>
                      <span className="font-mono">${result.shortNetProfit.toFixed(2)}</span>
                    </div>
                  </div>
                </div>
              )}

              {activeSubTab === 'monthly' && (
                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-left">
                    <thead className="border-b border-[#EFEBF7] text-[#655975]">
                      <tr>
                        <th className="py-2 pr-4">Month</th>
                        <th className="py-2 pr-4 text-right">Trades</th>
                        <th className="py-2 pr-4 text-right">Win Rate</th>
                        <th className="py-2 text-right">Net Profit</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F5F2FA] font-mono tabular-nums">
                      {result.monthlyPerformance.length === 0 ? (
                        <tr>
                          <td colSpan={4} className="py-4 text-center text-[#655975] font-sans">
                            No closed trades in this sample window.
                          </td>
                        </tr>
                      ) : (
                        result.monthlyPerformance.map((row) => (
                          <tr key={row.month} className="h-9">
                            <td className="pr-4">{row.month}</td>
                            <td className="pr-4 text-right">{row.trades}</td>
                            <td className="pr-4 text-right">{row.winRate.toFixed(1)}%</td>
                            <td
                              className={`text-right font-semibold ${
                                row.netProfit >= 0 ? 'text-emerald-700' : 'text-red-700'
                              }`}
                            >
                              ${row.netProfit.toFixed(2)}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              )}

              {activeSubTab === 'trades' && (
                <div className="overflow-x-auto max-h-72 overflow-y-auto">
                  <table className="w-full text-xs text-left">
                    <thead className="border-b border-[#EFEBF7] text-[#655975] sticky top-0 bg-white">
                      <tr>
                        <th className="py-2 pr-3">#</th>
                        <th className="py-2 pr-3">Side</th>
                        <th className="py-2 pr-3">Entry Time</th>
                        <th className="py-2 pr-3 text-right">Entry</th>
                        <th className="py-2 pr-3 text-right">Exit</th>
                        <th className="py-2 pr-3 text-right">Lots</th>
                        <th className="py-2 pr-3">Reason</th>
                        <th className="py-2 text-right">Net PnL</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F5F2FA] font-mono tabular-nums">
                      {result.trades.map((t) => (
                        <tr key={t.id} className="h-9 hover:bg-[#FAF8FD]">
                          <td className="pr-3">{t.id}</td>
                          <td
                            className={`pr-3 font-semibold ${
                              t.direction === 'LONG' ? 'text-emerald-700' : 'text-amber-700'
                            }`}
                          >
                            {t.direction}
                          </td>
                          <td className="pr-3 text-[#655975]">{t.entryTime.slice(0, 16).replace('T', ' ')}</td>
                          <td className="pr-3 text-right">{t.entryPrice.toFixed(5)}</td>
                          <td className="pr-3 text-right">{t.exitPrice.toFixed(5)}</td>
                          <td className="pr-3 text-right">{t.lots.toFixed(2)}</td>
                          <td className="pr-3">{t.exitReason}</td>
                          <td
                            className={`text-right font-semibold ${
                              t.pnl >= 0 ? 'text-emerald-700' : 'text-red-700'
                            }`}
                          >
                            {t.pnl >= 0 ? '+' : ''}${t.pnl.toFixed(2)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {activeSubTab === 'advanced' && (
                <div className="space-y-4 text-xs">
                  {result.walkForward && (
                    <div>
                      <h4 className="font-semibold text-[#251A30] mb-2">Walk-Forward Split Results</h4>
                      <table className="w-full text-left">
                        <thead className="border-b border-[#EFEBF7] text-[#655975]">
                          <tr>
                            <th className="py-1.5">Fold</th>
                            <th className="py-1.5 text-right">In-Sample PnL</th>
                            <th className="py-1.5 text-right">Out-of-Sample PnL</th>
                            <th className="py-1.5 text-right">OOS Profit Factor</th>
                            <th className="py-1.5 text-right">OOS Trades</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#F5F2FA] font-mono tabular-nums">
                          {result.walkForward.map((f) => (
                            <tr key={f.fold} className="h-8">
                              <td>Fold {f.fold}</td>
                              <td className="text-right">${f.inSampleNetProfit.toFixed(2)}</td>
                              <td className="text-right">${f.outOfSampleNetProfit.toFixed(2)}</td>
                              <td className="text-right">{f.outOfSampleProfitFactor.toFixed(2)}</td>
                              <td className="text-right">{f.outOfSampleTrades}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}

                  {result.monteCarlo && (
                    <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
                      <div className="p-3 rounded border border-[#EFEBF7]">
                        <div className="text-[#655975]">Simulations</div>
                        <div className="font-mono font-semibold mt-1">{result.monteCarlo.runs}</div>
                      </div>
                      <div className="p-3 rounded border border-[#EFEBF7]">
                        <div className="text-[#655975]">Median Ending</div>
                        <div className="font-mono font-semibold mt-1">${result.monteCarlo.medianEndingBalance.toFixed(2)}</div>
                      </div>
                      <div className="p-3 rounded border border-[#EFEBF7]">
                        <div className="text-[#655975]">5th Percentile</div>
                        <div className="font-mono font-semibold mt-1">${result.monteCarlo.p5EndingBalance.toFixed(2)}</div>
                      </div>
                      <div className="p-3 rounded border border-[#EFEBF7]">
                        <div className="text-[#655975]">95th Percentile</div>
                        <div className="font-mono font-semibold mt-1">${result.monteCarlo.p95EndingBalance.toFixed(2)}</div>
                      </div>
                      <div className="p-3 rounded border border-[#EFEBF7]">
                        <div className="text-[#655975]">95th Max DD</div>
                        <div className="font-mono font-semibold mt-1 text-red-700">
                          {result.monteCarlo.p95MaxDrawdownPct.toFixed(2)}%
                        </div>
                      </div>
                    </div>
                  )}

                  {result.optimizationTop && (
                    <div>
                      <h4 className="font-semibold text-[#251A30] mb-2">
                        Parameter Optimization Top Candidates
                      </h4>
                      <table className="w-full text-left">
                        <thead className="border-b border-[#EFEBF7] text-[#655975]">
                          <tr>
                            <th className="py-1.5">EMA Fast/Slow</th>
                            <th className="py-1.5">SL / TP (pips)</th>
                            <th className="py-1.5 text-right">Net Profit</th>
                            <th className="py-1.5 text-right">PF</th>
                            <th className="py-1.5 text-right">Max DD</th>
                            <th className="py-1.5 text-right">Action</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#F5F2FA] font-mono tabular-nums">
                          {result.optimizationTop.map((cand, idx) => (
                            <tr key={idx} className="h-9">
                              <td>
                                {cand.fastPeriod} / {cand.slowPeriod}
                              </td>
                              <td>
                                {cand.stopLossPips} / {cand.takeProfitPips}
                              </td>
                              <td className="text-right">${cand.netProfit.toFixed(2)}</td>
                              <td className="text-right">{cand.profitFactor.toFixed(2)}</td>
                              <td className="text-right">{cand.maxDrawdownPct.toFixed(2)}%</td>
                              <td className="text-right">
                                <button
                                  type="button"
                                  onClick={() =>
                                    onApplyOptimizedParams({
                                      stopLossPips: cand.stopLossPips,
                                      takeProfitPips: cand.takeProfitPips,
                                    })
                                  }
                                  className="inline-flex items-center gap-1 px-2 py-1 rounded bg-[#F3EEFC] text-[#5B3B96] hover:bg-[#E7DDFB] font-sans cursor-pointer"
                                >
                                  <CheckCircle2 className="w-3 h-3" />
                                  <span>Apply SL/TP</span>
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}

                  {!result.walkForward && !result.monteCarlo && !result.optimizationTop && (
                    <p className="text-[#655975]">
                      Select &ldquo;Walk-Forward Analysis&rdquo;, &ldquo;Monte Carlo Bootstrap&rdquo;, or &ldquo;Parameter Optimization&rdquo; in the Analysis Mode selector above and click &ldquo;Run Simulation&rdquo;.
                    </p>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
