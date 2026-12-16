# Mevo Strategy Lab

**Standalone AI-Powered Expert Advisor, Indicator & Quantitative Strategy Development Studio**

Mevo Strategy Lab is an independent browser-based strategy engineering environment featuring a React Flow visual node builder, synchronized MQL5/MQL4/Python Monaco Code Studio, deterministic OHLCV/Walk-Forward/Monte Carlo backtesting, server-side Gemini AI strategy agents, local Windows MetaEditor compiler bridge support, and PostgreSQL persistence via Drizzle ORM.

## Architecture

- **Frontend**: React 19, TypeScript, Tailwind CSS v4, React Flow (`@xyflow/react`), Monaco Editor (`monaco-editor`), TradingView Lightweight Charts (`lightweight-charts`).
- **Backend**: Express (`server.ts`) serving Vite dev middleware / production bundle, Firebase ID token verification, `@google/genai` Interactions API, MQL5 compiler bridge proxy, and PostgreSQL CRUD routes.
- **Database**: Cloud SQL PostgreSQL with Drizzle ORM (`src/db/schema.ts`, `src/db/index.ts`).
- **Core Logic (`src/core/`)**: Decoupled, unit-tested graph validation, AST-from-graph MQL5/MQL4/Python code generator, 40+ component catalog, 6 editable templates, and deterministic quantitative backtesting engine.

## Scripts

- `npm run dev` — Start Express + Vite studio server on port 3000
- `npm run build` — Build production client assets (`dist/`)
- `npm run start` — Start production Express server
- `npm run lint` — TypeScript typecheck (`tsc --noEmit`)
- `npm test` — Run core logic unit tests (`tsx --test src/core/core.test.ts`)

## Windows MetaEditor Compiler Bridge

To compile `.mq5` Expert Advisors and Indicators into `.ex5` binaries using your local MetaTrader 5 installation:

1. Run `scripts/mevo-metaeditor-bridge.ps1` on Windows where `metaeditor64.exe` is installed.
2. Enter `http://127.0.0.1:8787` (or your bridge URL) in the Code Studio or Deployment view.
3. Click **Compile MQL5** to dispatch compilation and view real compiler line diagnostics.
