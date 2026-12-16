import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI } from '@google/genai';
import { createServer as createViteServer } from 'vite';
import { requireAuth, type AuthRequest } from './src/middleware/auth.ts';
import {
  createUserProject,
  deleteUserProject,
  getOrCreateUser,
  listBacktestRuns,
  listProjectVersions,
  listUserProjects,
  recordBacktestRun,
  updateUserProject,
  type SaveProjectPayload,
} from './src/db/queries.ts';
import { COMPONENT_CATALOG } from './src/core/catalog.ts';
import type { AiAgentRole, AiProviderId, CompilerDiagnostic } from './src/core/types.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env['PORT'] ?? 3000);

const ai = process.env['GEMINI_API_KEY']
  ? new GoogleGenAI({
      apiKey: process.env['GEMINI_API_KEY'],
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    })
  : null;

const AGENT_SYSTEM_INSTRUCTIONS: Record<AiAgentRole, string> = {
  strategy_architect:
    'You are the Principal Strategy Architect inside Mevo Strategy Lab. Design coherent, risk-bounded algorithmic trading strategies using valid catalog node IDs, clean DAG edges, and realistic parameters. Never fabricate backtest returns.',
  mql5_developer:
    'You are a Senior MQL5 Expert Advisor Engineer. Review or generate strict MetaTrader 5 MQL5 code using <Trade\\Trade.mqh>, CTrade, proper symbol normalization, handle lifecycle management, and zero MQL4 substitutions.',
  python_developer:
    'You are a Quantitative Python Developer. Produce clean, vectorized pandas/numpy strategy code with explicit type hints and deterministic signal logic.',
  quantitative_analyst:
    'You are a Quantitative Researcher. Analyze strategy logic for market regime dependency, sample-size sensitivity, transaction cost drag, and potential overfitting without claiming predictive certainty.',
  risk_analyst:
    'You are a Risk Management Specialist. Audit position sizing, stop-loss placement, daily loss limits, max drawdown circuit breakers, spread gates, and session filters.',
  code_auditor:
    'You are a Trading Systems Code Auditor. Inspect MQL5/MQL4/Python code for execution bugs, missing StopLevel/FreezeLevel checks, division by zero, uninitialized handles, and magic-number collisions.',
  optimization_agent:
    'You are a Strategy Optimization Engineer. Propose concrete, bounded parameter improvements and explain expected trade-offs (e.g. win-rate vs payoff ratio, signal frequency vs drawdown).',
};

