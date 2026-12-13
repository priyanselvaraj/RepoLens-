import path from "node:path";
import type {
  AnalysisResult,
  GraphEdge,
  GraphMetrics,
  GraphNode,
  ImpactNode,
  ImpactReport,
  ParsedFile,
} from "../types.ts";

/**
 * Finds strongly connected components (Tarjan's algorithm) with >1 node
 * to report circular dependency groups deterministically.
 */
export function findCircularDependencies(
  nodeIds: string[],
  adjacency: Map<string, string[]>,
): string[][] {
  let index = 0;
  const indices = new Map<string, number>();
  const lowLink = new Map<string, number>();
  const stack: string[] = [];
  const onStack = new Set<string>();
  const cycles: string[][] = [];

  function strongConnect(v: string): void {
    indices.set(v, index);
    lowLink.set(v, index);
    index++;
    stack.push(v);
    onStack.add(v);

    for (const w of adjacency.get(v) ?? []) {
      if (!indices.has(w)) {
        strongConnect(w);
        lowLink.set(v, Math.min(lowLink.get(v)!, lowLink.get(w)!));
      } else if (onStack.has(w)) {
        lowLink.set(v, Math.min(lowLink.get(v)!, indices.get(w)!));
      }
    }

    if (lowLink.get(v) === indices.get(v)) {
      const scc: string[] = [];
      while (true) {
        const w = stack.pop()!;
        onStack.delete(w);
        scc.push(w);
        if (w === v) break;
      }
      if (scc.length > 1) {
        scc.sort();
        cycles.push(scc);
      }
    }
  }

  for (const id of [...nodeIds].sort()) {
    if (!indices.has(id)) {
      strongConnect(id);
    }
  }

  cycles.sort((a, b) => a[0].localeCompare(b[0]));
  return cycles;
}

function sanitizeMermaidId(filePath: string): string {
  return "n_" + filePath.replace(/[^a-zA-Z0-9_]/g, "_");
}

export function generateMermaidDiagram(
  nodes: GraphNode[],
  edges: GraphEdge[],
  options: { maxNodes?: number; groupByDirectory?: boolean } = {},
): string {
  const maxNodes = options.maxNodes ?? 40;
  const groupByDir = options.groupByDirectory ?? true;

  const selectedNodes = [...nodes]
    .sort((a, b) => b.hotspotScore - a.hotspotScore || a.id.localeCompare(b.id))
    .slice(0, maxNodes);
  const selectedIds = new Set(selectedNodes.map((n) => n.id));

  const lines: string[] = ["flowchart LR"];

  if (groupByDir) {
    const byDir = new Map<string, GraphNode[]>();
    for (const node of selectedNodes) {
      const dir = node.directory || ".";
      const group = byDir.get(dir) ?? [];
      group.push(node);
      byDir.set(dir, group);
    }

    for (const [dir, dirNodes] of [...byDir.entries()].sort((a, b) =>
      a[0].localeCompare(b[0]),
    )) {
      const subId = sanitizeMermaidId(`dir_${dir}`);
      lines.push(`  subgraph ${subId}["${dir}"]`);
      for (const node of dirNodes.sort((a, b) => a.id.localeCompare(b.id))) {
        const label = path.posix.basename(node.id);
        lines.push(`    ${sanitizeMermaidId(node.id)}["${label}"]`);
      }
      lines.push("  end");
    }
  } else {
    for (const node of selectedNodes) {
      lines.push(`  ${sanitizeMermaidId(node.id)}["${node.id}"]`);
    }
  }

  for (const edge of edges) {
    if (!selectedIds.has(edge.from) || !selectedIds.has(edge.to)) continue;
    const fromId = sanitizeMermaidId(edge.from);
    const toId = sanitizeMermaidId(edge.to);
    if (edge.inCycle) {
      lines.push(`  ${fromId} -. cycle .-> ${toId}`);
    } else {
      lines.push(`  ${fromId} --> ${toId}`);
    }
  }

  return lines.join("\n");
}

