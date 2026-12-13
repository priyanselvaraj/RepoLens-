import fs from "node:fs";
import path from "node:path";
import { analyzeRepository } from "./analyzer/index.ts";
import { computeImpact } from "./analyzer/graph.ts";
import { createRepoLensServer } from "./api/server.ts";
import {
  answerQuestion,
  buildChunks,
  CodeIndex,
} from "./retrieval/indexer.ts";
import type { SymbolInfo } from "./types.ts";

function printHelp(): void {
  console.log(`RepoLens — Codebase Onboarding & Architecture Explorer

Usage:
  repolens analyze [path] [--json] [--mermaid] [--fail-on-cycle]
  repolens impact  [path] --file <relative-path> [--depth 5]
  repolens ask     [path] "<question>" [--top-k 5]
  repolens serve   [path] [--port 4173]
`);
}

function getFlagValue(args: string[], flag: string): string | undefined {
  const idx = args.indexOf(flag);
  if (idx === -1 || idx + 1 >= args.length) return undefined;
  return args[idx + 1];
}

async function main(): Promise<void> {
  const rawArgs = process.argv.slice(2);
  const command = rawArgs[0];

  if (!command || command === "--help" || command === "-h") {
    printHelp();
    return;
  }

  const rest = rawArgs.slice(1);
  const positional = rest.filter((a, i) => {
    if (a.startsWith("-")) return false;
    const prev = rest[i - 1];
    if (prev === "--port" || prev === "--file" || prev === "--depth" || prev === "--top-k") {
      return false;
    }
    return true;
  });

  if (command === "analyze") {
    const targetPath = positional[0] ?? ".";
    const asJson = rest.includes("--json");
    const onlyMermaid = rest.includes("--mermaid");
    const failOnCycle = rest.includes("--fail-on-cycle");

    const { analysis } = analyzeRepository(targetPath);

    if (asJson) {
      console.log(JSON.stringify(analysis, null, 2));
    } else if (onlyMermaid) {
      console.log(analysis.mermaidDiagram);
    } else {
      console.log(`RepoLens Analysis: ${analysis.repoRoot}`);
      console.log(
        `Files: ${analysis.metrics.totalFiles} | LOC: ${analysis.metrics.totalLoc} | Symbols: ${analysis.metrics.totalSymbols} | Edges: ${analysis.metrics.totalEdges} | Cycles: ${analysis.metrics.cycleCount}`,
      );
      console.log("\nTop Coupling Hotspots:");
      for (const h of analysis.metrics.topHotspots.slice(0, 5)) {
        console.log(
          `  - ${h.filePath} (score=${h.hotspotScore}, in=${h.fanIn}, out=${h.fanOut}, loc=${h.loc})`,
        );
      }
      if (analysis.cycles.length > 0) {
        console.log("\nCircular Dependency Groups:");
        for (const cycle of analysis.cycles) {
          console.log(`  - ${cycle.join(" <-> ")}`);
        }
      }
    }

    if (failOnCycle && analysis.cycles.length > 0) {
      process.exitCode = 1;
    }
    return;
  }

  if (command === "impact") {
    const targetPath = positional[0] ?? ".";
    const file = getFlagValue(rest, "--file");
    const depth = Number(getFlagValue(rest, "--depth") ?? "5");
    if (!file) {
      console.error("Missing required --file <relative-path> flag");
      process.exitCode = 1;
      return;
    }
    const { analysis } = analyzeRepository(targetPath);
    const report = computeImpact(analysis, file, Number.isFinite(depth) ? depth : 5);
    console.log(JSON.stringify(report, null, 2));
    return;
  }

  if (command === "ask") {
    const targetPath = positional.length >= 2 ? positional[0] : ".";
    const question = positional.length >= 2 ? positional[1] : positional[0];
    if (!question) {
      console.error("Please provide a question to ask.");
      process.exitCode = 1;
      return;
    }
    const topK = Number(getFlagValue(rest, "--top-k") ?? "5");
    const { analysis, files } = analyzeRepository(targetPath);
    const symbolsByFile = new Map<string, SymbolInfo[]>();
    for (const node of analysis.nodes) symbolsByFile.set(node.id, node.symbols);
    const index = new CodeIndex(buildChunks(files, symbolsByFile));
    const response = await answerQuestion(analysis, index, question, {
      topK: Number.isFinite(topK) ? topK : 5,
    });
    console.log(response.answer);
    return;
  }

  if (command === "serve") {
    const targetPath = positional[0] ?? ".";
    const port = Number(getFlagValue(rest, "--port") ?? "4173");
    const candidateStatic = path.resolve(
      import.meta.dirname,
      "../../frontend/dist",
    );
    const staticDir = fs.existsSync(candidateStatic)
      ? candidateStatic
      : undefined;

    const { server } = createRepoLensServer({
      initialRepoPath: targetPath,
      staticDir,
    });

    server.listen(port, "127.0.0.1", () => {
      console.log(`RepoLens server listening at http://127.0.0.1:${port}`);
    });
    return;
  }

  console.error(`Unknown command: ${command}`);
  printHelp();
  process.exitCode = 1;
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exitCode = 1;
});
