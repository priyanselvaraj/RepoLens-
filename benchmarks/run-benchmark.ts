import path from "node:path";
import { analyzeRepository } from "../backend/src/analyzer/index.ts";
import { buildChunks, CodeIndex } from "../backend/src/retrieval/indexer.ts";
import type { SymbolInfo } from "../backend/src/types.ts";

interface EvalCase {
  query: string;
  expectedFile: string;
}

const SELF_BENCHMARK_CASES: EvalCase[] = [
  {
    query: "How are strongly connected components and circular dependencies found?",
    expectedFile: "backend/src/analyzer/graph.ts",
  },
  {
    query: "How are relative TypeScript and Python imports resolved to files?",
    expectedFile: "backend/src/analyzer/parser.ts",
  },
  {
    query: "Where are ignored directories and binary file guards configured?",
    expectedFile: "backend/src/analyzer/scanner.ts",
  },
  {
    query: "How does BM25 code chunk scoring boost symbol and path matches?",
    expectedFile: "backend/src/retrieval/indexer.ts",
  },
  {
    query: "Where is directory traversal prevented when reading source files?",
    expectedFile: "backend/src/api/server.ts",
  },
];

function runBenchmark(): void {
  const repoRoot = path.resolve(import.meta.dirname, "..");
  const startMs = performance.now();
  const { analysis, files } = analyzeRepository(repoRoot, {
    ignoreDirs: new Set(["node_modules", ".git", "dist", "benchmarks"]),
  });
  const analyzeMs = performance.now() - startMs;

  const symbolsByFile = new Map<string, SymbolInfo[]>();
  for (const node of analysis.nodes) symbolsByFile.set(node.id, node.symbols);

  const indexStartMs = performance.now();
  const chunks = buildChunks(files, symbolsByFile);
  const index = new CodeIndex(chunks);
  const indexMs = performance.now() - indexStartMs;

  let recallAt1 = 0;
  let recallAt3 = 0;

  for (const item of SELF_BENCHMARK_CASES) {
    const hits = index.search(item.query, 3);
    const hitFiles = hits.map((h) => h.chunk.filePath);
    if (hitFiles[0] === item.expectedFile) recallAt1++;
    if (hitFiles.includes(item.expectedFile)) recallAt3++;
  }

  const total = SELF_BENCHMARK_CASES.length;
  console.log("=== RepoLens Self-Benchmark ===");
  console.log(`Files analyzed: ${analysis.metrics.totalFiles}`);
  console.log(`Code chunks indexed: ${chunks.length}`);
  console.log(`Static analysis latency: ${analyzeMs.toFixed(1)} ms`);
  console.log(`Index build latency: ${indexMs.toFixed(1)} ms`);
  console.log(
    `Retrieval Recall@1: ${recallAt1}/${total} (${((recallAt1 / total) * 100).toFixed(0)}%)`,
  );
  console.log(
    `Retrieval Recall@3: ${recallAt3}/${total} (${((recallAt3 / total) * 100).toFixed(0)}%)`,
  );
}

runBenchmark();
