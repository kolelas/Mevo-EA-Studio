# Mevo Strategy Lab — System Architecture

## 1. Independence Boundary
Mevo Strategy Lab (`mevo-strategy-lab`) is an independent commercial-grade standalone application with its own schema, API layer, authentication verification, visual node graph format, compiler bridge protocol, and CI/CD configuration.

## 2. Core Data Flow
```
Left Library / AI Strategy Architect
          │
          ▼
  Visual Node Graph (React Flow DAG)  ◄──►  Right Parameter Inspector
          │
          ├──► Graph Validator (Cycle / Port / Trigger / Risk checks)
          ├──► Deterministic AST Code Generator (MQL5 / MQL4 / Python)
          │         └──► Code Studio (Monaco) ──► Windows MetaEditor Bridge
          └──► Deterministic Backtesting Engine (OHLCV / CSV / WF / MC / Grid)
                    └──► Lightweight Charts Equity Curve & Trade Ledger
```

## 3. PostgreSQL Schema (`src/db/schema.ts`)
- `users`: Firebase UID & email synchronization
- `projects`: Full strategy definition, React Flow graph JSON, source bundle, backtest config, and AI config
- `project_versions`: Immutable snapshots created on Save
- `backtest_runs`: Recorded simulation KPIs per project
- `application_logs`: Studio audit trail
