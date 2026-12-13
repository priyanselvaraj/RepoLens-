export type SupportedLanguage =
  | "typescript"
  | "javascript"
  | "python"
  | "go"
  | "markdown"
  | "other";

export type SymbolKind =
  | "function"
  | "class"
  | "interface"
  | "type"
  | "const"
  | "method";

export interface SymbolInfo {
  name: string;
  kind: SymbolKind;
  filePath: string;
  startLine: number;
  endLine: number;
  exported: boolean;
}

export interface ScannedFile {
  path: string; // POSIX relative path from repo root
  absolutePath: string;
  language: SupportedLanguage;
  loc: number;
  sizeBytes: number;
  content: string;
}

export interface ParsedFile {
  filePath: string;
  language: SupportedLanguage;
  loc: number;
  rawImports: string[];
  resolvedImports: string[];
  externalImports: string[];
  symbols: SymbolInfo[];
}

export interface GraphEdge {
  from: string;
  to: string;
  inCycle: boolean;
}

export interface GraphNode {
  id: string; // filePath
  directory: string;
  language: SupportedLanguage;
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

export interface ImpactNode {
  filePath: string;
  depth: number;
}

export interface ImpactReport {
  target: string;
  upstream: ImpactNode[]; // files that depend on target (reverse deps)
  downstream: ImpactNode[]; // files that target depends on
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

export interface CodeChunk {
  id: string;
  filePath: string;
  startLine: number;
  endLine: number;
  content: string;
  symbols: string[];
}

export interface SearchHit {
  chunk: CodeChunk;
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
