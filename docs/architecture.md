# RepoLens Architecture

## Design Goals
1. **Zero-Config Local Execution**: Static graph analysis, cycle detection, impact analysis, and cited BM25 retrieval run locally with zero external API keys or databases required.
2. **Exact File & Line Citations**: Every symbol and code chunk tracks exact 1-based `startLine` and `endLine` boundaries so UI citations link directly to highlighted source lines.
3. **Optional LLM Synthesis**: When `GEMINI_API_KEY` is provided, retrieved chunks are passed as grounded context to Gemini; if unavailable or offline, RepoLens falls back deterministically to extractive cited output.

## Pipeline Overview
```
Repository Folder
  ├── scanner.ts   ──► Filters ignored dirs & binary files, computes LOC & language
  ├── parser.ts    ──► Extracts imports (TS/JS/Python/Go) & top-level symbols + line ranges
  ├── graph.ts     ──► Builds adjacency graph, Tarjan SCC cycles, hotspot scores, Mermaid diagram
  └── indexer.ts   ──► Line-bounded chunks + CamelCase/snake_case BM25 + symbol/path boost
```

## Key Trade-Offs
- **Regex/Line-Block Parsing vs. Heavy Language Servers**: Chosen so RepoLens parses TypeScript, JavaScript, Python, and Go in milliseconds without requiring target-repo build toolchains (`tsc`, `pip`, `go`) to be installed.
- **Tarjan SCC for Cycle Detection**: Reports maximal mutually-dependent module groups cleanly in `O(V + E)` time instead of exploding exponentially on dense cycle subgraphs.
- **Static + Hybrid Retrieval**: Combining BM25 term frequency with explicit symbol-name and file-path boosts significantly improves top-1 retrieval for architectural queries like *"Where is X implemented?"*.
