import React, { useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Bot,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Sparkles,
  Wand2,
} from 'lucide-react';
import type {
  AiAgentRole,
  AiProviderId,
  StudioLogEntry,
  ValidationIssue,
} from '../core/types';

export interface GeneratedGraphPayload {
  strategyName: string;
  description: string;
  symbol?: string;
  timeframe?: string;
  riskPercent?: number;
  stopLossPips?: number;
  takeProfitPips?: number;
  nodes: Array<{
    id: string;
    catalogId: string;
    label?: string;
    x: number;
    y: number;
    paramsJson?: string;
  }>;
  edges: Array<{ source: string; target: string }>;
  explanation: string;
}

interface BottomAiDiagnosticsPanelProps {
  isOpen: boolean;
  onToggleOpen: () => void;
  provider: AiProviderId;
  agent: AiAgentRole;
  onProviderChange: (p: AiProviderId) => void;
  onAgentChange: (a: AiAgentRole) => void;
  onRunAiAction: (
    action: 'generate_graph' | 'analyze' | 'optimize' | 'explain' | 'audit',
    prompt: string,
  ) => Promise<void>;
  isAiLoading: boolean;
  aiResponseText: string | null;
  aiErrorText: string | null;
  pendingGeneratedGraph: GeneratedGraphPayload | null;
  onApplyGeneratedGraph: () => void;
  validationIssues: ValidationIssue[];
  onFocusNode: (nodeId: string) => void;
  logs: StudioLogEntry[];
}

const AGENTS: Array<{ id: AiAgentRole; label: string }> = [
  { id: 'strategy_architect', label: '1. Strategy Architect' },
  { id: 'mql5_developer', label: '2. MQL5 Developer' },
  { id: 'python_developer', label: '3. Python Developer' },
  { id: 'quantitative_analyst', label: '4. Quantitative Analyst' },
  { id: 'risk_analyst', label: '5. Risk Analyst' },
  { id: 'code_auditor', label: '6. Code Auditor' },
  { id: 'optimization_agent', label: '7. Optimization Agent' },
];

