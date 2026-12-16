import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { auth, authFetch, logOut, signInWithGoogle } from './lib/firebase';
import { findCatalogItem } from './core/catalog';
import { generateAllSources } from './core/codeGenerator';
import { runDeterministicBacktest, type OhlcvBar } from './core/backtestEngine';
import {
  findSignalMatches,
  pushGraphHistory,
  redoGraphHistory,
  undoGraphHistory,
  validateStrategyGraph,
  type GraphHistoryState,
} from './core/graphValidation';
import {
  createBlankProject,
  createProjectFromTemplate,
  makeNodeFromCatalog,
  STRATEGY_TEMPLATES,
} from './core/templates';
import type {
  AiAgentRole,
  AiProviderId,
  BacktestConfig,
  BacktestResult,
  CompileResponse,
  ComponentCatalogItem,
  ProjectKind,
  StrategyEdge,
  StrategyGlobalConfig,
  StrategyGraph,
  StrategyNode,
  StrategyProject,
  StrategyTemplate,
  StudioLogEntry,
  WorkspaceTab,
} from './core/types';
import { TopStudioBar } from './components/TopStudioBar';
import { LeftLibraryPanel } from './components/LeftLibraryPanel';
import { VisualNodeCanvas } from './components/VisualNodeCanvas';
import { RightInspectorPanel } from './components/RightInspectorPanel';
import { CodeStudioView } from './components/CodeStudioView';
import { BacktestWorkbench } from './components/BacktestWorkbench';
import { DeploymentView } from './components/DeploymentView';
import {
  BottomAiDiagnosticsPanel,
  type GeneratedGraphPayload,
} from './components/BottomAiDiagnosticsPanel';
import {
  NamePromptModal,
  OpenProjectsModal,
  VersionHistoryModal,
  type ProjectVersionSummary,
  type SavedProjectSummary,
} from './components/ProjectModals';

const LOCAL_DRAFTS_KEY = 'mevo_strategy_lab_drafts_v1';