export function buildDependencyGraph(
  repoRoot: string,
  parsedFiles: ParsedFile[],
): AnalysisResult {
  const adjacency = new Map<string, string[]>();
  const reverseAdjacency = new Map<string, string[]>();

  for (const pf of parsedFiles) {
    adjacency.set(pf.filePath, pf.resolvedImports);
    if (!reverseAdjacency.has(pf.filePath)) {
      reverseAdjacency.set(pf.filePath, []);
    }
    for (const target of pf.resolvedImports) {
      const rev = reverseAdjacency.get(target) ?? [];
      rev.push(pf.filePath);
      reverseAdjacency.set(target, rev);
    }
  }

  const nodeIds = parsedFiles.map((f) => f.filePath);
  const cycles = findCircularDependencies(nodeIds, adjacency);
  const cycleGroups = new Map<string, number>();
  cycles.forEach((group, idx) => {
    for (const id of group) cycleGroups.set(id, idx);
  });

  const nodes: GraphNode[] = parsedFiles.map((pf) => {
    const fanOut = pf.resolvedImports.length;
    const fanIn = (reverseAdjacency.get(pf.filePath) ?? []).length;
    // Hotspot score balances centrality (fan-in/out) with file size
    const hotspotScore = Number(
      ((fanIn * 2 + fanOut) * Math.log2(Math.max(pf.loc, 2))).toFixed(2),
    );
    const dir = path.posix.dirname(pf.filePath);
    return {
      id: pf.filePath,
      directory: dir === "." ? "root" : dir,
      language: pf.language,
      loc: pf.loc,
      symbolCount: pf.symbols.length,
      fanIn,
      fanOut,
      hotspotScore,
      symbols: pf.symbols,
    };
  });

  const edges: GraphEdge[] = [];
  for (const pf of parsedFiles) {
    for (const target of pf.resolvedImports) {
      const fromCycle = cycleGroups.get(pf.filePath);
      const toCycle = cycleGroups.get(target);
      const inCycle =
        fromCycle !== undefined && toCycle !== undefined && fromCycle === toCycle;
      edges.push({
        from: pf.filePath,
        to: target,
        inCycle,
      });
    }
  }

  const languageBreakdown: Record<string, { files: number; loc: number }> = {};
  let totalLoc = 0;
  let totalSymbols = 0;

  for (const node of nodes) {
    totalLoc += node.loc;
    totalSymbols += node.symbolCount;
    const current = languageBreakdown[node.language] ?? { files: 0, loc: 0 };
    current.files += 1;
    current.loc += node.loc;
    languageBreakdown[node.language] = current;
  }

  const topHotspots = [...nodes]
    .sort((a, b) => b.hotspotScore - a.hotspotScore || a.id.localeCompare(b.id))
    .slice(0, 10)
    .map((n) => ({
      filePath: n.id,
      fanIn: n.fanIn,
      fanOut: n.fanOut,
      loc: n.loc,
      hotspotScore: n.hotspotScore,
    }));

  const metrics: GraphMetrics = {
    totalFiles: nodes.length,
    totalLoc,
    totalSymbols,
    totalEdges: edges.length,
    cycleCount: cycles.length,
    languageBreakdown,
    topHotspots,
  };

  return {
    repoRoot: path.resolve(repoRoot),
    analyzedAt: new Date().toISOString(),
    nodes,
    edges,
    cycles,
    metrics,
    mermaidDiagram: generateMermaidDiagram(nodes, edges),
  };
}

function bfsReachable(
  start: string,
  adj: Map<string, string[]>,
  maxDepth: number,
): ImpactNode[] {
  const visited = new Set<string>([start]);
  const queue: Array<{ id: string; depth: number }> = [{ id: start, depth: 0 }];
  const result: ImpactNode[] = [];

  while (queue.length > 0) {
    const current = queue.shift()!;
    if (current.depth >= maxDepth) continue;
    for (const neighbor of adj.get(current.id) ?? []) {
      if (visited.has(neighbor)) continue;
      visited.add(neighbor);
      const nextDepth = current.depth + 1;
      result.push({ filePath: neighbor, depth: nextDepth });
      queue.push({ id: neighbor, depth: nextDepth });
    }
  }

  return result.sort(
    (a, b) => a.depth - b.depth || a.filePath.localeCompare(b.filePath),
  );
}

export function computeImpact(
  analysis: AnalysisResult,
  targetFile: string,
  maxDepth = 5,
): ImpactReport {
  const forward = new Map<string, string[]>();
  const reverse = new Map<string, string[]>();

  for (const node of analysis.nodes) {
    forward.set(node.id, []);
    reverse.set(node.id, []);
  }
  for (const edge of analysis.edges) {
    forward.get(edge.from)?.push(edge.to);
    reverse.get(edge.to)?.push(edge.from);
  }

  return {
    target: targetFile,
    upstream: bfsReachable(targetFile, reverse, maxDepth),
    downstream: bfsReachable(targetFile, forward, maxDepth),
  };
}
