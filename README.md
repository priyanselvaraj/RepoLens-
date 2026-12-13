# RepoLens — Codebase Onboarding & Architecture Explorer

RepoLens analyzes any local code repository into an interactive **module dependency graph**, detects **circular dependencies & coupling hotspots**, computes **blast-radius impact**, exports **Mermaid architecture diagrams**, and answers **"Where is X handled?"** questions with exact `file#Lstart-Lend` citations.

Works **100% locally with zero API keys required** (and optionally upgrades Q&A synthesis when `GEMINI_API_KEY` is set).

---

## Key Features
- **Multi-Language Static Analyzer (`TS/JS`, `Python`, `Go`)**: Extracts module dependencies, exported/internal symbols, LOC, fan-in/fan-out, and coupling hotspot scores.
- **Circular Dependency Detection**: Uses Tarjan's Strongly Connected Components (SCC) algorithm (`--fail-on-cycle` flag ready for CI).
- **Blast-Radius Impact Analysis**: Computes upstream dependents and downstream imports up to configurable depth.
- **Cited Hybrid Code Q&A**: CamelCase/snake_case-aware BM25 + symbol/path-boosted retriever returning `[file#Lstart-Lend]` citations (with optional Gemini synthesis).
- **Interactive Web Dashboard**: SVG dependency graph with directory filtering & zoom, symbol inspector, Mermaid `.mmd` exporter, and line-highlighted source viewer.

---

## Architecture

```mermaid
flowchart LR
  subgraph backend_src["backend/src"]
    scanner["scanner.ts"]
    parser["parser.ts"]
    graph["graph.ts"]
    indexer["indexer.ts"]
    server["api/server.ts"]
    cli["cli.ts"]
  end
  subgraph frontend_src["frontend/src"]
    app["App.tsx"]
    graph_ui["DependencyGraph.tsx"]
    ask_ui["AskPanel.tsx"]
  end
  cli --> scanner
  cli --> parser
  cli --> graph
  cli --> indexer
  cli --> server
  app --> graph_ui
  app --> ask_ui
```

See [docs/architecture.md](docs/architecture.md) for detailed design decisions and trade-offs.

---

## Quickstart

### Prerequisites
- **Node.js 24+** (uses native TypeScript execution & built-in `node:test`)

### 1. Run the CLI on any repo
```bash
# Architecture summary, hotspots, and cycle check
node backend/src/cli.ts analyze .

# Export Mermaid diagram
node backend/src/cli.ts analyze . --mermaid

# Fail CI if circular dependencies exist
node backend/src/cli.ts analyze . --fail-on-cycle

# Ask a question with exact file#line citations
node backend/src/cli.ts ask . "Where are circular dependencies detected?"
```

### 2. Launch the Interactive Web UI
```bash
# Install and build the React UI
npm --prefix frontend install
npm run frontend:build

# Start RepoLens API + UI on http://127.0.0.1:4173
npm run serve
```
*(For frontend hot-reload during development, run `npm run serve` in one terminal and `npm run frontend:dev` in another.)*

### 3. Run via Docker
```bash
docker compose up --build
```

---

## Tests & Benchmarks
```bash
# Unit & HTTP API integration tests
npm test

# Self-analysis & retrieval Recall@K benchmark
npm run benchmark
```
