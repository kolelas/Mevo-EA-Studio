import React, { useState } from 'react';
import { FolderOpen, History, Trash2, X } from 'lucide-react';
import type { StrategyProject } from '../core/types';

export interface SavedProjectSummary {
  id?: number;
  localId: string;
  name: string;
  kind: string;
  symbol: string;
  timeframe: string;
  versionNumber: number;
  updatedAt: string;
  source: 'cloud' | 'local';
  raw: StrategyProject;
}

export interface ProjectVersionSummary {
  id: number;
  versionNumber: number;
  label: string;
  createdAt: string;
  graphJson: unknown;
  strategyConfigJson: unknown;
  sourceFilesJson: unknown;
}

interface OpenProjectsModalProps {
  isOpen: boolean;
  projects: SavedProjectSummary[];
  onClose: () => void;
  onSelectProject: (p: StrategyProject) => void;
  onDeleteProject: (item: SavedProjectSummary) => void;
}

export const OpenProjectsModal: React.FC<OpenProjectsModalProps> = ({
  isOpen,
  projects,
  onClose,
  onSelectProject,
  onDeleteProject,
}) => {
  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Open Strategy Project"
      className="fixed inset-0 z-50 bg-[#251A30]/50 flex items-center justify-center p-4"
    >
      <div className="bg-white border border-[#E5DFF0] rounded-xl w-full max-w-2xl shadow-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#E5DFF0] bg-[#FAF8FD] flex items-center justify-between">
          <div className="flex items-center gap-2 font-display font-semibold text-sm text-[#251A30]">
            <FolderOpen className="w-4 h-4 text-[#7350B5]" />
            <span>Open Strategy Project</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1 rounded hover:bg-[#EFEBF7] text-[#655975] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 max-h-96 overflow-y-auto space-y-2">
          {projects.length === 0 ? (
            <p className="text-xs text-[#655975] py-6 text-center">
              No saved projects yet. Click &ldquo;Save&rdquo; in the top bar to persist your current strategy.
            </p>
          ) : (
            projects.map((item) => (
              <div
                key={`${item.source}-${item.id ?? item.localId}`}
                className="flex items-center justify-between gap-3 p-3 rounded-lg border border-[#EFEBF7] hover:border-[#A985E6] bg-white"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-xs text-[#251A30] truncate">
                      {item.name}
                    </span>
                    <span className="font-mono text-[11px] text-[#7350B5]">
                      {item.source === 'cloud' ? 'PostgreSQL' : 'Local Draft'}
                    </span>
                  </div>
                  <div className="text-[11px] text-[#655975] font-mono mt-0.5">
                    {item.kind.toUpperCase()} · {item.symbol} · {item.timeframe} · v{item.versionNumber} ·{' '}
                    {new Date(item.updatedAt).toLocaleString()}
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      onSelectProject(item.raw);
                      onClose();
                    }}
                    className="px-3 py-1.5 rounded bg-[#7350B5] hover:bg-[#8462C5] text-white text-xs font-medium cursor-pointer"
                  >
                    Open
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteProject(item)}
                    aria-label={`Delete ${item.name}`}
                    className="p-1.5 rounded border border-[#E5DFF0] text-red-700 hover:bg-red-50 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};

interface NamePromptModalProps {
  isOpen: boolean;
  title: string;
  initialName: string;
  confirmLabel: string;
  onClose: () => void;
  onConfirm: (name: string) => void;
}

export const NamePromptModal: React.FC<NamePromptModalProps> = ({
  isOpen,
  title,
  initialName,
  confirmLabel,
  onClose,
  onConfirm,
}) => {
  const [name, setName] = useState(initialName);

  React.useEffect(() => {
    setName(initialName);
  }, [initialName, isOpen]);

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className="fixed inset-0 z-50 bg-[#251A30]/50 flex items-center justify-center p-4"
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (name.trim()) {
            onConfirm(name.trim());
            onClose();
          }
        }}
        className="bg-white border border-[#E5DFF0] rounded-xl w-full max-w-md shadow-xl overflow-hidden"
      >
        <div className="px-5 py-3.5 border-b border-[#E5DFF0] bg-[#FAF8FD] flex items-center justify-between">
          <h3 className="font-display font-semibold text-sm text-[#251A30]">{title}</h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1 rounded hover:bg-[#EFEBF7] text-[#655975] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-5 space-y-3">
          <label htmlFor="project-name-input" className="block text-xs font-medium text-[#655975]">
            Project Name
          </label>
          <input
            id="project-name-input"
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full px-3 py-2 rounded-md border border-[#E5DFF0] bg-[#FAF8FD] text-sm text-[#1B1324] focus:outline-none focus:border-[#7350B5]"
          />
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1.5 rounded border border-[#E5DFF0] text-xs text-[#251A30] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-1.5 rounded bg-[#7350B5] hover:bg-[#8462C5] text-white text-xs font-semibold cursor-pointer"
            >
              {confirmLabel}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
};

interface VersionHistoryModalProps {
  isOpen: boolean;
  versions: ProjectVersionSummary[];
  onClose: () => void;
  onRestoreVersion: (v: ProjectVersionSummary) => void;
}

export const VersionHistoryModal: React.FC<VersionHistoryModalProps> = ({
  isOpen,
  versions,
  onClose,
  onRestoreVersion,
}) => {
  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Project Version History"
      className="fixed inset-0 z-50 bg-[#251A30]/50 flex items-center justify-center p-4"
    >
      <div className="bg-white border border-[#E5DFF0] rounded-xl w-full max-w-lg shadow-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#E5DFF0] bg-[#FAF8FD] flex items-center justify-between">
          <div className="flex items-center gap-2 font-display font-semibold text-sm text-[#251A30]">
            <History className="w-4 h-4 text-[#7350B5]" />
            <span>Project Version History</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1 rounded hover:bg-[#EFEBF7] text-[#655975] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 max-h-80 overflow-y-auto space-y-2">
          {versions.length === 0 ? (
            <p className="text-xs text-[#655975] text-center py-6">
              Save this project while signed in to record PostgreSQL version snapshots.
            </p>
          ) : (
            versions.map((v) => (
              <div
                key={v.id}
                className="flex items-center justify-between p-3 rounded border border-[#EFEBF7] bg-[#FAF8FD] text-xs"
              >
                <div>
                  <div className="font-semibold text-[#251A30]">
                    v{v.versionNumber} — {v.label}
                  </div>
                  <div className="font-mono text-[11px] text-[#655975]">
                    {new Date(v.createdAt).toLocaleString()}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onRestoreVersion(v);
                    onClose();
                  }}
                  className="px-3 py-1 rounded bg-[#251A30] text-white hover:bg-[#3A294B] cursor-pointer"
                >
                  Restore
                </button>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
