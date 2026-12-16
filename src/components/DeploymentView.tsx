import React, { useState } from 'react';
import {
  CheckCircle2,
  Cloud,
  Download,
  HardDrive,
  Laptop,
  Play,
  Server,
  Terminal,
  AlertTriangle,
} from 'lucide-react';
import type { CompileResponse, StrategyProject } from '../core/types';

interface DeploymentViewProps {
  project: StrategyProject;
  bridgeUrl: string;
  onBridgeUrlChange: (url: string) => void;
  compileResult: CompileResponse | null;
  isCompiling: boolean;
  onCompileMql5: () => void;
  onExportProjectJson: () => void;
  serverCapabilities: {
    geminiConfigured: boolean;
    openaiConfigured: boolean;
    anthropicConfigured: boolean;
    postgresConfigured: boolean;
    metaEditorBridgeConfigured: boolean;
  } | null;
}

function downloadTextFile(filename: string, content: string) {
  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export const DeploymentView: React.FC<DeploymentViewProps> = ({
  project,
  bridgeUrl,
  onBridgeUrlChange,
  compileResult,
  isCompiling,
  onCompileMql5,
  onExportProjectJson,
  serverCapabilities,
}) => {
  const [mt5DataFolder, setMt5DataFolder] = useState(
    'C:\\Users\\Trader\\AppData\\Roaming\\MetaQuotes\\Terminal\\D0E8209F77C8CF37AD8BF550E51FF075\\MQL5',
  );
  const [vpsHost, setVpsHost] = useState('trader@vps.example.com');

  const safeName = project.name.replace(/[^a-zA-Z0-9_-]+/g, '_').replace(/^_+|_+$/g, '') || 'MevoStrategy';

  const handleDownloadMt5Installer = () => {
    const subFolder = project.kind === 'indicator' ? 'Indicators\\Mevo' : 'Experts\\Mevo';
    const script = `# Mevo Strategy Lab — Local MT5 Deployment Script
$TargetDir = "${mt5DataFolder}\\${subFolder}"
New-Item -ItemType Directory -Force -Path $TargetDir | Out-Null
$SourcePath = Join-Path $PSScriptRoot "${safeName}.mq5"
Copy-Item -Path $SourcePath -Destination (Join-Path $TargetDir "${safeName}.mq5") -Force
Write-Host "Copied ${safeName}.mq5 to $TargetDir"
`;
    downloadTextFile(`deploy_${safeName}_mt5.ps1`, script);
  };

  const handleDownloadVpsRunner = () => {
    const script = `#!/usr/bin/env bash
# Mevo Strategy Lab — Standalone Python Strategy VPS Deployment Script
# Target Host: ${vpsHost}
set -euo pipefail
mkdir -p /opt/mevo-strategies/${safeName}
cp ${safeName}.py /opt/mevo-strategies/${safeName}/strategy.py
python3 -m venv /opt/mevo-strategies/${safeName}/.venv
/opt/mevo-strategies/${safeName}/.venv/bin/pip install --upgrade pip pandas numpy
echo "Installed ${safeName} Python runtime on VPS."
`;
    downloadTextFile(`deploy_${safeName}_vps.sh`, script);
  };

  return (
    <div className="h-full overflow-y-auto bg-[#F7F5FA] p-6">
      <div className="max-w-5xl mx-auto space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E5DFF0] pb-4">
          <div>
            <h2 className="font-display text-lg font-semibold text-[#251A30]">
              Deployment & Compilation Hub
            </h2>
            <p className="text-xs text-[#655975] mt-1">
              Target artifact: <span className="font-mono text-[#251A30]">{safeName}</span> ·{' '}
              {project.kind === 'ea' ? 'Expert Advisor' : 'Custom Indicator'} · {project.symbol} {project.timeframe}
            </p>
          </div>
          <button
            type="button"
            onClick={onExportProjectJson}
            className="flex items-center gap-1.5 px-3 py-2 rounded-md border border-[#E5DFF0] bg-white hover:bg-[#FAF8FD] text-xs font-medium text-[#251A30] cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-[#7350B5]" />
            <span>Export Full Project (.json)</span>
          </button>
        </div>

        {/* Grid of 5 Operational Deployment Targets */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* 1. MQL5 Compilation (MetaEditor Bridge) */}
          <div className="bg-white border border-[#E5DFF0] rounded-lg p-5 space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2">
                <Terminal className="w-4 h-4 text-[#7350B5]" />
                <h3 className="font-display text-sm font-semibold text-[#251A30]">
                  1. MQL5 Compilation (MetaEditor Bridge)
                </h3>
              </div>
              <span className="text-[11px] font-mono text-[#655975]">
                {compileResult?.status === 'compiled'
                  ? 'Compiled'
                  : serverCapabilities?.metaEditorBridgeConfigured || bridgeUrl
                    ? 'Bridge configured'
                    : 'Awaiting local Windows bridge'}
              </span>
            </div>
            <p className="text-xs text-[#655975] leading-relaxed">
              Connects to a local Windows MetaEditor 5 HTTP bridge to invoke <code className="font-mono">metaeditor64.exe /compile</code> and return real compiler diagnostics and <code className="font-mono">.ex5</code> output.
            </p>
            <div className="space-y-2">
              <label htmlFor="deploy-bridge-url" className="block text-[11px] text-[#655975]">
                Bridge Endpoint URL
              </label>
              <input
                id="deploy-bridge-url"
                type="url"
                value={bridgeUrl}
                onChange={(e) => onBridgeUrlChange(e.target.value)}
                placeholder="http://127.0.0.1:8787"
                className="w-full px-2.5 py-1.5 rounded border border-[#E5DFF0] bg-[#FAF8FD] font-mono text-xs"
              />
            </div>
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                onClick={onCompileMql5}
                disabled={isCompiling}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded bg-[#7350B5] hover:bg-[#8462C5] text-white text-xs font-medium cursor-pointer disabled:opacity-60"
              >
                <Play className="w-3.5 h-3.5" />
                <span>{isCompiling ? 'Running...' : 'Run Real Compile Check'}</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  downloadTextFile(
                    'mevo-metaeditor-bridge.ps1',
                    `# Run on Windows host with MetaTrader 5 installed\n# See scripts/mevo-metaeditor-bridge.ps1 in repository\nparam([int]$Port=8787,[string]$MetaEditorPath="C:\\Program Files\\MetaTrader 5\\metaeditor64.exe")\nWrite-Host "Use scripts/mevo-metaeditor-bridge.ps1 from project repository on Windows."\n`,
                  )
                }
                className="flex items-center gap-1 px-2.5 py-1.5 rounded border border-[#E5DFF0] text-xs text-[#251A30] hover:bg-[#F7F5FA] cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Bridge Script</span>
              </button>
            </div>
            {compileResult && (
              <div className="p-2.5 rounded bg-[#FAF8FD] border border-[#EFEBF7] font-mono text-[11px] text-[#251A30]">
                {compileResult.status === 'compiled' ? (
                  <span className="text-emerald-700 flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Compiled {compileResult.executableName}
                  </span>
                ) : (
                  <span className="text-amber-700 flex items-center gap-1">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                    {compileResult.rawOutput}
                  </span>
                )}
              </div>
            )}
          </div>

          {/* 2. EA & Indicator Export */}
          <div className="bg-white border border-[#E5DFF0] rounded-lg p-5 space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2">
                <HardDrive className="w-4 h-4 text-[#7350B5]" />
                <h3 className="font-display text-sm font-semibold text-[#251A30]">
                  2. Source Code Export ({project.kind === 'ea' ? 'EA' : 'Indicator'})
                </h3>
              </div>
              <span className="text-[11px] font-mono text-emerald-700">Ready</span>
            </div>
            <p className="text-xs text-[#655975] leading-relaxed">
              Export complete, editable MQL5, MQL4 compatibility source, or Python research strategy files synthesized from your current visual node graph.
            </p>
            <div className="flex flex-wrap gap-2 pt-2">
              <button
                type="button"
                onClick={() => downloadTextFile(`${safeName}.mq5`, project.sourceFiles.mql5)}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded bg-[#251A30] hover:bg-[#362745] text-white text-xs font-medium cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 text-[#A985E6]" />
                <span>Download .mq5</span>
              </button>
              <button
                type="button"
                onClick={() => downloadTextFile(`${safeName}.mq4`, project.sourceFiles.mql4)}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded border border-[#E5DFF0] hover:bg-[#F7F5FA] text-xs font-medium text-[#251A30] cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download .mq4</span>
              </button>
              <button
                type="button"
                onClick={() => downloadTextFile(`${safeName}.py`, project.sourceFiles.python)}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded border border-[#E5DFF0] hover:bg-[#F7F5FA] text-xs font-medium text-[#251A30] cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download .py</span>
              </button>
            </div>
          </div>

          {/* 3. Local MT5 Deployment */}
          <div className="bg-white border border-[#E5DFF0] rounded-lg p-5 space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2">
                <Laptop className="w-4 h-4 text-[#7350B5]" />
                <h3 className="font-display text-sm font-semibold text-[#251A30]">
                  3. Local MetaTrader 5 Deployment
                </h3>
              </div>
              <span className="text-[11px] font-mono text-[#655975]">Script Generator Ready</span>
            </div>
            <p className="text-xs text-[#655975] leading-relaxed">
              Specify your MetaTrader 5 <code className="font-mono">MQL5</code> Data Folder path to generate a PowerShell installer that places the source into <code className="font-mono">{project.kind === 'indicator' ? 'Indicators\\Mevo' : 'Experts\\Mevo'}</code>.
            </p>
            <div>
              <label htmlFor="mt5-data-folder" className="block text-[11px] text-[#655975] mb-1">
                MT5 MQL5 Data Folder Path
              </label>
              <input
                id="mt5-data-folder"
                type="text"
                value={mt5DataFolder}
                onChange={(e) => setMt5DataFolder(e.target.value)}
                className="w-full px-2.5 py-1.5 rounded border border-[#E5DFF0] bg-[#FAF8FD] font-mono text-xs"
              />
            </div>
            <button
              type="button"
              onClick={handleDownloadMt5Installer}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded border border-[#E5DFF0] hover:bg-[#F7F5FA] text-xs font-medium text-[#251A30] cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 text-[#7350B5]" />
              <span>Download MT5 Installer (.ps1)</span>
            </button>
          </div>

          {/* 4. VPS & Cloud Deployment */}
          <div className="bg-white border border-[#E5DFF0] rounded-lg p-5 space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2">
                <Server className="w-4 h-4 text-[#7350B5]" />
                <h3 className="font-display text-sm font-semibold text-[#251A30]">
                  4. VPS & Cloud Deployment
                </h3>
              </div>
              <span className="text-[11px] font-mono text-[#655975]">Requires External Host</span>
            </div>
            <p className="text-xs text-[#655975] leading-relaxed">
              Generate a Python virtual-environment provisioning script for Linux VPS execution, or deploy the standalone Mevo Studio container via the bundled Dockerfile and GitHub Actions workflow.
            </p>
            <div>
              <label htmlFor="vps-host-input" className="block text-[11px] text-[#655975] mb-1">
                Target VPS SSH User & Host
              </label>
              <input
                id="vps-host-input"
                type="text"
                value={vpsHost}
                onChange={(e) => setVpsHost(e.target.value)}
                className="w-full px-2.5 py-1.5 rounded border border-[#E5DFF0] bg-[#FAF8FD] font-mono text-xs"
              />
            </div>
            <button
              type="button"
              onClick={handleDownloadVpsRunner}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded border border-[#E5DFF0] hover:bg-[#F7F5FA] text-xs font-medium text-[#251A30] cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 text-[#7350B5]" />
              <span>Download VPS Provisioner (.sh)</span>
            </button>
          </div>
        </div>

        {/* Cloud Studio Infrastructure Matrix */}
        <div className="bg-white border border-[#E5DFF0] rounded-lg p-5">
          <div className="flex items-center gap-2 mb-3">
            <Cloud className="w-4 h-4 text-[#7350B5]" />
            <h3 className="font-display text-sm font-semibold text-[#251A30]">
              Standalone Studio Runtime Status
            </h3>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-5 gap-3 text-xs">
            {[
              {
                label: 'PostgreSQL Persistence',
                active: serverCapabilities?.postgresConfigured ?? false,
                detail: serverCapabilities?.postgresConfigured ? 'Cloud SQL Connected' : 'Local Draft Mode',
              },
              {
                label: 'Google Gemini API',
                active: serverCapabilities?.geminiConfigured ?? false,
                detail: serverCapabilities?.geminiConfigured ? 'Configured Server-Side' : 'Awaiting Key',
              },
              {
                label: 'OpenAI Provider',
                active: serverCapabilities?.openaiConfigured ?? false,
                detail: serverCapabilities?.openaiConfigured ? 'Configured Server-Side' : 'Awaiting Secret',
              },
              {
                label: 'Anthropic Provider',
                active: serverCapabilities?.anthropicConfigured ?? false,
                detail: serverCapabilities?.anthropicConfigured ? 'Configured Server-Side' : 'Awaiting Secret',
              },
              {
                label: 'MetaEditor Bridge',
                active: Boolean(bridgeUrl) || (serverCapabilities?.metaEditorBridgeConfigured ?? false),
                detail: bridgeUrl ? 'Endpoint Configured' : 'Offline (Static Check)',
              },
            ].map((item) => (
              <div key={item.label} className="p-3 rounded border border-[#EFEBF7] bg-[#FAF8FD]">
                <div className="text-[#655975]">{item.label}</div>
                <div
                  className={`font-mono text-[11px] font-semibold mt-1 ${
                    item.active ? 'text-emerald-700' : 'text-amber-700'
                  }`}
                >
                  {item.detail}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