function runStaticMql5Check(source: string): CompilerDiagnostic[] {
  const diagnostics: CompilerDiagnostic[] = [];
  const lines = source.split(/\r?\n/);
  let braceDepth = 0;

  lines.forEach((line, idx) => {
    const trimmed = line.trim();
    if (!trimmed.startsWith('//')) {
      for (const ch of line) {
        if (ch === '{') braceDepth += 1;
        if (ch === '}') braceDepth -= 1;
        if (braceDepth < 0) {
          diagnostics.push({
            line: idx + 1,
            column: 1,
            severity: 'error',
            code: 'MEVO_BRACE_UNBALANCED',
            message: 'Unexpected closing brace "}" without matching opening brace.',
          });
          braceDepth = 0;
        }
      }
    }
  });

  if (braceDepth !== 0) {
    diagnostics.push({
      line: lines.length,
      column: 1,
      severity: 'error',
      code: 'MEVO_BRACE_EOF',
      message: `Unclosed block detected (${braceDepth} unclosed "{").`,
    });
  }

  if (!/\bOnInit\s*\(/.test(source)) {
    diagnostics.push({
      line: 1,
      column: 1,
      severity: 'warning',
      code: 'MEVO_NO_ONINIT',
      message: 'No OnInit() entry handler found.',
    });
  }

  if (!/\b(OnTick|OnCalculate)\s*\(/.test(source)) {
    diagnostics.push({
      line: 1,
      column: 1,
      severity: 'error',
      code: 'MEVO_NO_EVENT_HANDLER',
      message: 'Missing OnTick() (EA) or OnCalculate() (Indicator) event handler.',
    });
  }

  return diagnostics;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '4mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      service: 'mevo-strategy-lab',
      capabilities: {
        geminiConfigured: Boolean(process.env['GEMINI_API_KEY']),
        openaiConfigured: Boolean(process.env['OPENAI_API_KEY']),
        anthropicConfigured: Boolean(process.env['ANTHROPIC_API_KEY']),
        postgresConfigured: Boolean(process.env['SQL_HOST'] && process.env['SQL_DB_NAME']),
        metaEditorBridgeConfigured: Boolean(process.env['METAEDITOR_BRIDGE_URL']),
      },
    });
  });

  // Auth verification + atomic PostgreSQL user sync
  app.get('/api/auth/me', requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user!.uid;
      const email = req.user!.email ?? '';
      const displayName = typeof req.user!.name === 'string' ? req.user!.name : '';
      const user = await getOrCreateUser(uid, email, displayName);
      res.json({ user });
    } catch (error) {
      console.error('Auth sync error:', error);
      res.status(500).json({ error: 'Failed to synchronize authenticated user.' });
    }
  });

  // Projects CRUD (PostgreSQL)
  app.get('/api/projects', requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user!.uid;
      const email = req.user!.email ?? '';
      await getOrCreateUser(uid, email);
      const rows = await listUserProjects(uid);
      res.json({ projects: rows });
    } catch (error) {
      console.error('List projects error:', error);
      res.status(500).json({ error: 'Failed to load saved projects.' });
    }
  });

  app.post('/api/projects', requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user!.uid;
      const email = req.user!.email ?? '';
      const payload = req.body as SaveProjectPayload;
      if (!payload?.name || !payload?.graphJson || !payload?.strategyConfigJson) {
        res.status(400).json({ error: 'Project name, graph, and strategy configuration are required.' });
        return;
      }
      const created = await createUserProject(uid, email, payload);
      res.status(201).json({ project: created });
    } catch (error) {
      console.error('Create project error:', error);
      res.status(500).json({ error: 'Failed to save project to PostgreSQL.' });
    }
  });

  app.put('/api/projects/:id', requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user!.uid;
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({ error: 'Invalid project ID.' });
        return;
      }
      const body = req.body as SaveProjectPayload & { createVersionSnapshot?: boolean };
      const updated = await updateUserProject(uid, id, body, body.createVersionSnapshot ?? true);
      if (!updated) {
        res.status(404).json({ error: 'Project not found.' });
        return;
      }
      res.json({ project: updated });
    } catch (error) {
      console.error('Update project error:', error);
      res.status(500).json({ error: 'Failed to update project.' });
    }
  });

  app.delete('/api/projects/:id', requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user!.uid;
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({ error: 'Invalid project ID.' });
        return;
      }
      const deleted = await deleteUserProject(uid, id);
      if (!deleted) {
        res.status(404).json({ error: 'Project not found.' });
        return;
      }
      res.json({ deleted: true });
    } catch (error) {
      console.error('Delete project error:', error);
      res.status(500).json({ error: 'Failed to delete project.' });
    }
  });

  app.get('/api/projects/:id/versions', requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user!.uid;
      const id = Number(req.params.id);
      const versions = await listProjectVersions(uid, id);
      res.json({ versions });
    } catch (error) {
      console.error('List versions error:', error);
      res.status(500).json({ error: 'Failed to load project versions.' });
    }
  });

  app.get('/api/projects/:id/backtests', requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user!.uid;
      const id = Number(req.params.id);
      const runs = await listBacktestRuns(uid, id);
      res.json({ runs });
    } catch (error) {
      console.error('List backtest runs error:', error);
      res.status(500).json({ error: 'Failed to load backtest history.' });
    }
  });

  app.post('/api/projects/:id/backtests', requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user!.uid;
      const email = req.user!.email ?? '';
      const id = Number(req.params.id);
      const run = await recordBacktestRun(uid, email, id, req.body);
      if (!run) {
        res.status(404).json({ error: 'Project not found.' });
        return;
      }
      res.status(201).json({ run });
    } catch (error) {
      console.error('Record backtest run error:', error);
      res.status(500).json({ error: 'Failed to save backtest run.' });
    }
  });

  // Server-Side AI Strategy Studio Endpoint
  app.post('/api/ai/strategy', async (req, res) => {
    try {
      const {
        provider = 'gemini',
        agent = 'strategy_architect',
        action = 'analyze',
        prompt,
        project,
      } = req.body as {
        provider?: AiProviderId;
        agent?: AiAgentRole;
        action?: 'generate_graph' | 'analyze' | 'optimize' | 'explain' | 'audit';
        prompt?: string;
        project?: {
          name?: string;
          kind?: string;
          symbol?: string;
          timeframe?: string;
          strategyConfig?: Record<string, unknown>;
          graph?: { nodes: unknown[]; edges: unknown[] };
          sourceFiles?: { mql5?: string; python?: string };
        };
      };

      if (!prompt || typeof prompt !== 'string' || !prompt.trim()) {
        res.status(400).json({ error: 'Prompt text is required.' });
        return;
      }

      if (provider === 'openai') {
        if (!process.env['OPENAI_API_KEY']) {
          res.status(503).json({
            error:
              'OpenAI provider is not configured on this server (OPENAI_API_KEY is unset). Switch provider to Google Gemini or configure OPENAI_API_KEY in server environment secrets.',
          });
          return;
        }
        const openAiResp = await fetch('https://api.openai.com/v1/chat/completions', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${process.env['OPENAI_API_KEY']}`,
          },
          body: JSON.stringify({
            model: 'gpt-4o-mini',
            messages: [
              { role: 'system', content: AGENT_SYSTEM_INSTRUCTIONS[agent] },
              {
                role: 'user',
                content: `Action: ${action}\nPrompt: ${prompt}\nContext: ${JSON.stringify(project ?? {}).slice(0, 8000)}`,
              },
            ],
          }),
        });
        if (!openAiResp.ok) {
          const errText = await openAiResp.text();
          res.status(openAiResp.status).json({ error: `OpenAI API error: ${errText}` });
          return;
        }
        const openAiJson = (await openAiResp.json()) as {
          choices?: Array<{ message?: { content?: string } }>;
        };
        res.json({
          provider: 'openai',
          agent,
          action,
          summary: openAiJson.choices?.[0]?.message?.content ?? '',
        });
        return;
      }

      if (provider === 'anthropic') {
        if (!process.env['ANTHROPIC_API_KEY']) {
          res.status(503).json({
            error:
              'Anthropic provider is not configured on this server (ANTHROPIC_API_KEY is unset). Switch provider to Google Gemini or configure ANTHROPIC_API_KEY in server environment secrets.',
          });
          return;
        }
        const anthResp = await fetch('https://api.anthropic.com/v1/messages', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-api-key': process.env['ANTHROPIC_API_KEY'],
            'anthropic-version': '2023-06-01',
          },
          body: JSON.stringify({
            model: 'claude-3-5-sonnet-latest',
            max_tokens: 2048,
            system: AGENT_SYSTEM_INSTRUCTIONS[agent],
            messages: [
              {
                role: 'user',
                content: `Action: ${action}\nPrompt: ${prompt}\nContext: ${JSON.stringify(project ?? {}).slice(0, 8000)}`,
              },
            ],
          }),
        });
        if (!anthResp.ok) {
          const errText = await anthResp.text();
          res.status(anthResp.status).json({ error: `Anthropic API error: ${errText}` });
          return;
        }
        const anthJson = (await anthResp.json()) as {
          content?: Array<{ text?: string }>;
        };
        res.json({
          provider: 'anthropic',
          agent,
          action,
          summary: anthJson.content?.[0]?.text ?? '',
        });
        return;
      }

      // Default: Google Gemini via @google/genai Interactions API
      if (!ai) {
        res.status(503).json({
          error:
            'GEMINI_API_KEY is not configured in server secrets. Configure GEMINI_API_KEY in Settings > Secrets to use AI Strategy Studio.',
        });
        return;
      }

      const catalogIds = COMPONENT_CATALOG.map((c) => `${c.id} (${c.category}: ${c.name})`).join(', ');
      const sysInstruction = `${AGENT_SYSTEM_INSTRUCTIONS[agent]} Available component catalog IDs: ${catalogIds}.`;

      if (action === 'generate_graph') {
        const interaction = await ai.interactions.create({
          model: 'gemini-4-hydrogen',
          system_instruction: sysInstruction,
          input: `Generate a trading strategy node graph and risk parameters for: "${prompt}". Current symbol: ${project?.symbol ?? 'EURUSD'}, timeframe: ${project?.timeframe ?? 'H1'}. Return a clean DAG starting with a trigger node (trigger_on_bar or trigger_on_tick), indicator/structure/ml nodes, optional logic_and/logic_or gate, risk nodes, and order node.`,
          store: false,
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: {
              type: 'object',
              properties: {
                strategyName: { type: 'string' },
                description: { type: 'string' },
                symbol: { type: 'string' },
                timeframe: { type: 'string' },
                riskPercent: { type: 'number' },
                stopLossPips: { type: 'integer' },
                takeProfitPips: { type: 'integer' },
                nodes: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      id: { type: 'string' },
                      catalogId: { type: 'string' },
                      label: { type: 'string' },
                      x: { type: 'number' },
                      y: { type: 'number' },
                      paramsJson: { type: 'string' },
                    },
                    required: ['id', 'catalogId', 'x', 'y'],
                  },
                },
                edges: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      source: { type: 'string' },
                      target: { type: 'string' },
                    },
                    required: ['source', 'target'],
                  },
                },
                explanation: { type: 'string' },
              },
              required: ['strategyName', 'description', 'nodes', 'edges', 'explanation'],
            },
          },
        });

        const rawJson = interaction.output_text?.trim() || '{}';
        const parsed = JSON.parse(rawJson);
        res.json({
          provider: 'gemini',
          agent,
          action,
          generated: parsed,
          summary: parsed.explanation ?? 'Generated strategy specification.',
        });
        return;
      }

      const contextSnippet = JSON.stringify({
        name: project?.name,
        kind: project?.kind,
        symbol: project?.symbol,
        timeframe: project?.timeframe,
        strategyConfig: project?.strategyConfig,
        nodeCount: project?.graph?.nodes?.length ?? 0,
        nodes: project?.graph?.nodes ?? [],
        edges: project?.graph?.edges ?? [],
        mql5Preview: project?.sourceFiles?.mql5?.slice(0, 4000) ?? '',
      });

      const interaction = await ai.interactions.create({
        model: 'gemini-4-hydrogen',
        system_instruction: sysInstruction,
        input: `Action: ${action}\nUser Request: ${prompt}\n\nProject Snapshot:\n${contextSnippet}`,
        store: false,
      });

      res.json({
        provider: 'gemini',
        agent,
        action,
        summary: interaction.output_text ?? 'No output returned by model.',
      });
    } catch (error) {
      console.error('AI Strategy endpoint error:', error);
      const message = error instanceof Error ? error.message : 'AI request failed.';
      res.status(500).json({ error: message });
    }
  });

  // Real MQL5 Compiler Bridge integration (honest status, never simulated success)
  app.post('/api/compile/mql5', async (req, res) => {
    try {
      const { fileName, sourceCode, bridgeUrlOverride } = req.body as {
        fileName?: string;
        sourceCode?: string;
        bridgeUrlOverride?: string;
      };

      if (!sourceCode || typeof sourceCode !== 'string') {
        res.status(400).json({ error: 'MQL5 sourceCode is required.' });
        return;
      }

      const staticDiagnostics = runStaticMql5Check(sourceCode);
      const bridgeUrl =
        (typeof bridgeUrlOverride === 'string' && bridgeUrlOverride.trim()) ||
        process.env['METAEDITOR_BRIDGE_URL'] ||
        '';

      if (!bridgeUrl) {
        res.json({
          status: 'bridge_offline',
          bridgeUrl: null,
          compilerVersion: null,
          diagnostics: staticDiagnostics,
          rawOutput:
            'Static pre-check completed. Local Windows MetaEditor Compiler Bridge URL is not configured; no .ex5 binary was compiled.',
        });
        return;
      }

      // Validate bridgeUrl is HTTP/HTTPS
      let parsedUrl: URL;
      try {
        parsedUrl = new URL(bridgeUrl);
        if (!['http:', 'https:'].includes(parsedUrl.protocol)) {
          throw new Error('Invalid protocol');
        }
      } catch {
        res.status(400).json({ error: 'Bridge URL must be a valid http:// or https:// URL.' });
        return;
      }

      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 8000);
        const bridgeResp = await fetch(`${parsedUrl.origin}/compile`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ fileName: fileName || 'MevoStrategy.mq5', sourceCode }),
          signal: controller.signal,
        });
        clearTimeout(timer);

        if (!bridgeResp.ok) {
          const text = await bridgeResp.text();
          res.json({
            status: 'compile_failed',
            bridgeUrl: parsedUrl.origin,
            compilerVersion: null,
            diagnostics: staticDiagnostics,
            rawOutput: `MetaEditor bridge returned HTTP ${bridgeResp.status}: ${text}`,
          });
          return;
        }

        const bridgeData = (await bridgeResp.json()) as {
          success?: boolean;
          compilerVersion?: string;
          diagnostics?: CompilerDiagnostic[];
          rawOutput?: string;
          executableName?: string;
        };

        res.json({
          status: bridgeData.success ? 'compiled' : 'compile_failed',
          bridgeUrl: parsedUrl.origin,
          compilerVersion: bridgeData.compilerVersion ?? 'MetaEditor CLI',
          diagnostics: bridgeData.diagnostics ?? staticDiagnostics,
          rawOutput: bridgeData.rawOutput ?? '',
          executableName: bridgeData.executableName,
        });
      } catch (connErr) {
        const reason = connErr instanceof Error ? connErr.message : 'Connection failed';
        res.json({
          status: 'bridge_offline',
          bridgeUrl: parsedUrl.origin,
          compilerVersion: null,
          diagnostics: staticDiagnostics,
          rawOutput: `Could not reach MetaEditor Compiler Bridge at ${parsedUrl.origin} (${reason}). Static syntax pre-check ran instead.`,
        });
      }
    } catch (error) {
      console.error('Compile endpoint error:', error);
      res.status(500).json({ error: 'Compiler service error.' });
    }
  });

  if (process.env['NODE_ENV'] !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Mevo Strategy Lab server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Mevo Strategy Lab server:', err);
  process.exit(1);
});