function loadLocalDrafts(): StrategyProject[] {
  try {
    const raw = localStorage.getItem(LOCAL_DRAFTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveLocalDrafts(list: StrategyProject[]) {
  try {
    localStorage.setItem(LOCAL_DRAFTS_KEY, JSON.stringify(list.slice(0, 25)));
  } catch {
    // Ignore storage quota errors
  }
}

export default function App() {
  const initialProject = useMemo(
    () => createProjectFromTemplate(STRATEGY_TEMPLATES[0], generateAllSources),
    [],
  );

  const [project, setProject] = useState<StrategyProject>(initialProject);
  const [graphHistory, setGraphHistory] = useState<GraphHistoryState>({
    past: [],
    present: initialProject.graph,
    future: [],
  });
  const [previousSourceSnapshot, setPreviousSourceSnapshot] = useState<string>(
    initialProject.sourceFiles.mql5,
  );
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('canvas');
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [clipboardNode, setClipboardNode] = useState<StrategyNode | null>(null);
  const [signalQuery, setSignalQuery] = useState('');

  // Bottom AI & Diagnostics panel
  const [isAiPanelOpen, setIsAiPanelOpen] = useState(true);
  const [isAiLoading, setIsAiLoading] = useState(false);
  const [aiResponseText, setAiResponseText] = useState<string | null>(null);
  const [aiErrorText, setAiErrorText] = useState<string | null>(null);
  const [pendingGeneratedGraph, setPendingGeneratedGraph] =
    useState<GeneratedGraphPayload | null>(null);

  // Backtesting state
  const [customBars, setCustomBars] = useState<OhlcvBar[] | null>(null);
  const [backtestResult, setBacktestResult] = useState<BacktestResult | null>(null);

  // Compiler bridge state
  const [bridgeUrl, setBridgeUrl] = useState('');
  const [compileResult, setCompileResult] = useState<CompileResponse | null>(null);
  const [isCompiling, setIsCompiling] = useState(false);

  // Auth & Cloud SQL PostgreSQL state
  const [user, setUser] = useState<User | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [serverCapabilities, setServerCapabilities] = useState<{
    geminiConfigured: boolean;
    openaiConfigured: boolean;
    anthropicConfigured: boolean;
    postgresConfigured: boolean;
    metaEditorBridgeConfigured: boolean;
  } | null>(null);

  // Modals
  const [openProjectsModal, setOpenProjectsModal] = useState(false);
  const [savedProjectsList, setSavedProjectsList] = useState<SavedProjectSummary[]>([]);
  const [saveAsModalOpen, setSaveAsModalOpen] = useState(false);
  const [renameModalOpen, setRenameModalOpen] = useState(false);
  const [versionModalOpen, setVersionModalOpen] = useState(false);
  const [versionsList, setVersionsList] = useState<ProjectVersionSummary[]>([]);

  // Activity Log
  const [logs, setLogs] = useState<StudioLogEntry[]>(() => [
    {
      id: `log_${Date.now()}`,
      timestamp: new Date().toISOString(),
      level: 'info',
      category: 'studio',
      message: `Initialized Mevo Strategy Lab with template "${initialProject.name}".`,
    },
  ]);

  const appendLog = useCallback(
    (level: StudioLogEntry['level'], category: string, message: string) => {
      setLogs((prev) => [
        {
          id: `log_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          timestamp: new Date().toISOString(),
          level,
          category,
          message,
        },
        ...prev.slice(0, 80),
      ]);
    },
    [],
  );

  // Fetch server capability status
  useEffect(() => {
    fetch('/api/health')
      .then((r) => r.json())
      .then((data) => {
        if (data?.capabilities) setServerCapabilities(data.capabilities);
      })
      .catch(() => {
        // Ignore transient health check failures
      });
  }, []);

  // Subscribe to Firebase Auth
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      if (nextUser) {
        try {
          await authFetch('/api/auth/me');
          appendLog('success', 'auth', `Signed in as ${nextUser.email ?? 'Google User'} (PostgreSQL sync active).`);
        } catch (err) {
          appendLog(
            'warning',
            'auth',
            `Signed in, but PostgreSQL user sync reported: ${err instanceof Error ? err.message : 'Error'}`,
          );
        }
      }
    });
    return () => unsub();
  }, [appendLog]);

  const validationIssues = useMemo(
    () => validateStrategyGraph(project.graph, project.kind),
    [project.graph, project.kind],
  );

  const highlightedNodeIds = useMemo(
    () => findSignalMatches(project.graph, signalQuery),
    [project.graph, signalQuery],
  );

  const selectedNode = useMemo(
    () => project.graph.nodes.find((n) => n.id === selectedNodeId) ?? null,
    [project.graph.nodes, selectedNodeId],
  );

  const syncProjectWithGraph = useCallback(
    (nextGraph: StrategyGraph, recordHistory: boolean) => {
      if (recordHistory) {
        setGraphHistory((h) => pushGraphHistory(h, nextGraph));
      } else {
        setGraphHistory((h) => ({ ...h, present: nextGraph }));
      }

      setProject((prev) => {
        const nextSources = prev.sourceFiles.isCustomEdited
          ? prev.sourceFiles
          : {
              ...generateAllSources(prev.name, prev.kind, prev.strategyConfig, nextGraph),
              activeLanguage: prev.sourceFiles.activeLanguage,
              isCustomEdited: false,
            };
        return {
          ...prev,
          graph: nextGraph,
          sourceFiles: nextSources,
          updatedAt: new Date().toISOString(),
        };
      });
    },
    [],
  );

  const handleLoadProject = useCallback(
    (nextProj: StrategyProject, logMsg: string) => {
      setProject(nextProj);
      setGraphHistory({ past: [], present: nextProj.graph, future: [] });
      setPreviousSourceSnapshot(nextProj.sourceFiles.mql5);
      setSelectedNodeId(null);
      setBacktestResult(null);
      setCompileResult(null);
      appendLog('info', 'project', logMsg);
    },
    [appendLog],
  );

  const handleSelectTemplate = (tpl: StrategyTemplate) => {
    const nextProj = createProjectFromTemplate(tpl, generateAllSources);
    handleLoadProject(nextProj, `Loaded editable template "${tpl.name}".`);
  };

  const handleNewProject = (kind: ProjectKind) => {
    const name = kind === 'ea' ? 'Mevo Custom EA' : 'Mevo Custom Indicator';
    const nextProj = createBlankProject(kind, name, generateAllSources);
    handleLoadProject(nextProj, `Created new ${kind.toUpperCase()} project "${name}".`);
  };

  const handleAddComponent = (item: ComponentCatalogItem) => {
    const offset = (project.graph.nodes.length % 6) * 32;
    const newNode = makeNodeFromCatalog(
      `n_${item.shortCode.toLowerCase()}_${Date.now().toString(36)}`,
      item.id,
      { x: 300 + offset, y: 120 + offset },
    );
    const nextGraph: StrategyGraph = {
      ...project.graph,
      nodes: [...project.graph.nodes, newNode],
    };
    syncProjectWithGraph(nextGraph, true);
    setSelectedNodeId(newNode.id);
    setActiveTab('canvas');
    appendLog('info', 'canvas', `Added block "${item.name}" to strategy canvas.`);
  };

  const handleUpdateNodeParams = (
    nodeId: string,
    params: Record<string, number | string | boolean>,
    label?: string,
  ) => {
    const nextNodes = project.graph.nodes.map((n) =>
      n.id === nodeId
        ? {
            ...n,
            data: {
              ...n.data,
              params,
              label: label ?? n.data.label,
            },
          }
        : n,
    );
    syncProjectWithGraph({ ...project.graph, nodes: nextNodes }, false);
  };

  const handleDuplicateNode = (nodeId: string) => {
    const target = project.graph.nodes.find((n) => n.id === nodeId);
    if (!target) return;
    const clone: StrategyNode = {
      ...JSON.parse(JSON.stringify(target)),
      id: `n_${target.data.shortCode.toLowerCase()}_${Date.now().toString(36)}`,
      position: { x: target.position.x + 44, y: target.position.y + 44 },
    };
    syncProjectWithGraph(
      { ...project.graph, nodes: [...project.graph.nodes, clone] },
      true,
    );
    setSelectedNodeId(clone.id);
    appendLog('info', 'canvas', `Duplicated node "${target.data.label}".`);
  };

  const handleDeleteNode = (nodeId: string) => {
    const nextNodes = project.graph.nodes.filter((n) => n.id !== nodeId);
    const nextEdges = project.graph.edges.filter(
      (e) => e.source !== nodeId && e.target !== nodeId,
    );
    syncProjectWithGraph({ nodes: nextNodes, edges: nextEdges }, true);
    if (selectedNodeId === nodeId) setSelectedNodeId(null);
    appendLog('info', 'canvas', 'Removed selected node from canvas.');
  };

  const handleUndo = () => {
    const nextHist = undoGraphHistory(graphHistory);
    setGraphHistory(nextHist);
    setProject((prev) => ({
      ...prev,
      graph: nextHist.present,
      sourceFiles: prev.sourceFiles.isCustomEdited
        ? prev.sourceFiles
        : {
            ...generateAllSources(prev.name, prev.kind, prev.strategyConfig, nextHist.present),
            activeLanguage: prev.sourceFiles.activeLanguage,
            isCustomEdited: false,
          },
    }));
  };

  const handleRedo = () => {
    const nextHist = redoGraphHistory(graphHistory);
    setGraphHistory(nextHist);
    setProject((prev) => ({
      ...prev,
      graph: nextHist.present,
      sourceFiles: prev.sourceFiles.isCustomEdited
        ? prev.sourceFiles
        : {
            ...generateAllSources(prev.name, prev.kind, prev.strategyConfig, nextHist.present),
            activeLanguage: prev.sourceFiles.activeLanguage,
            isCustomEdited: false,
          },
    }));
  };

  const handleCopyNode = () => {
    if (!selectedNode) return;
    setClipboardNode(JSON.parse(JSON.stringify(selectedNode)));
    appendLog('info', 'canvas', `Copied "${selectedNode.data.label}" to studio clipboard.`);
  };

  const handlePasteNode = () => {
    if (!clipboardNode) return;
    const pasted: StrategyNode = {
      ...JSON.parse(JSON.stringify(clipboardNode)),
      id: `n_${clipboardNode.data.shortCode.toLowerCase()}_${Date.now().toString(36)}`,
      position: { x: clipboardNode.position.x + 56, y: clipboardNode.position.y + 56 },
    };
    syncProjectWithGraph(
      { ...project.graph, nodes: [...project.graph.nodes, pasted] },
      true,
    );
    setSelectedNodeId(pasted.id);
  };

  const handleUpdateGlobalConfig = (patch: Partial<StrategyGlobalConfig>) => {
    setProject((prev) => {
      const nextCfg = { ...prev.strategyConfig, ...patch };
      const nextBt = {
        ...prev.backtestConfig,
        symbol: nextCfg.symbol,
        timeframe: nextCfg.timeframe,
      };
      const nextSources = prev.sourceFiles.isCustomEdited
        ? prev.sourceFiles
        : {
            ...generateAllSources(prev.name, prev.kind, nextCfg, prev.graph),
            activeLanguage: prev.sourceFiles.activeLanguage,
            isCustomEdited: false,
          };
      return {
        ...prev,
        symbol: nextCfg.symbol,
        timeframe: nextCfg.timeframe,
        strategyConfig: nextCfg,
        backtestConfig: nextBt,
        sourceFiles: nextSources,
        updatedAt: new Date().toISOString(),
      };
    });
  };

  const persistProject = async (targetProject: StrategyProject, asNew = false, versionLabel?: string) => {
    setIsSaving(true);
    try {
      const updatedLocal = {
        ...targetProject,
        id: asNew ? undefined : targetProject.id,
        updatedAt: new Date().toISOString(),
      };

      // Always persist locally in drafts for instant offline resilience
      const existingDrafts = loadLocalDrafts().filter((d) => d.localId !== updatedLocal.localId);
      saveLocalDrafts([updatedLocal, ...existingDrafts]);

      if (user) {
        const payload = {
          name: updatedLocal.name,
          kind: updatedLocal.kind,
          templateId: updatedLocal.templateId,
          symbol: updatedLocal.symbol,
          timeframe: updatedLocal.timeframe,
          description: updatedLocal.description,
          strategyConfigJson: updatedLocal.strategyConfig,
          graphJson: updatedLocal.graph,
          sourceFilesJson: updatedLocal.sourceFiles,
          backtestConfigJson: updatedLocal.backtestConfig,
          aiConfigJson: updatedLocal.aiConfig,
          versionLabel: versionLabel ?? `Saved ${new Date().toLocaleTimeString()}`,
        };

        const resp = await authFetch(
          updatedLocal.id ? `/api/projects/${updatedLocal.id}` : '/api/projects',
          {
            method: updatedLocal.id ? 'PUT' : 'POST',
            body: JSON.stringify(payload),
          },
        );

        if (!resp.ok) {
          const err = await resp.json().catch(() => ({}));
          throw new Error(err.error || 'PostgreSQL save failed');
        }

        const data = (await resp.json()) as {
          project: { id: number; versionNumber: number; updatedAt: string };
        };

        setProject({
          ...updatedLocal,
          id: data.project.id,
          versionNumber: data.project.versionNumber,
          updatedAt: data.project.updatedAt,
        });
        appendLog(
          'success',
          'database',
          `Saved "${updatedLocal.name}" v${data.project.versionNumber} to Cloud SQL PostgreSQL.`,
        );
      } else {
        const bumped = { ...updatedLocal, versionNumber: updatedLocal.versionNumber + 1 };
        setProject(bumped);
        appendLog(
          'info',
          'storage',
          `Saved "${bumped.name}" to local studio workspace (Sign in for Cloud SQL PostgreSQL sync).`,
        );
      }
      setPreviousSourceSnapshot(targetProject.sourceFiles.mql5);
    } catch (err) {
      appendLog(
        'error',
        'database',
        err instanceof Error ? err.message : 'Failed to save project.',
      );
    } finally {
      setIsSaving(false);
    }
  };

  const handleOpenProjectsModal = async () => {
    const localDrafts = loadLocalDrafts().map(
      (d): SavedProjectSummary => ({
        localId: d.localId,
        name: d.name,
        kind: d.kind,
        symbol: d.symbol,
        timeframe: d.timeframe,
        versionNumber: d.versionNumber,
        updatedAt: d.updatedAt,
        source: 'local',
        raw: d,
      }),
    );

    if (user) {
      try {
        const resp = await authFetch('/api/projects');
        if (resp.ok) {
          const data = (await resp.json()) as {
            projects: Array<{
              id: number;
              name: string;
              kind: ProjectKind;
              templateId: string;
              symbol: string;
              timeframe: string;
              description: string;
              strategyConfigJson: StrategyGlobalConfig;
              graphJson: StrategyGraph;
              sourceFilesJson: StrategyProject['sourceFiles'];
              backtestConfigJson: BacktestConfig;
              aiConfigJson: StrategyProject['aiConfig'];
              versionNumber: number;
              updatedAt: string;
            }>;
          };
          const cloudItems: SavedProjectSummary[] = data.projects.map((row) => ({
            id: row.id,
            localId: `cloud_${row.id}`,
            name: row.name,
            kind: row.kind,
            symbol: row.symbol,
            timeframe: row.timeframe,
            versionNumber: row.versionNumber,
            updatedAt: row.updatedAt,
            source: 'cloud',
            raw: {
              id: row.id,
              localId: `cloud_${row.id}`,
              name: row.name,
              kind: row.kind,
              templateId: row.templateId,
              symbol: row.symbol,
              timeframe: row.timeframe,
              description: row.description,
              strategyConfig: row.strategyConfigJson,
              graph: row.graphJson,
              sourceFiles: row.sourceFilesJson,
              backtestConfig: row.backtestConfigJson,
              aiConfig: row.aiConfigJson,
              versionNumber: row.versionNumber,
              updatedAt: row.updatedAt,
            },
          }));
          setSavedProjectsList([...cloudItems, ...localDrafts]);
          setOpenProjectsModal(true);
          return;
        }
      } catch (err) {
        appendLog('warning', 'database', `Could not fetch cloud projects: ${err instanceof Error ? err.message : 'Error'}`);
      }
    }

    setSavedProjectsList(localDrafts);
    setOpenProjectsModal(true);
  };

  const handleDeleteSavedProject = async (item: SavedProjectSummary) => {
    if (item.source === 'cloud' && item.id && user) {
      await authFetch(`/api/projects/${item.id}`, { method: 'DELETE' });
    } else {
      const next = loadLocalDrafts().filter((d) => d.localId !== item.localId);
      saveLocalDrafts(next);
    }
    setSavedProjectsList((prev) =>
      prev.filter((x) => !(x.source === item.source && x.localId === item.localId)),
    );
  };

  const handleOpenVersionModal = async () => {
    if (user && project.id) {
      try {
        const resp = await authFetch(`/api/projects/${project.id}/versions`);
        if (resp.ok) {
          const data = (await resp.json()) as { versions: ProjectVersionSummary[] };
          setVersionsList(data.versions);
        }
      } catch {
        setVersionsList([]);
      }
    } else {
      setVersionsList([]);
    }
    setVersionModalOpen(true);
  };

  const handleRestoreVersion = (v: ProjectVersionSummary) => {
    const nextProj: StrategyProject = {
      ...project,
      graph: v.graphJson as StrategyGraph,
      strategyConfig: v.strategyConfigJson as StrategyGlobalConfig,
      sourceFiles: v.sourceFilesJson as StrategyProject['sourceFiles'],
      versionNumber: v.versionNumber,
      updatedAt: new Date().toISOString(),
    };
    handleLoadProject(nextProj, `Restored version v${v.versionNumber} (${v.label}).`);
  };

  const handleExportProjectJson = () => {
    const blob = new Blob([JSON.stringify(project, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${project.name.replace(/[^a-zA-Z0-9_-]+/g, '_').replace(/^_+|_+$/g, '') || 'MevoStrategy'}.mevo.json`;
    a.click();
    URL.revokeObjectURL(url);
    appendLog('info', 'export', `Exported "${project.name}" project archive.`);
  };

  const handleImportProjectJson = async (file: File) => {
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as StrategyProject;
      if (!parsed?.graph?.nodes || !parsed?.strategyConfig) {
        throw new Error('Invalid Mevo Strategy Lab project file.');
      }
      handleLoadProject(
        { ...parsed, id: undefined, localId: `proj_${Date.now()}` },
        `Imported project "${parsed.name}".`,
      );
    } catch (err) {
      appendLog('error', 'import', err instanceof Error ? err.message : 'Import failed.');
    }
  };

  const handleRunBacktest = useCallback(() => {
    const res = runDeterministicBacktest(
      project.graph,
      project.strategyConfig,
      project.backtestConfig,
      customBars ?? undefined,
    );
    setBacktestResult(res);
    setActiveTab('backtest');
    setIsAiPanelOpen(false);
    appendLog(
      'success',
      'backtest',
      `Simulated ${res.barsProcessed} bars (${res.totalTrades} trades, Net ${res.netProfit >= 0 ? '+' : ''}$${res.netProfit.toFixed(2)}, PF ${res.profitFactor.toFixed(2)}).`,
    );

    if (user && project.id) {
      authFetch(`/api/projects/${project.id}/backtests`, {
        method: 'POST',
        body: JSON.stringify({
          symbol: project.backtestConfig.symbol,
          timeframe: project.backtestConfig.timeframe,
          mode: project.backtestConfig.mode,
          configJson: project.backtestConfig,
          metricsJson: {
            netProfit: res.netProfit,
            profitFactor: res.profitFactor,
            winRate: res.winRate,
            maxDrawdownPct: res.maxDrawdownPct,
            totalTrades: res.totalTrades,
          },
        }),
      }).catch(() => {
        // Non-blocking cloud history log
      });
    }
  }, [project, customBars, user, appendLog]);

  const handleCompileMql5 = async () => {
    setIsCompiling(true);
    setActiveTab('code');
    try {
      const resp = await fetch('/api/compile/mql5', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fileName: `${project.name.replace(/[^a-zA-Z0-9_-]+/g, '_').replace(/^_+|_+$/g, '') || 'MevoStrategy'}.mq5`,
          sourceCode: project.sourceFiles.mql5,
          bridgeUrlOverride: bridgeUrl,
        }),
      });
      const data = (await resp.json()) as CompileResponse;
      setCompileResult(data);
      appendLog(
        data.status === 'compiled' ? 'success' : 'warning',
        'compiler',
        data.rawOutput,
      );
    } catch (err) {
      appendLog('error', 'compiler', err instanceof Error ? err.message : 'Compiler call failed.');
    } finally {
      setIsCompiling(false);
    }
  };

  const handleRunAiAction = async (
    action: 'generate_graph' | 'analyze' | 'optimize' | 'explain' | 'audit',
    promptText: string,
  ) => {
    setIsAiLoading(true);
    setAiErrorText(null);
    setPendingGeneratedGraph(null);
    try {
      const resp = await fetch('/api/ai/strategy', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          provider: project.aiConfig.provider,
          agent: project.aiConfig.activeAgent,
          action,
          prompt: promptText,
          project: {
            name: project.name,
            kind: project.kind,
            symbol: project.symbol,
            timeframe: project.timeframe,
            strategyConfig: project.strategyConfig,
            graph: project.graph,
            sourceFiles: {
              mql5: project.sourceFiles.mql5,
              python: project.sourceFiles.python,
            },
          },
        }),
      });

      const data = await resp.json();
      if (!resp.ok) {
        throw new Error(data.error || `AI request failed (${resp.status})`);
      }

      setAiResponseText(data.summary ?? '');
      if (action === 'generate_graph' && data.generated?.nodes) {
        setPendingGeneratedGraph(data.generated as GeneratedGraphPayload);
      }
      appendLog('success', 'ai', `Agent "${project.aiConfig.activeAgent}" completed ${action}.`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'AI request failed.';
      setAiErrorText(msg);
      appendLog('error', 'ai', msg);
    } finally {
      setIsAiLoading(false);
    }
  };

  const handleApplyGeneratedGraph = () => {
    if (!pendingGeneratedGraph) return;
    const validNodes: StrategyNode[] = [];
    const idSet = new Set<string>();

    for (const raw of pendingGeneratedGraph.nodes) {
      const item = findCatalogItem(raw.catalogId) ?? findCatalogItem('ind_ema')!;
      let parsedParams: Record<string, number | string | boolean> = {};
      if (raw.paramsJson) {
        try {
          parsedParams = JSON.parse(raw.paramsJson);
        } catch {
          parsedParams = {};
        }
      }
      const node = makeNodeFromCatalog(
        raw.id,
        item.id,
        { x: Number(raw.x) || 120, y: Number(raw.y) || 120 },
        parsedParams,
        raw.label || item.name,
      );
      validNodes.push(node);
      idSet.add(node.id);
    }

    const validEdges: StrategyEdge[] = (pendingGeneratedGraph.edges ?? [])
      .filter((e) => idSet.has(e.source) && idSet.has(e.target))
      .map((e, idx) => ({
        id: `ai_e_${idx}_${Date.now()}`,
        source: e.source,
        target: e.target,
      }));

    const nextConfig: StrategyGlobalConfig = {
      ...project.strategyConfig,
      symbol: pendingGeneratedGraph.symbol || project.strategyConfig.symbol,
      timeframe: pendingGeneratedGraph.timeframe || project.strategyConfig.timeframe,
      riskPercent: pendingGeneratedGraph.riskPercent || project.strategyConfig.riskPercent,
      stopLossPips: pendingGeneratedGraph.stopLossPips || project.strategyConfig.stopLossPips,
      takeProfitPips: pendingGeneratedGraph.takeProfitPips || project.strategyConfig.takeProfitPips,
    };

    const nextGraph: StrategyGraph = { nodes: validNodes, edges: validEdges };
    const nextSources = {
      ...generateAllSources(
        pendingGeneratedGraph.strategyName || project.name,
        project.kind,
        nextConfig,
        nextGraph,
      ),
      activeLanguage: project.sourceFiles.activeLanguage,
      isCustomEdited: false,
    };

    setGraphHistory((h) => pushGraphHistory(h, nextGraph));
    setProject((prev) => ({
      ...prev,
      name: pendingGeneratedGraph.strategyName || prev.name,
      description: pendingGeneratedGraph.description || prev.description,
      symbol: nextConfig.symbol,
      timeframe: nextConfig.timeframe,
      strategyConfig: nextConfig,
      graph: nextGraph,
      sourceFiles: nextSources,
    }));
    setPendingGeneratedGraph(null);
    setActiveTab('canvas');
    appendLog('success', 'ai', `Applied AI-generated strategy graph (${validNodes.length} nodes).`);
  };

  return (
    <div className="h-screen w-screen flex flex-col overflow-hidden bg-[#F7F5FA] text-[#1B1324]">
      <TopStudioBar
        project={project}
        activeTab={activeTab}
        onTabChange={(tab) => {
          setActiveTab(tab);
          if (tab === 'backtest' || tab === 'deploy') {
            setIsAiPanelOpen(false);
          }
        }}
        canUndo={graphHistory.past.length > 0}
        canRedo={graphHistory.future.length > 0}
        onUndo={handleUndo}
        onRedo={handleRedo}
        onCopyNode={handleCopyNode}
        onPasteNode={handlePasteNode}
        hasSelectedNode={Boolean(selectedNodeId)}
        hasClipboardNode={Boolean(clipboardNode)}
        signalQuery={signalQuery}
        onSignalQueryChange={setSignalQuery}
        onNewProject={handleNewProject}
        onOpenProjectsModal={handleOpenProjectsModal}
        onSaveProject={() => persistProject(project, false)}
        onSaveAsModal={() => setSaveAsModalOpen(true)}
        onDuplicateProject={() => {
          const dup: StrategyProject = {
            ...JSON.parse(JSON.stringify(project)),
            id: undefined,
            localId: `proj_${Date.now()}`,
            name: `${project.name} (Copy)`,
            versionNumber: 1,
          };
          handleLoadProject(dup, `Duplicated project as "${dup.name}".`);
        }}
        onRenameModal={() => setRenameModalOpen(true)}
        onImportProjectJson={handleImportProjectJson}
        onExportProjectJson={handleExportProjectJson}
        onOpenVersionModal={handleOpenVersionModal}
        onRunBacktest={handleRunBacktest}
        onCompileMql5={handleCompileMql5}
        onToggleAiPanel={() => setIsAiPanelOpen((v) => !v)}
        isAiPanelOpen={isAiPanelOpen}
        user={user}
        onSignIn={() => {
          signInWithGoogle().catch((err) =>
            appendLog('error', 'auth', err instanceof Error ? err.message : 'Sign-in failed.'),
          );
        }}
        onSignOut={() => {
          logOut().catch(() => {});
        }}
        isSaving={isSaving}
      />

      {/* Main Studio Body */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        {activeTab === 'canvas' && (
          <LeftLibraryPanel
            activeTemplateId={project.templateId}
            onSelectTemplate={handleSelectTemplate}
            onAddComponent={handleAddComponent}
          />
        )}

        <main className="flex-1 min-w-0 min-h-0 flex flex-col overflow-hidden">
          <div className="flex-1 min-h-0 overflow-hidden">
            {activeTab === 'canvas' && (
              <VisualNodeCanvas
                graph={project.graph}
                selectedNodeId={selectedNodeId}
                highlightedNodeIds={highlightedNodeIds}
                validationIssues={validationIssues}
                onGraphChange={syncProjectWithGraph}
                onSelectNode={setSelectedNodeId}
                onDuplicateNode={handleDuplicateNode}
                onDeleteNode={handleDeleteNode}
              />
            )}

            {activeTab === 'code' && (
              <CodeStudioView
                projectName={project.name}
                sourceFiles={project.sourceFiles}
                previousSourceSnapshot={previousSourceSnapshot}
                compileResult={compileResult}
                isCompiling={isCompiling}
                bridgeUrl={bridgeUrl}
                onBridgeUrlChange={setBridgeUrl}
                onUpdateSource={(lang, code) =>
                  setProject((prev) => ({
                    ...prev,
                    sourceFiles: {
                      ...prev.sourceFiles,
                      [lang]: code,
                      isCustomEdited: true,
                    },
                  }))
                }
                onSwitchLanguage={(lang) =>
                  setProject((prev) => ({
                    ...prev,
                    sourceFiles: { ...prev.sourceFiles, activeLanguage: lang },
                  }))
                }
                onRegenerateFromGraph={() => {
                  const regenerated = generateAllSources(
                    project.name,
                    project.kind,
                    project.strategyConfig,
                    project.graph,
                  );
                  setProject((prev) => ({
                    ...prev,
                    sourceFiles: {
                      ...regenerated,
                      activeLanguage: prev.sourceFiles.activeLanguage,
                      isCustomEdited: false,
                    },
                  }));
                  appendLog('info', 'codegen', 'Synchronized MQL5, MQL4, and Python source from node graph.');
                }}
                onCompileMql5={handleCompileMql5}
              />
            )}

            {activeTab === 'backtest' && (
              <BacktestWorkbench
                config={project.backtestConfig}
                strategyConfig={project.strategyConfig}
                result={backtestResult}
                customBars={customBars}
                onUpdateConfig={(patch: Partial<BacktestConfig>) =>
                  setProject((prev) => ({
                    ...prev,
                    backtestConfig: { ...prev.backtestConfig, ...patch },
                  }))
                }
                onUploadCsvBars={(bars, name) => {
                  setCustomBars(bars);
                  appendLog('info', 'backtest', `Loaded ${bars.length} OHLCV bars from "${name}".`);
                }}
                onClearCsvBars={() => setCustomBars(null)}
                onRunBacktest={handleRunBacktest}
                onApplyOptimizedParams={(patch) => {
                  handleUpdateGlobalConfig(patch);
                  appendLog('success', 'optimizer', 'Applied optimized Stop Loss / Take Profit values to strategy.');
                }}
              />
            )}

            {activeTab === 'deploy' && (
              <DeploymentView
                project={project}
                bridgeUrl={bridgeUrl}
                onBridgeUrlChange={setBridgeUrl}
                compileResult={compileResult}
                isCompiling={isCompiling}
                onCompileMql5={handleCompileMql5}
                onExportProjectJson={handleExportProjectJson}
                serverCapabilities={serverCapabilities}
              />
            )}
          </div>

          <BottomAiDiagnosticsPanel
            isOpen={isAiPanelOpen}
            onToggleOpen={() => setIsAiPanelOpen((v) => !v)}
            provider={project.aiConfig.provider}
            agent={project.aiConfig.activeAgent}
            onProviderChange={(provider: AiProviderId) =>
              setProject((prev) => ({ ...prev, aiConfig: { ...prev.aiConfig, provider } }))
            }
            onAgentChange={(activeAgent: AiAgentRole) =>
              setProject((prev) => ({ ...prev, aiConfig: { ...prev.aiConfig, activeAgent } }))
            }
            onRunAiAction={handleRunAiAction}
            isAiLoading={isAiLoading}
            aiResponseText={aiResponseText}
            aiErrorText={aiErrorText}
            pendingGeneratedGraph={pendingGeneratedGraph}
            onApplyGeneratedGraph={handleApplyGeneratedGraph}
            validationIssues={validationIssues}
            onFocusNode={(nodeId) => {
              setSelectedNodeId(nodeId);
              setActiveTab('canvas');
            }}
            logs={logs}
          />
        </main>

        {activeTab === 'canvas' && (
          <RightInspectorPanel
            selectedNode={selectedNode}
            strategyConfig={project.strategyConfig}
            onUpdateNodeParams={handleUpdateNodeParams}
            onDuplicateNode={handleDuplicateNode}
            onDeleteNode={handleDeleteNode}
            onUpdateGlobalConfig={handleUpdateGlobalConfig}
          />
        )}
      </div>

      {/* Project Management Modals */}
      <OpenProjectsModal
        isOpen={openProjectsModal}
        projects={savedProjectsList}
        onClose={() => setOpenProjectsModal(false)}
        onSelectProject={(loaded) => handleLoadProject(loaded, `Opened project "${loaded.name}".`)}
        onDeleteProject={handleDeleteSavedProject}
      />

      <NamePromptModal
        isOpen={saveAsModalOpen}
        title="Save Project As"
        initialName={`${project.name} v2`}
        confirmLabel="Save Copy"
        onClose={() => setSaveAsModalOpen(false)}
        onConfirm={(newName) => {
          const cloned: StrategyProject = {
            ...JSON.parse(JSON.stringify(project)),
            id: undefined,
            localId: `proj_${Date.now()}`,
            name: newName,
            versionNumber: 1,
          };
          setProject(cloned);
          persistProject(cloned, true, 'Save As snapshot');
        }}
      />

      <NamePromptModal
        isOpen={renameModalOpen}
        title="Rename Project"
        initialName={project.name}
        confirmLabel="Rename"
        onClose={() => setRenameModalOpen(false)}
        onConfirm={(newName) => {
          setProject((prev) => ({
            ...prev,
            name: newName,
            sourceFiles: prev.sourceFiles.isCustomEdited
              ? prev.sourceFiles
              : {
                  ...generateAllSources(newName, prev.kind, prev.strategyConfig, prev.graph),
                  activeLanguage: prev.sourceFiles.activeLanguage,
                  isCustomEdited: false,
                },
          }));
          appendLog('info', 'project', `Renamed project to "${newName}".`);
        }}
      />

      <VersionHistoryModal
        isOpen={versionModalOpen}
        versions={versionsList}
        onClose={() => setVersionModalOpen(false)}
        onRestoreVersion={handleRestoreVersion}
      />
    </div>
  );
}
