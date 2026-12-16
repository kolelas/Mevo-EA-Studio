import React from 'react';
import { Copy, Sliders, Trash2 } from 'lucide-react';
import { CATEGORY_LABELS, findCatalogItem } from '../core/catalog';
import type { StrategyGlobalConfig, StrategyNode } from '../core/types';

interface RightInspectorPanelProps {
  selectedNode: StrategyNode | null;
  strategyConfig: StrategyGlobalConfig;
  onUpdateNodeParams: (nodeId: string, params: Record<string, number | string | boolean>, label?: string) => void;
  onDuplicateNode: (nodeId: string) => void;
  onDeleteNode: (nodeId: string) => void;
  onUpdateGlobalConfig: (patch: Partial<StrategyGlobalConfig>) => void;
}

const SYMBOLS = ['EURUSD', 'GBPUSD', 'USDJPY', 'XAUUSD', 'EURGBP', 'AUDUSD', 'BTCUSD', 'US30'];
const TIMEFRAMES = ['M1', 'M5', 'M15', 'M30', 'H1', 'H4', 'D1'];
const AI_MODELS = ['gemini-4-hydrogen', 'gemini-4-neon', 'gpt-4o-mini', 'claude-3-5-sonnet'];

export const RightInspectorPanel: React.FC<RightInspectorPanelProps> = ({
  selectedNode,
  strategyConfig,
  onUpdateNodeParams,
  onDuplicateNode,
  onDeleteNode,
  onUpdateGlobalConfig,
}) => {
  const catalogItem = selectedNode ? findCatalogItem(selectedNode.data.catalogId) : undefined;

  return (
    <aside
      aria-label="Parameter Inspector"
      className="w-80 shrink-0 bg-white border-l border-[#E5DFF0] flex flex-col h-full overflow-hidden"
    >
      <div className="px-4 py-3 border-b border-[#E5DFF0] bg-[#FAF8FD] flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Sliders className="w-4 h-4 text-[#7350B5]" />
          <h2 className="font-display text-xs font-semibold text-[#251A30]">
            Parameter Inspector
          </h2>
        </div>
        <span className="font-mono text-[11px] text-[#655975]">
          {selectedNode ? selectedNode.data.shortCode : 'GLOBAL'}
        </span>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-5">
        {/* Context-Sensitive Selected Node Parameters */}
        {selectedNode ? (
          <section className="space-y-3 pb-4 border-b border-[#EFEBF7]">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="text-[11px] text-[#7350B5] font-medium">
                  {CATEGORY_LABELS[selectedNode.data.category]}
                </div>
                <input
                  type="text"
                  aria-label="Selected node title"
                  value={selectedNode.data.label}
                  onChange={(e) =>
                    onUpdateNodeParams(selectedNode.id, selectedNode.data.params, e.target.value)
                  }
                  className="mt-0.5 w-full font-display text-sm font-semibold text-[#251A30] bg-transparent border-b border-transparent focus:border-[#7350B5] focus:outline-none"
                />
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => onDuplicateNode(selectedNode.id)}
                  aria-label="Duplicate selected node"
                  title="Duplicate node"
                  className="p-1.5 rounded border border-[#E5DFF0] text-[#251A30] hover:bg-[#F7F5FA] cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onDeleteNode(selectedNode.id)}
                  aria-label="Delete selected node"
                  title="Delete node"
                  className="p-1.5 rounded border border-[#E5DFF0] text-[#B91C1C] hover:bg-red-50 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {catalogItem && (
              <p className="text-xs text-[#655975] leading-relaxed">{catalogItem.description}</p>
            )}

            <div className="space-y-2.5 pt-1">
              {(catalogItem?.paramSchema ?? []).map((field) => {
                const value = selectedNode.data.params[field.key] ?? field.defaultValue;
                const inputId = `node-${selectedNode.id}-${field.key}`;

                if (field.type === 'boolean') {
                  return (
                    <label
                      key={field.key}
                      htmlFor={inputId}
                      className="flex items-center justify-between gap-2 text-xs text-[#1B1324] py-1 cursor-pointer"
                    >
                      <span>{field.label}</span>
                      <input
                        id={inputId}
                        type="checkbox"
                        checked={Boolean(value)}
                        onChange={(e) =>
                          onUpdateNodeParams(selectedNode.id, {
                            ...selectedNode.data.params,
                            [field.key]: e.target.checked,
                          })
                        }
                        className="accent-[#7350B5] w-4 h-4 cursor-pointer"
                      />
                    </label>
                  );
                }

                if (field.type === 'select') {
                  return (
                    <div key={field.key} className="space-y-1">
                      <label htmlFor={inputId} className="block text-[11px] font-medium text-[#655975]">
                        {field.label}
                      </label>
                      <select
                        id={inputId}
                        value={String(value)}
                        onChange={(e) =>
                          onUpdateNodeParams(selectedNode.id, {
                            ...selectedNode.data.params,
                            [field.key]: e.target.value,
                          })
                        }
                        className="w-full px-2.5 py-1.5 rounded-md border border-[#E5DFF0] bg-[#FAF8FD] text-xs text-[#1B1324] focus:outline-none focus:border-[#7350B5]"
                      >
                        {(field.options ?? []).map((opt) => (
                          <option key={opt} value={opt}>
                            {opt}
                          </option>
                        ))}
                      </select>
                    </div>
                  );
                }

                if (field.type === 'number') {
                  return (
                    <div key={field.key} className="space-y-1">
                      <label htmlFor={inputId} className="block text-[11px] font-medium text-[#655975]">
                        {field.label}
                      </label>
                      <input
                        id={inputId}
                        type="number"
                        min={field.min}
                        max={field.max}
                        step={field.step ?? 1}
                        value={Number(value)}
                        onChange={(e) => {
                          const num = Number(e.target.value);
                          if (Number.isFinite(num)) {
                            onUpdateNodeParams(selectedNode.id, {
                              ...selectedNode.data.params,
                              [field.key]: num,
                            });
                          }
                        }}
                        className="w-full px-2.5 py-1.5 rounded-md border border-[#E5DFF0] bg-[#FAF8FD] font-mono text-xs text-[#1B1324] focus:outline-none focus:border-[#7350B5]"
                      />
                    </div>
                  );
                }

                return (
                  <div key={field.key} className="space-y-1">
                    <label htmlFor={inputId} className="block text-[11px] font-medium text-[#655975]">
                      {field.label}
                    </label>
                    <input
                      id={inputId}
                      type="text"
                      value={String(value)}
                      onChange={(e) =>
                        onUpdateNodeParams(selectedNode.id, {
                          ...selectedNode.data.params,
                          [field.key]: e.target.value,
                        })
                      }
                      className="w-full px-2.5 py-1.5 rounded-md border border-[#E5DFF0] bg-[#FAF8FD] font-mono text-xs text-[#1B1324] focus:outline-none focus:border-[#7350B5]"
                    />
                  </div>
                );
              })}
            </div>
          </section>
        ) : (
          <div className="p-3 rounded-md bg-[#FAF8FD] border border-[#EFEBF7] text-xs text-[#655975]">
            Select any block on the strategy canvas to inspect and tune its node-level parameters.
          </div>
        )}

        {/* Global Execution, Risk & Session Settings */}
        <section className="space-y-3">
          <h3 className="font-display text-xs font-semibold text-[#251A30]">
            Symbol & Timeframe
          </h3>
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label htmlFor="cfg-symbol" className="block text-[11px] text-[#655975] mb-1">
                Trading Symbol
              </label>
              <select
                id="cfg-symbol"
                value={strategyConfig.symbol}
                onChange={(e) => onUpdateGlobalConfig({ symbol: e.target.value })}
                className="w-full px-2 py-1.5 rounded border border-[#E5DFF0] bg-[#FAF8FD] font-mono text-xs text-[#1B1324]"
              >
                {SYMBOLS.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="cfg-tf" className="block text-[11px] text-[#655975] mb-1">
                Timeframe
              </label>
              <select
                id="cfg-tf"
                value={strategyConfig.timeframe}
                onChange={(e) => onUpdateGlobalConfig({ timeframe: e.target.value })}
                className="w-full px-2 py-1.5 rounded border border-[#E5DFF0] bg-[#FAF8FD] font-mono text-xs text-[#1B1324]"
              >
                {TIMEFRAMES.map((tf) => (
                  <option key={tf} value={tf}>
                    {tf}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <h3 className="font-display text-xs font-semibold text-[#251A30] pt-2">
            Risk & Position Management
          </h3>
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label htmlFor="cfg-risk" className="block text-[11px] text-[#655975] mb-1">
                Risk % / Trade
              </label>
              <input
                id="cfg-risk"
                type="number"
                min={0.1}
                max={10}
                step={0.1}
                value={strategyConfig.riskPercent}
                onChange={(e) => onUpdateGlobalConfig({ riskPercent: Number(e.target.value) || 1 })}
                className="w-full px-2 py-1.5 rounded border border-[#E5DFF0] bg-[#FAF8FD] font-mono text-xs"
              />
            </div>
            <div>
              <label htmlFor="cfg-magic" className="block text-[11px] text-[#655975] mb-1">
                Magic Number
              </label>
              <input
                id="cfg-magic"
                type="number"
                value={strategyConfig.magicNumber}
                onChange={(e) => onUpdateGlobalConfig({ magicNumber: Number(e.target.value) || 1001 })}
                className="w-full px-2 py-1.5 rounded border border-[#E5DFF0] bg-[#FAF8FD] font-mono text-xs"
              />
            </div>
            <div>
              <label htmlFor="cfg-sl" className="block text-[11px] text-[#655975] mb-1">
                Stop Loss (pips)
              </label>
              <input
                id="cfg-sl"
                type="number"
                min={5}
                max={1000}
                value={strategyConfig.stopLossPips}
                onChange={(e) => onUpdateGlobalConfig({ stopLossPips: Number(e.target.value) || 20 })}
                className="w-full px-2 py-1.5 rounded border border-[#E5DFF0] bg-[#FAF8FD] font-mono text-xs"
              />
            </div>
            <div>
              <label htmlFor="cfg-tp" className="block text-[11px] text-[#655975] mb-1">
                Take Profit (pips)
              </label>
              <input
                id="cfg-tp"
                type="number"
                min={5}
                max={2000}
                value={strategyConfig.takeProfitPips}
                onChange={(e) => onUpdateGlobalConfig({ takeProfitPips: Number(e.target.value) || 40 })}
                className="w-full px-2 py-1.5 rounded border border-[#E5DFF0] bg-[#FAF8FD] font-mono text-xs"
              />
            </div>
            <div>
              <label htmlFor="cfg-trail" className="block text-[11px] text-[#655975] mb-1">
                Trailing Stop (pips)
              </label>
              <input
                id="cfg-trail"
                type="number"
                min={0}
                max={500}
                value={strategyConfig.trailingStopPips}
                onChange={(e) => onUpdateGlobalConfig({ trailingStopPips: Number(e.target.value) || 0 })}
                className="w-full px-2 py-1.5 rounded border border-[#E5DFF0] bg-[#FAF8FD] font-mono text-xs"
              />
            </div>
            <div>
              <label htmlFor="cfg-maxdd" className="block text-[11px] text-[#655975] mb-1">
                Max Drawdown %
              </label>
              <input
                id="cfg-maxdd"
                type="number"
                min={1}
                max={50}
                step={0.5}
                value={strategyConfig.maxDrawdownPercent}
                onChange={(e) => onUpdateGlobalConfig({ maxDrawdownPercent: Number(e.target.value) || 8 })}
                className="w-full px-2 py-1.5 rounded border border-[#E5DFF0] bg-[#FAF8FD] font-mono text-xs"
              />
            </div>
          </div>

          <h3 className="font-display text-xs font-semibold text-[#251A30] pt-2">
            Sessions, News & AI Guardrails
          </h3>
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label htmlFor="cfg-sess-start" className="block text-[11px] text-[#655975] mb-1">
                Session Start (UTC)
              </label>
              <input
                id="cfg-sess-start"
                type="number"
                min={0}
                max={23}
                value={strategyConfig.sessionStartHour}
                onChange={(e) => onUpdateGlobalConfig({ sessionStartHour: Number(e.target.value) || 0 })}
                className="w-full px-2 py-1.5 rounded border border-[#E5DFF0] bg-[#FAF8FD] font-mono text-xs"
              />
            </div>
            <div>
              <label htmlFor="cfg-sess-end" className="block text-[11px] text-[#655975] mb-1">
                Session End (UTC)
              </label>
              <input
                id="cfg-sess-end"
                type="number"
                min={0}
                max={23}
                value={strategyConfig.sessionEndHour}
                onChange={(e) => onUpdateGlobalConfig({ sessionEndHour: Number(e.target.value) || 23 })}
                className="w-full px-2 py-1.5 rounded border border-[#E5DFF0] bg-[#FAF8FD] font-mono text-xs"
              />
            </div>
            <div>
              <label htmlFor="cfg-spread" className="block text-[11px] text-[#655975] mb-1">
                Max Spread (pts)
              </label>
              <input
                id="cfg-spread"
                type="number"
                min={1}
                max={500}
                value={strategyConfig.maxSpreadPoints}
                onChange={(e) => onUpdateGlobalConfig({ maxSpreadPoints: Number(e.target.value) || 20 })}
                className="w-full px-2 py-1.5 rounded border border-[#E5DFF0] bg-[#FAF8FD] font-mono text-xs"
              />
            </div>
            <div>
              <label htmlFor="cfg-aiconf" className="block text-[11px] text-[#655975] mb-1">
                AI Confidence
              </label>
              <input
                id="cfg-aiconf"
                type="number"
                min={0.5}
                max={0.99}
                step={0.01}
                value={strategyConfig.aiConfidenceThreshold}
                onChange={(e) =>
                  onUpdateGlobalConfig({ aiConfidenceThreshold: Number(e.target.value) || 0.68 })
                }
                className="w-full px-2 py-1.5 rounded border border-[#E5DFF0] bg-[#FAF8FD] font-mono text-xs"
              />
            </div>
          </div>

          <div>
            <label htmlFor="cfg-aimodel" className="block text-[11px] text-[#655975] mb-1">
              AI Studio Model
            </label>
            <select
              id="cfg-aimodel"
              value={strategyConfig.aiModelName}
              onChange={(e) => onUpdateGlobalConfig({ aiModelName: e.target.value })}
              className="w-full px-2 py-1.5 rounded border border-[#E5DFF0] bg-[#FAF8FD] font-mono text-xs"
            >
              {AI_MODELS.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5 pt-1">
            <label className="flex items-center justify-between text-xs text-[#1B1324] cursor-pointer">
              <span>News Event Blackout Filter</span>
              <input
                type="checkbox"
                checked={strategyConfig.useNewsFilter}
                onChange={(e) => onUpdateGlobalConfig({ useNewsFilter: e.target.checked })}
                className="accent-[#7350B5] w-4 h-4"
              />
            </label>
            <label className="flex items-center justify-between text-xs text-[#1B1324] cursor-pointer">
              <span>Allow Long Positions</span>
              <input
                type="checkbox"
                checked={strategyConfig.allowLong}
                onChange={(e) => onUpdateGlobalConfig({ allowLong: e.target.checked })}
                className="accent-[#7350B5] w-4 h-4"
              />
            </label>
            <label className="flex items-center justify-between text-xs text-[#1B1324] cursor-pointer">
              <span>Allow Short Positions</span>
              <input
                type="checkbox"
                checked={strategyConfig.allowShort}
                onChange={(e) => onUpdateGlobalConfig({ allowShort: e.target.checked })}
                className="accent-[#7350B5] w-4 h-4"
              />
            </label>
          </div>
        </section>
      </div>
    </aside>
  );
};
