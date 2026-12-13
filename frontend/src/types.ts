export interface SymbolInfo {
  name: string;
  kind: "function" | "class" | "interface" | "type" | "const" | "method";
  filePath: string;
  startLine: number;
  endLine: number;
  exported: boolean;
}

export interface GraphEdge {
  from: string;
  to: string;
  inCycle: boolean;
}

export interface GraphNode {
  id: string;
  directory: string;
  language: string;
  loc: number;
  symbolCount: number;
  fanIn: number;
  fanOut: number;
  hotspotScore: number;
  symbols: SymbolInfo[];
}

export interface GraphMetrics {
  totalFiles: number;
  totalLoc: number;
  totalSymbols: number;
  totalEdges: number;
  cycleCount: number;
  languageBreakdown: Record<string, { files: number; loc: number }>;
  topHotspots: Array<{
    filePath: string;
    fanIn: number;
    fanOut: number;
    loc: number;
    hotspotScore: number;
  }>;
}

export interface AnalysisResult {
  repoRoot: string;
  analyzedAt: string;
  nodes: GraphNode[];
  edges: GraphEdge[];
  cycles: string[][];
  metrics: GraphMetrics;
  mermaidDiagram: string;
}

export interface ImpactReport {
  target: string;
  upstream: Array<{ filePath: string; depth: number }>;
  downstream: Array<{ filePath: string; depth: number }>;
}

export interface SearchHit {
  chunk: {
    id: string;
    filePath: string;
    startLine: number;
    endLine: number;
    content: string;
    symbols: string[];
  };
  score: number;
  matchedTerms: string[];
  citation: string;
}

export interface AskResponse {
  query: string;
  mode: "deterministic" | "gemini" | "openai";
  answer: string;
  hits: SearchHit[];
}
