import React, { useEffect, useRef, useState } from 'react';
import * as monaco from 'monaco-editor';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  GitCompare,
  Play,
  RefreshCw,
  Search,
  Terminal,
} from 'lucide-react';
import EditorWorker from 'monaco-editor/editor/editor.worker.js?worker';
import type { CompileResponse, SourceFilesBundle } from '../core/types';

// Configure Vite-native Monaco web worker
if (typeof window !== 'undefined' && !window.MonacoEnvironment) {
  window.MonacoEnvironment = {
    getWorker() {
      return new EditorWorker();
    },
  };
}

let mqlRegistered = false;
function ensureMqlLanguageRegistered() {
  if (mqlRegistered) return;
  mqlRegistered = true;
  monaco.languages.register({ id: 'mql5' });
  monaco.languages.setMonarchTokensProvider('mql5', {
    keywords: [
      'input', 'extern', 'int', 'double', 'bool', 'string', 'datetime', 'ulong', 'long',
      'void', 'return', 'if', 'else', 'for', 'while', 'continue', 'break', 'true', 'false',
      'const', 'class', 'struct', 'public', 'private', 'enum', 'CTrade', 'MqlDateTime',
    ],
    builtins: [
      'OnInit', 'OnDeinit', 'OnTick', 'OnCalculate', 'iMA', 'iRSI', 'iMACD', 'iBands',
      'iATR', 'iADX', 'iStochastic', 'iCCI', 'CopyBuffer', 'ArraySetAsSeries',
      'SetIndexBuffer', 'SymbolInfoDouble', 'SymbolInfoInteger', 'AccountInfoDouble',
      'IndicatorRelease', 'NormalizeDouble', 'PositionSelectByTicket', 'OrderSend',
      'INVALID_HANDLE', 'INIT_SUCCEEDED', 'INIT_FAILED', 'PRICE_CLOSE', 'MODE_EMA', 'MODE_SMA',
    ],
    tokenizer: {
      root: [
        [/^#\w+.*$/, 'keyword.directive'],
        [/\/\/.*$/, 'comment'],
        [/\/\*/, 'comment', '@comment'],
        [/"([^"\\]|\\.)*"/, 'string'],
        [/\b\d+(\.\d+)?\b/, 'number'],
        [
          /[a-zA-Z_]\w*/,
          {
            cases: {
              '@keywords': 'keyword',
              '@builtins': 'type.identifier',
              '@default': 'identifier',
            },
          },
        ],
      ],
      comment: [
        [/[^/*]+/, 'comment'],
        [/\*\//, 'comment', '@pop'],
        [/[/*]/, 'comment'],
      ],
    },
  });
}

interface CodeStudioViewProps {
  projectName: string;
  sourceFiles: SourceFilesBundle;
  previousSourceSnapshot: string;
  compileResult: CompileResponse | null;
  isCompiling: boolean;
  bridgeUrl: string;
  onBridgeUrlChange: (url: string) => void;
  onUpdateSource: (lang: 'mql5' | 'mql4' | 'python', code: string) => void;
  onSwitchLanguage: (lang: 'mql5' | 'mql4' | 'python') => void;
  onRegenerateFromGraph: () => void;
  onCompileMql5: () => void;
}

export const CodeStudioView: React.FC<CodeStudioViewProps> = ({
  projectName,
  sourceFiles,
  previousSourceSnapshot,
  compileResult,
  isCompiling,
  bridgeUrl,
  onBridgeUrlChange,
  onUpdateSource,
  onSwitchLanguage,
  onRegenerateFromGraph,
  onCompileMql5,
}) => {
  const editorContainerRef = useRef<HTMLDivElement>(null);
  const diffContainerRef = useRef<HTMLDivElement>(null);
  const editorRef = useRef<monaco.editor.IStandaloneCodeEditor | null>(null);
  const diffEditorRef = useRef<monaco.editor.IStandaloneDiffEditor | null>(null);
  const [diffMode, setDiffMode] = useState(false);

  const activeLang = sourceFiles.activeLanguage;
  const activeCode = sourceFiles[activeLang];
  const fileExt = activeLang === 'mql5' ? 'mq5' : activeLang === 'mql4' ? 'mq4' : 'py';
  const safeName = projectName.replace(/[^a-zA-Z0-9_-]+/g, '_').replace(/^_+|_+$/g, '') || 'MevoStrategy';

  // Mount standard Monaco editor
  useEffect(() => {
    if (diffMode) return;
    if (!editorContainerRef.current) return;
    ensureMqlLanguageRegistered();

    const editor = monaco.editor.create(editorContainerRef.current, {
      value: activeCode,
      language: activeLang === 'python' ? 'python' : 'mql5',
      theme: 'vs',
      automaticLayout: true,
      minimap: { enabled: true },
      fontSize: 13,
      fontFamily: "'IBM Plex Mono', monospace",
      lineNumbers: 'on',
      scrollBeyondLastLine: false,
      wordWrap: 'off',
      tabSize: 3,
    });

    const sub = editor.onDidChangeModelContent(() => {
      onUpdateSource(activeLang, editor.getValue());
    });

    editorRef.current = editor;
    return () => {
      sub.dispose();
      editor.dispose();
      editorRef.current = null;
    };
    // Re-create when language or diffMode changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeLang, diffMode]);

  // Keep editor text synced if graph updates externally
  useEffect(() => {
    const ed = editorRef.current;
    if (!ed || diffMode) return;
    if (ed.getValue() !== activeCode) {
      ed.setValue(activeCode);
    }
  }, [activeCode, diffMode]);

  // Mount Monaco Diff Editor when comparing versions
  useEffect(() => {
    if (!diffMode || !diffContainerRef.current) return;
    ensureMqlLanguageRegistered();

    const diffEditor = monaco.editor.createDiffEditor(diffContainerRef.current, {
      automaticLayout: true,
      readOnly: true,
      theme: 'vs',
      fontSize: 12,
      fontFamily: "'IBM Plex Mono', monospace",
    });

    const langId = activeLang === 'python' ? 'python' : 'mql5';
    const originalModel = monaco.editor.createModel(previousSourceSnapshot || activeCode, langId);
    const modifiedModel = monaco.editor.createModel(activeCode, langId);
    diffEditor.setModel({ original: originalModel, modified: modifiedModel });
    diffEditorRef.current = diffEditor;

    return () => {
      diffEditor.dispose();
      originalModel.dispose();
      modifiedModel.dispose();
      diffEditorRef.current = null;
    };
  }, [diffMode, activeLang, activeCode, previousSourceSnapshot]);

  const handleFind = () => {
    editorRef.current?.getAction('actions.find')?.run();
  };

  const handleFormat = () => {
    editorRef.current?.getAction('editor.action.formatDocument')?.run();
  };

  const handleDownloadFile = () => {
    const blob = new Blob([activeCode], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${safeName}.${fileExt}`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="flex flex-col h-full bg-white">
      {/* File Tabs & Code Studio Toolbar */}
      <div className="px-4 py-2 border-b border-[#E5DFF0] bg-[#FAF8FD] flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1" role="tablist" aria-label="Source Language Files">
          {(
            [
              { id: 'mql5', label: `${safeName}.mq5` },
              { id: 'mql4', label: `${safeName}.mq4` },
              { id: 'python', label: `${safeName}.py` },
            ] as const
          ).map((tab) => {
            const active = activeLang === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => onSwitchLanguage(tab.id)}
                className={`px-3 py-1.5 rounded-md font-mono text-xs transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#251A30] text-white font-medium'
                    : 'text-[#655975] hover:text-[#251A30] hover:bg-[#EFEBF7]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
          {sourceFiles.isCustomEdited && (
            <span className="ml-2 text-[11px] text-[#B45309] font-medium">
              Manual edits active
            </span>
          )}
        </div>

        <div className="flex items-center gap-2 text-xs">
          <button
            type="button"
            onClick={onRegenerateFromGraph}
            className="flex items-center gap-1 px-2.5 py-1.5 rounded border border-[#E5DFF0] bg-white hover:bg-[#F7F5FA] text-[#251A30] cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5 text-[#7350B5]" />
            <span>Sync from Graph</span>
          </button>

          <button
            type="button"
            onClick={handleFind}
            disabled={diffMode}
            className="flex items-center gap-1 px-2.5 py-1.5 rounded border border-[#E5DFF0] bg-white hover:bg-[#F7F5FA] text-[#251A30] disabled:opacity-40 cursor-pointer"
          >
            <Search className="w-3.5 h-3.5" />
            <span>Find</span>
          </button>

          <button
            type="button"
            onClick={handleFormat}
            disabled={diffMode}
            className="px-2.5 py-1.5 rounded border border-[#E5DFF0] bg-white hover:bg-[#F7F5FA] text-[#251A30] disabled:opacity-40 cursor-pointer"
          >
            Format
          </button>

          <button
            type="button"
            onClick={() => setDiffMode((d) => !d)}
            className={`flex items-center gap-1 px-2.5 py-1.5 rounded border cursor-pointer ${
              diffMode
                ? 'bg-[#F3EEFC] border-[#7350B5] text-[#5B3B96]'
                : 'border-[#E5DFF0] bg-white hover:bg-[#F7F5FA] text-[#251A30]'
            }`}
          >
            <GitCompare className="w-3.5 h-3.5" />
            <span>{diffMode ? 'Exit Compare' : 'Compare Version'}</span>
          </button>

          <button
            type="button"
            onClick={handleDownloadFile}
            className="flex items-center gap-1 px-2.5 py-1.5 rounded border border-[#E5DFF0] bg-white hover:bg-[#F7F5FA] text-[#251A30] cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export .{fileExt}</span>
          </button>

          <button
            type="button"
            onClick={onCompileMql5}
            disabled={isCompiling}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded bg-[#7350B5] hover:bg-[#8462C5] text-white font-medium cursor-pointer disabled:opacity-60"
          >
            <Play className="w-3.5 h-3.5" />
            <span>{isCompiling ? 'Compiling...' : 'Compile MQL5'}</span>
          </button>
        </div>
      </div>

      {/* Editor Surface */}
      <div className="flex-1 min-h-0 relative" data-testid="monaco-code-studio">
        {diffMode ? (
          <div ref={diffContainerRef} className="w-full h-full" />
        ) : (
          <div ref={editorContainerRef} className="w-full h-full" />
        )}
      </div>

      {/* Compiler Diagnostics & MetaEditor Bridge Output */}
      <div className="h-44 border-t border-[#E5DFF0] bg-[#FAF8FD] flex flex-col shrink-0">
        <div className="px-4 py-2 border-b border-[#EFEBF7] flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2 font-display font-semibold text-[#251A30]">
            <Terminal className="w-3.5 h-3.5 text-[#7350B5]" />
            <span>MQL5 Compiler & MetaEditor Bridge Output</span>
            {compileResult && (
              <span
                className={`font-mono text-[11px] font-medium flex items-center gap-1 ${
                  compileResult.status === 'compiled'
                    ? 'text-emerald-700'
                    : compileResult.status === 'compile_failed'
                      ? 'text-red-700'
                      : 'text-amber-700'
                }`}
              >
                {compileResult.status === 'compiled' ? (
                  <CheckCircle2 className="w-3.5 h-3.5" />
                ) : (
                  <AlertCircle className="w-3.5 h-3.5" />
                )}
                {compileResult.status === 'compiled'
                  ? `Compiled (${compileResult.executableName ?? 'binary ready'})`
                  : compileResult.status === 'compile_failed'
                    ? 'Compilation failed'
                    : 'MetaEditor bridge offline — static pre-check only'}
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            <label htmlFor="bridge-url-input" className="text-[#655975]">
              Windows Bridge URL:
            </label>
            <input
              id="bridge-url-input"
              type="url"
              value={bridgeUrl}
              onChange={(e) => onBridgeUrlChange(e.target.value)}
              placeholder="http://127.0.0.1:8787"
              className="px-2 py-1 w-48 rounded border border-[#E5DFF0] bg-white font-mono text-xs text-[#1B1324]"
            />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-4 py-2 font-mono text-xs space-y-1">
          {!compileResult ? (
            <p className="text-[#655975]">
              Click &ldquo;Compile MQL5&rdquo; to run static structural validation and dispatch to your local Windows MetaEditor Bridge when connected.
            </p>
          ) : (
            <>
              <div className="text-[#251A30]">{compileResult.rawOutput}</div>
              {compileResult.diagnostics.length === 0 ? (
                <div className="text-emerald-700">0 static syntax errors or warnings detected.</div>
              ) : (
                compileResult.diagnostics.map((d, idx) => (
                  <div
                    key={`${d.code}-${idx}`}
                    className={
                      d.severity === 'error'
                        ? 'text-red-700'
                        : d.severity === 'warning'
                          ? 'text-amber-700'
                          : 'text-[#655975]'
                    }
                  >
                    Line {d.line}:{d.column} [{d.severity.toUpperCase()} {d.code}] {d.message}
                  </div>
                ))
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
