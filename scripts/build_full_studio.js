import fs from 'node:fs';
import path from 'node:path';

const sourceHtmlPath = path.resolve('public/assets/aistudio/Mevo_EA_Studio_-_Live_Terminal___Diagnostics_Workbench_Fix_247fa5f2.html');
const rawHtml = fs.readFileSync(sourceHtmlPath, 'utf8');

// 1. Extract the <head> tags up to <style>
const headStart = rawHtml.substring(0, rawHtml.indexOf('<style>'));

// 2. Full comprehensive CSS styles with dual-theme tokens
const fullCss = `  <style>
    /* ==========================================================================
       MEVO EA STUDIO — DUAL-THEME DESIGN TOKENS ("Slate Azure" & "Obsidian Amber")
       Zero Purple / Violet. Strictly Cool Slate-Azure and Warm Carbon-Gold.
       ========================================================================== */
    :root,
    :root[data-theme="slate-azure"] {
      --bg-window: #0C1017;
      --bg-app: #11161F;
      --bg-panel: #18202C;
      --bg-panel-header: #1C2534;
      --bg-elevated: #212B3B;
      --bg-active: #2A384D;
      --bg-input: #0E131B;
      --bg-code: #0B1018;

      --border-subtle: #2D394B;
      --border-strong: #3E4F68;

      --accent-primary: #2563EB;
      --accent-secondary: #38BDF8;
      --accent-glow: rgba(56, 189, 248, 0.16);

      --accent-success: #10B981;
      --accent-warning: #F59E0B;
      --accent-danger: #EF4444;

      --text-primary: #F1F5F9;
      --text-secondary: #94A3B8;
      --text-muted: #64748B;

      --code-comment: #64748B;
      --code-keyword: #38BDF8;
      --code-type: #2DD4BF;
      --code-string: #FBBF24;
      --code-number: #34D399;
      --code-func: #7DD3FC;
    }

    :root[data-theme="obsidian-amber"] {
      --bg-window: #090A0C;
      --bg-app: #0D0E10;
      --bg-panel: #15171A;
      --bg-panel-header: #191C20;
      --bg-elevated: #1E2126;
      --bg-active: #282C34;
      --bg-input: #0B0C0E;
      --bg-code: #090A0C;

      --border-subtle: #2E333D;
      --border-strong: #414856;

      --accent-primary: #D97706;
      --accent-secondary: #F59E0B;
      --accent-glow: rgba(245, 158, 11, 0.18);

      --accent-success: #10B981;
      --accent-warning: #FB923C;
      --accent-danger: #F43F5E;

      --text-primary: #F4F4F5;
      --text-secondary: #A1A1AA;
      --text-muted: #71717A;

      --code-comment: #71717A;
      --code-keyword: #F59E0B;
      --code-type: #34D399;
      --code-string: #FBBF24;
      --code-number: #34D399;
      --code-func: #FCD34D;
    }

    body {
      background-color: var(--bg-app);
      color: var(--text-primary);
      font-family: 'Inter', system-ui, -apple-system, sans-serif;
    }

    .font-mono-code {
      font-family: 'JetBrains Mono', monospace;
    }

    .studio-panel {
      background-color: var(--bg-panel);
      border: 1px solid var(--border-subtle);
      border-radius: 8px;
      overflow: hidden;
      display: flex;
      flex-direction: column;
    }

    .studio-panel-header {
      background-color: var(--bg-panel-header);
      border-bottom: 1px solid var(--border-subtle);
      padding: 6px 10px;
      font-size: 11px;
      font-weight: 600;
      color: var(--text-primary);
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 6px;
      flex-shrink: 0;
    }

    .studio-input, .studio-select {
      width: 100%;
      background-color: var(--bg-input);
      border: 1px solid var(--border-subtle);
      border-radius: 5px;
      padding: 5px 8px;
      color: var(--text-primary);
      font-size: 11px;
      outline: none;
      transition: border-color 0.15s;
    }
    .studio-input:focus, .studio-select:focus {
      border-color: var(--accent-secondary);
    }

    .studio-slider {
      width: 100%;
      accent-color: var(--accent-primary);
      cursor: pointer;
    }

    .ribbon-cmd {
      display: flex;
      align-items: center;
      gap: 6px;
      padding: 3px 6px;
      border-radius: 4px;
      font-size: 10.5px;
      color: var(--text-secondary);
      background-color: transparent;
      transition: all 0.12s;
      cursor: pointer;
      text-align: left;
      white-space: nowrap;
    }
    .ribbon-cmd:hover {
      background-color: var(--bg-active);
      color: var(--text-primary);
    }

    .ribbon-pill-active {
      background-color: var(--bg-active) !important;
      color: var(--accent-secondary) !important;
      font-weight: 600;
    }

    /* Interactive Visual Node Canvas */
    .node-canvas-surface {
      background-color: var(--bg-app);
      background-image:
        radial-gradient(circle at 1px 1px, var(--border-strong) 1px, transparent 0),
        linear-gradient(to right, rgba(148, 163, 184, 0.06) 1px, transparent 1px),
        linear-gradient(to bottom, rgba(148, 163, 184, 0.06) 1px, transparent 1px);
      background-size: 22px 22px, 22px 22px, 22px 22px;
      position: relative;
      overflow: hidden;
    }

    .graph-node {
      position: absolute;
      width: 196px;
      background-color: var(--bg-elevated);
      border: 1.5px solid var(--border-subtle);
      border-radius: 7px;
      box-shadow: 0 6px 16px rgba(0, 0, 0, 0.42);
      cursor: grab;
      z-index: 10;
      transition: border-color 0.16s, box-shadow 0.16s, background-color 0.2s;
      touch-action: none;
    }
    .graph-node:hover {
      border-color: var(--border-strong);
    }
    .graph-node.active-node {
      border-color: var(--accent-secondary) !important;
      box-shadow: 0 0 0 1px var(--accent-secondary), 0 8px 20px var(--accent-glow);
    }
    .graph-node.is-dragging {
      cursor: grabbing;
      opacity: 0.95;
      z-index: 30;
    }

    .wire-animated {
      stroke-dasharray: 6 3;
      animation: dashmove 1.4s linear infinite;
    }
    @keyframes dashmove {
      to {
        stroke-dashoffset: -18;
      }
    }

    ::-webkit-scrollbar {
      width: 5px;
      height: 5px;
    }
    ::-webkit-scrollbar-track {
      background: var(--bg-window);
    }
    ::-webkit-scrollbar-thumb {
      background: var(--border-strong);
      border-radius: 3px;
    }
    ::-webkit-scrollbar-thumb:hover {
      background: var(--text-muted);
    }
  </style>
</head>`;

// 3. Extract the clean HTML body (lines 114 to 875)
const bodyStartIdx = rawHtml.indexOf('<body');
const scriptStartIdx = rawHtml.indexOf('<script>', bodyStartIdx);
const cleanBodyHtml = rawHtml.substring(bodyStartIdx, scriptStartIdx).trim();

// 4. Construct complete JavaScript engine
const fullScript = fs.readFileSync(path.resolve('scripts/mevo_studio_script.js'), 'utf8');

const finalHtml = `${headStart.trim()}\n${fullCss}\n${cleanBodyHtml}\n\n  <script>\n${fullScript}\n  </script>\n</body>\n</html>\n`;

fs.writeFileSync(path.resolve('index.html'), finalHtml);
console.log("Successfully generated /index.html with length:", finalHtml.length);
