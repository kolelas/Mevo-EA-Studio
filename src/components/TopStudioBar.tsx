import React, { useState, useRef, useEffect } from 'react';
import {
  ChevronDown,
  Code2,
  Copy,
  Download,
  FilePlus2,
  FolderOpen,
  History,
  Layers,
  LineChart,
  LogIn,
  LogOut,
  Play,
  Redo2,
  Rocket,
  Save,
  Search,
  Sparkles,
  Undo2,
  Upload,
  Wrench,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import type { ProjectKind, StrategyProject, WorkspaceTab } from '../core/types';

interface TopStudioBarProps {
  project: StrategyProject;
  activeTab: WorkspaceTab;
  onTabChange: (tab: WorkspaceTab) => void;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onCopyNode: () => void;
  onPasteNode: () => void;
  hasSelectedNode: boolean;
  hasClipboardNode: boolean;
  signalQuery: string;
  onSignalQueryChange: (q: string) => void;
  onNewProject: (kind: ProjectKind) => void;
  onOpenProjectsModal: () => void;
  onSaveProject: () => void;
  onSaveAsModal: () => void;
  onDuplicateProject: () => void;
  onRenameModal: () => void;
  onImportProjectJson: (file: File) => void;
  onExportProjectJson: () => void;
  onOpenVersionModal: () => void;
  onRunBacktest: () => void;
  onCompileMql5: () => void;
  onToggleAiPanel: () => void;
  isAiPanelOpen: boolean;
  user: User | null;
  onSignIn: () => void;
  onSignOut: () => void;
  isSaving: boolean;
}

export const TopStudioBar: React.FC<TopStudioBarProps> = ({
  project,
  activeTab,
  onTabChange,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  onCopyNode,
  onPasteNode,
  hasSelectedNode,
  hasClipboardNode,
  signalQuery,
  onSignalQueryChange,
  onNewProject,
  onOpenProjectsModal,
  onSaveProject,
  onSaveAsModal,
  onDuplicateProject,
  onRenameModal,
  onImportProjectJson,
  onExportProjectJson,
  onOpenVersionModal,
  onRunBacktest,
  onCompileMql5,
  onToggleAiPanel,
  isAiPanelOpen,
  user,
  onSignIn,
  onSignOut,
  isSaving,
}) => {
  const [openMenu, setOpenMenu] = useState<'project' | 'tools' | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setOpenMenu(null);
      }
    };
    window.addEventListener('mousedown', handleOutside);
    return () => window.removeEventListener('mousedown', handleOutside);
  }, []);

  const navTabs: Array<{ id: WorkspaceTab; label: string; icon: React.ReactNode }> = [
    { id: 'canvas', label: 'Node Canvas', icon: <Layers className="w-3.5 h-3.5" /> },
    { id: 'code', label: 'Code Studio', icon: <Code2 className="w-3.5 h-3.5" /> },
    { id: 'backtest', label: 'Backtesting', icon: <LineChart className="w-3.5 h-3.5" /> },
    { id: 'deploy', label: 'Deployment', icon: <Rocket className="w-3.5 h-3.5" /> },
  ];

  return (
    <header className="bg-[#251A30] text-white border-b border-[#3A294B] shrink-0 select-none">
      {/* Primary Top Bar */}
      <div className="h-12 px-4 flex items-center justify-between gap-4">
        {/* Zone 1: Brand + Active Project Context */}
        <div className="flex items-center gap-4 min-w-0">
          <div className="flex items-center gap-2.5 whitespace-nowrap shrink-0">
            <div className="w-7 h-7 rounded-md bg-gradient-to-br from-[#7350B5] to-[#A985E6] flex items-center justify-center font-display font-bold text-sm text-white">
              M
            </div>
            <span className="font-display font-semibold text-sm tracking-tight text-white">
              Mevo Strategy Lab
            </span>
          </div>

          <span className="text-[#6F5B84]" aria-hidden="true">
            /
          </span>

          <div className="hidden lg:flex items-center gap-2 text-xs text-[#D6CCE8] min-w-0">
            <span className="font-medium text-white truncate max-w-[200px]">{project.name}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono uppercase">{project.kind}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono">{project.symbol}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono">{project.timeframe}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono text-[#A985E6]">v{project.versionNumber}</span>
          </div>
        </div>

        {/* Zone 2: Primary Workspace Tabs */}
        <nav className="flex items-center gap-1 bg-[#1B1224] p-1 rounded-lg border border-[#3A294B]" aria-label="Workspace Views">
          {navTabs.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onTabChange(tab.id)}
                className={`flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#7350B5] text-white'
                    : 'text-[#C8BBE0] hover:text-white hover:bg-[#2F213D]'
                }`}
              >
                {tab.icon}
                <span>{tab.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Primary Action & Account */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onSaveProject}
            disabled={isSaving}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#7350B5] hover:bg-[#8462C5] text-white text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer disabled:opacity-60"
          >
            <Save className="w-3.5 h-3.5" />
            <span>{isSaving ? 'Saving...' : 'Save'}</span>
          </button>

          {user ? (
            <button
              type="button"
              onClick={onSignOut}
              title={`Signed in as ${user.email ?? 'User'}`}
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-[#47345B] text-[#E4DCF2] hover:bg-[#332442] text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="max-w-[110px] truncate">{user.email?.split('@')[0] ?? 'Account'}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onSignIn}
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-[#47345B] text-[#E4DCF2] hover:bg-[#332442] text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer"
            >
              <LogIn className="w-3.5 h-3.5" />
              <span>Cloud Sign In</span>
            </button>
          )}
        </div>
      </div>

      {/* Studio Command Toolbar (Project, Edit, AI, Backtest, Compile) */}
      <div
        ref={menuRef}
        className="h-10 px-4 bg-[#FFFFFF] text-[#1B1324] border-t border-[#E5DFF0] flex items-center justify-between gap-3 text-xs"
      >
        <div className="flex items-center gap-1.5">
          {/* Project Menu */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setOpenMenu(openMenu === 'project' ? null : 'project')}
              aria-expanded={openMenu === 'project'}
              className="flex items-center gap-1 px-2.5 py-1 rounded hover:bg-[#F7F5FA] font-medium text-[#251A30] whitespace-nowrap cursor-pointer"
            >
              <FolderOpen className="w-3.5 h-3.5 text-[#7350B5]" />
              <span>Project</span>
              <ChevronDown className="w-3 h-3 text-[#655975]" />
            </button>
            {openMenu === 'project' && (
              <div className="absolute left-0 top-full mt-1 w-56 bg-white border border-[#E5DFF0] rounded-lg shadow-lg py-1 z-50 text-xs text-[#1B1324]">
                <button
                  type="button"
                  onClick={() => {
                    onNewProject('ea');
                    setOpenMenu(null);
                  }}
                  className="w-full px-3 py-1.5 text-left hover:bg-[#F7F5FA] flex items-center gap-2 cursor-pointer"
                >
                  <FilePlus2 className="w-3.5 h-3.5 text-[#7350B5]" />
                  <span>New Expert Advisor (EA)</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onNewProject('indicator');
                    setOpenMenu(null);
                  }}
                  className="w-full px-3 py-1.5 text-left hover:bg-[#F7F5FA] flex items-center gap-2 cursor-pointer"
                >
                  <FilePlus2 className="w-3.5 h-3.5 text-[#7350B5]" />
                  <span>New Indicator</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onOpenProjectsModal();
                    setOpenMenu(null);
                  }}
                  className="w-full px-3 py-1.5 text-left hover:bg-[#F7F5FA] flex items-center gap-2 cursor-pointer"
                >
                  <FolderOpen className="w-3.5 h-3.5 text-[#7350B5]" />
                  <span>Open Project...</span>
                </button>
                <div className="my-1 border-t border-[#EFEBF7]" />
                <button
                  type="button"
                  onClick={() => {
                    onSaveProject();
                    setOpenMenu(null);
                  }}
                  className="w-full px-3 py-1.5 text-left hover:bg-[#F7F5FA] flex items-center gap-2 cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5 text-[#7350B5]" />
                  <span>Save</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onSaveAsModal();
                    setOpenMenu(null);
                  }}
                  className="w-full px-3 py-1.5 text-left hover:bg-[#F7F5FA] flex items-center gap-2 cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5 text-[#7350B5]" />
                  <span>Save As...</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onDuplicateProject();
                    setOpenMenu(null);
                  }}
                  className="w-full px-3 py-1.5 text-left hover:bg-[#F7F5FA] flex items-center gap-2 cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5 text-[#7350B5]" />
                  <span>Duplicate Project</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onRenameModal();
                    setOpenMenu(null);
                  }}
                  className="w-full px-3 py-1.5 text-left hover:bg-[#F7F5FA] flex items-center gap-2 cursor-pointer"
                >
                  <Wrench className="w-3.5 h-3.5 text-[#7350B5]" />
                  <span>Rename Project</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onOpenVersionModal();
                    setOpenMenu(null);
                  }}
                  className="w-full px-3 py-1.5 text-left hover:bg-[#F7F5FA] flex items-center gap-2 cursor-pointer"
                >
                  <History className="w-3.5 h-3.5 text-[#7350B5]" />
                  <span>Version History</span>
                </button>
                <div className="my-1 border-t border-[#EFEBF7]" />
                <button
                  type="button"
                  onClick={() => {
                    fileInputRef.current?.click();
                    setOpenMenu(null);
                  }}
                  className="w-full px-3 py-1.5 text-left hover:bg-[#F7F5FA] flex items-center gap-2 cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5 text-[#7350B5]" />
                  <span>Import Project (.json)</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onExportProjectJson();
                    setOpenMenu(null);
                  }}
                  className="w-full px-3 py-1.5 text-left hover:bg-[#F7F5FA] flex items-center gap-2 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5 text-[#7350B5]" />
                  <span>Export Project (.json)</span>
                </button>
              </div>
            )}
            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) onImportProjectJson(file);
                e.target.value = '';
              }}
            />
          </div>

          <span className="h-4 w-px bg-[#E5DFF0]" />

          {/* Undo / Redo / Copy / Paste */}
          <button
            type="button"
            onClick={onUndo}
            disabled={!canUndo}
            aria-label="Undo graph edit"
            title="Undo"
            className="p-1.5 rounded hover:bg-[#F7F5FA] disabled:opacity-35 text-[#251A30] cursor-pointer disabled:cursor-not-allowed"
          >
            <Undo2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onRedo}
            disabled={!canRedo}
            aria-label="Redo graph edit"
            title="Redo"
            className="p-1.5 rounded hover:bg-[#F7F5FA] disabled:opacity-35 text-[#251A30] cursor-pointer disabled:cursor-not-allowed"
          >
            <Redo2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onCopyNode}
            disabled={!hasSelectedNode}
            aria-label="Copy selected node"
            title="Copy selected node"
            className="px-2 py-1 rounded hover:bg-[#F7F5FA] disabled:opacity-35 text-[#251A30] whitespace-nowrap cursor-pointer disabled:cursor-not-allowed"
          >
            Copy
          </button>
          <button
            type="button"
            onClick={onPasteNode}
            disabled={!hasClipboardNode}
            aria-label="Paste copied node"
            title="Paste node"
            className="px-2 py-1 rounded hover:bg-[#F7F5FA] disabled:opacity-35 text-[#251A30] whitespace-nowrap cursor-pointer disabled:cursor-not-allowed"
          >
            Paste
          </button>

          <span className="h-4 w-px bg-[#E5DFF0]" />

          {/* Find Signal */}
          <div className="relative flex items-center">
            <Search className="w-3.5 h-3.5 text-[#655975] absolute left-2 pointer-events-none" />
            <input
              type="search"
              value={signalQuery}
              onChange={(e) => onSignalQueryChange(e.target.value)}
              placeholder="Find signal or node..."
              aria-label="Find signal or node"
              className="pl-7 pr-2 py-1 w-44 rounded border border-[#E5DFF0] bg-[#F7F5FA] text-xs text-[#1B1324] placeholder:text-[#8A7D9B] focus:outline-none focus:border-[#7350B5]"
            />
          </div>
        </div>

        {/* Right Toolbar Actions */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onToggleAiPanel}
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded border text-xs font-medium whitespace-nowrap cursor-pointer transition-colors ${
              isAiPanelOpen
                ? 'bg-[#F3EEFC] border-[#7350B5] text-[#5B3B96]'
                : 'border-[#E5DFF0] text-[#251A30] hover:bg-[#F7F5FA]'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5 text-[#7350B5]" />
            <span>AI Strategy Studio</span>
          </button>

          <button
            type="button"
            onClick={onRunBacktest}
            className="flex items-center gap-1.5 px-2.5 py-1 rounded border border-[#E5DFF0] text-[#251A30] hover:bg-[#F7F5FA] font-medium whitespace-nowrap cursor-pointer"
          >
            <Play className="w-3.5 h-3.5 text-[#7350B5]" />
            <span>Test Strategy</span>
          </button>

          <button
            type="button"
            onClick={onCompileMql5}
            className="flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#251A30] text-white hover:bg-[#372747] font-medium whitespace-nowrap cursor-pointer"
          >
            <Code2 className="w-3.5 h-3.5 text-[#A985E6]" />
            <span>Compile EA</span>
          </button>
        </div>
      </div>
    </header>
  );
};