export const BottomAiDiagnosticsPanel: React.FC<BottomAiDiagnosticsPanelProps> = ({
  isOpen,
  onToggleOpen,
  provider,
  agent,
  onProviderChange,
  onAgentChange,
  onRunAiAction,
  isAiLoading,
  aiResponseText,
  aiErrorText,
  pendingGeneratedGraph,
  onApplyGeneratedGraph,
  validationIssues,
  onFocusNode,
  logs,
}) => {
  const [activeTab, setActiveTab] = useState<'ai' | 'validation' | 'logs'>('ai');
  const [prompt, setPrompt] = useState(
    'Build an H1 EURUSD trend-following Expert Advisor using EMA 21/55 crossover, ADX > 25 confirmation, 1% equity risk sizing, and ATR trailing stop.',
  );

  const errorCount = validationIssues.filter((i) => i.severity === 'error').length;
  const warningCount = validationIssues.filter((i) => i.severity === 'warning').length;

  return (
    <section
      aria-label="AI Strategy Studio and Diagnostics"
      className="bg-white border-t border-[#E5DFF0] shrink-0 flex flex-col"
    >
      {/* Drawer Header Bar */}
      <div className="h-9 px-4 bg-[#FAF8FD] border-b border-[#EFEBF7] flex items-center justify-between gap-4 text-xs">
        <div className="flex items-center gap-1" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'ai'}
            onClick={() => {
              setActiveTab('ai');
              if (!isOpen) onToggleOpen();
            }}
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded font-medium cursor-pointer ${
              activeTab === 'ai' && isOpen
                ? 'bg-[#7350B5] text-white'
                : 'text-[#251A30] hover:bg-[#EFEBF7]'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>AI Strategy Studio</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'validation'}
            onClick={() => {
              setActiveTab('validation');
              if (!isOpen) onToggleOpen();
            }}
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded font-medium cursor-pointer ${
              activeTab === 'validation' && isOpen
                ? 'bg-[#7350B5] text-white'
                : 'text-[#251A30] hover:bg-[#EFEBF7]'
            }`}
          >
            <span>Graph Diagnostics</span>
            <span className="font-mono text-[11px]">
              ({errorCount} err · {warningCount} warn)
            </span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'logs'}
            onClick={() => {
              setActiveTab('logs');
              if (!isOpen) onToggleOpen();
            }}
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded font-medium cursor-pointer ${
              activeTab === 'logs' && isOpen
                ? 'bg-[#7350B5] text-white'
                : 'text-[#251A30] hover:bg-[#EFEBF7]'
            }`}
          >
            <span>Activity Log ({logs.length})</span>
          </button>
        </div>

        <button
          type="button"
          onClick={onToggleOpen}
          aria-expanded={isOpen}
          aria-label={isOpen ? 'Collapse bottom panel' : 'Expand bottom panel'}
          className="flex items-center gap-1 text-[#655975] hover:text-[#251A30] cursor-pointer"
        >
          <span>{isOpen ? 'Collapse' : 'Expand'}</span>
          {isOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
        </button>
      </div>

      {/* Collapsible Content */}
      {isOpen && (
        <div className="h-60 overflow-y-auto p-3.5 bg-white">
          {activeTab === 'ai' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 h-full">
              {/* Left Prompt & Controls */}
              <div className="lg:col-span-5 flex flex-col gap-2.5">
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div>
                    <label htmlFor="ai-provider-select" className="block text-[11px] text-[#655975] mb-0.5">
                      AI Provider
                    </label>
                    <select
                      id="ai-provider-select"
                      value={provider}
                      onChange={(e) => onProviderChange(e.target.value as AiProviderId)}
                      className="w-full px-2 py-1 rounded border border-[#E5DFF0] bg-[#FAF8FD] text-xs"
                    >
                      <option value="gemini">Google Gemini</option>
                      <option value="openai">OpenAI (Server Key)</option>
                      <option value="anthropic">Anthropic (Server Key)</option>
                    </select>
                  </div>
                  <div>
                    <label htmlFor="ai-agent-select" className="block text-[11px] text-[#655975] mb-0.5">
                      Specialized Agent
                    </label>
                    <select
                      id="ai-agent-select"
                      value={agent}
                      onChange={(e) => onAgentChange(e.target.value as AiAgentRole)}
                      className="w-full px-2 py-1 rounded border border-[#E5DFF0] bg-[#FAF8FD] text-xs"
                    >
                      {AGENTS.map((ag) => (
                        <option key={ag.id} value={ag.id}>
                          {ag.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <textarea
                  value={prompt}
                  onChange={(e) => setPrompt(e.target.value)}
                  rows={3}
                  aria-label="AI strategy prompt"
                  placeholder="Describe entry rules, indicators, ML confidence filters, risk caps, or ask an agent to audit your logic..."
                  className="w-full flex-1 px-2.5 py-2 rounded border border-[#E5DFF0] bg-[#FAF8FD] text-xs text-[#1B1324] resize-none focus:outline-none focus:border-[#7350B5]"
                />

                <div className="flex flex-wrap items-center gap-1.5 text-xs">
                  <button
                    type="button"
                    disabled={isAiLoading}
                    onClick={() => onRunAiAction('generate_graph', prompt)}
                    className="flex items-center gap-1 px-2.5 py-1.5 rounded bg-[#7350B5] hover:bg-[#8462C5] text-white font-medium cursor-pointer disabled:opacity-60"
                  >
                    <Wand2 className="w-3.5 h-3.5" />
                    <span>Generate Graph</span>
                  </button>
                  <button
                    type="button"
                    disabled={isAiLoading}
                    onClick={() => onRunAiAction('analyze', prompt)}
                    className="px-2.5 py-1.5 rounded border border-[#E5DFF0] hover:bg-[#F7F5FA] text-[#251A30] cursor-pointer disabled:opacity-60"
                  >
                    Analyze Logic
                  </button>
                  <button
                    type="button"
                    disabled={isAiLoading}
                    onClick={() => onRunAiAction('optimize', prompt)}
                    className="px-2.5 py-1.5 rounded border border-[#E5DFF0] hover:bg-[#F7F5FA] text-[#251A30] cursor-pointer disabled:opacity-60"
                  >
                    Auto-Optimize
                  </button>
                  <button
                    type="button"
                    disabled={isAiLoading}
                    onClick={() => onRunAiAction('explain', prompt)}
                    className="px-2.5 py-1.5 rounded border border-[#E5DFF0] hover:bg-[#F7F5FA] text-[#251A30] cursor-pointer disabled:opacity-60"
                  >
                    Explain Code
                  </button>
                  <button
                    type="button"
                    disabled={isAiLoading}
                    onClick={() => onRunAiAction('audit', prompt)}
                    className="px-2.5 py-1.5 rounded border border-[#E5DFF0] hover:bg-[#F7F5FA] text-[#251A30] cursor-pointer disabled:opacity-60"
                  >
                    Audit Code
                  </button>
                </div>
              </div>

              {/* Right AI Response Output */}
              <div className="lg:col-span-7 border border-[#E5DFF0] rounded-lg bg-[#FAF8FD] p-3 flex flex-col overflow-hidden">
                <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#EFEBF7] text-xs">
                  <div className="flex items-center gap-1.5 font-semibold text-[#251A30]">
                    <Bot className="w-3.5 h-3.5 text-[#7350B5]" />
                    <span>Agent Output</span>
                  </div>
                  {pendingGeneratedGraph && (
                    <button
                      type="button"
                      onClick={onApplyGeneratedGraph}
                      className="flex items-center gap-1 px-2.5 py-1 rounded bg-[#251A30] text-white hover:bg-[#3A294B] text-[11px] font-medium cursor-pointer"
                    >
                      <CheckCircle2 className="w-3 h-3 text-[#A985E6]" />
                      <span>Apply Generated Graph ({pendingGeneratedGraph.nodes.length} nodes)</span>
                    </button>
                  )}
                </div>
                <div className="flex-1 overflow-y-auto pt-2 text-xs text-[#1B1324] whitespace-pre-wrap leading-relaxed">
                  {isAiLoading ? (
                    <span className="text-[#7350B5]">Querying {provider} ({agent})...</span>
                  ) : aiErrorText ? (
                    <div className="text-red-700 font-medium">{aiErrorText}</div>
                  ) : aiResponseText ? (
                    aiResponseText
                  ) : (
                    <span className="text-[#655975]">
                      Select an agent role and run &ldquo;Generate Graph&rdquo;, &ldquo;Analyze Logic&rdquo;, &ldquo;Auto-Optimize&rdquo;, &ldquo;Explain Code&rdquo;, or &ldquo;Audit Code&rdquo; via server-side AI integration.
                    </span>
                  )}
                </div>
              </div>
            </div>
          )}

          {activeTab === 'validation' && (
            <div className="space-y-1.5 text-xs">
              {validationIssues.length === 0 ? (
                <div className="flex items-center gap-2 text-emerald-700 py-2">
                  <CheckCircle2 className="w-4 h-4" />
                  <span>All strategy graph nodes and routing edges validated cleanly.</span>
                </div>
              ) : (
                validationIssues.map((iss) => (
                  <div
                    key={iss.id}
                    className="flex items-center justify-between gap-3 px-3 py-2 rounded border border-[#EFEBF7] bg-[#FAF8FD]"
                  >
                    <div className="flex items-center gap-2">
                      {iss.severity === 'error' ? (
                        <AlertCircle className="w-3.5 h-3.5 text-red-600 shrink-0" />
                      ) : (
                        <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                      )}
                      <span className="text-[#1B1324]">{iss.message}</span>
                    </div>
                    {iss.nodeId && (
                      <button
                        type="button"
                        onClick={() => onFocusNode(iss.nodeId!)}
                        className="px-2 py-0.5 rounded border border-[#E5DFF0] bg-white hover:bg-[#F7F5FA] text-[11px] font-mono text-[#7350B5] shrink-0 cursor-pointer"
                      >
                        Select Node
                      </button>
                    )}
                  </div>
                ))
              )}
            </div>
          )}

          {activeTab === 'logs' && (
            <div className="space-y-1 font-mono text-xs">
              {logs.length === 0 ? (
                <p className="text-[#655975] font-sans">No activity events recorded yet.</p>
              ) : (
                logs.map((entry) => (
                  <div key={entry.id} className="flex items-start gap-3 py-1 border-b border-[#F5F2FA]">
                    <span className="text-[#8A7D9B] shrink-0">{entry.timestamp.slice(11, 19)}</span>
                    <span className="uppercase text-[11px] font-semibold text-[#7350B5] w-20 shrink-0">
                      {entry.category}
                    </span>
                    <span
                      className={
                        entry.level === 'error'
                          ? 'text-red-700'
                          : entry.level === 'warning'
                            ? 'text-amber-700'
                            : 'text-[#1B1324]'
                      }
                    >
                      {entry.message}
                    </span>
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      )}
    </section>
  );
};
