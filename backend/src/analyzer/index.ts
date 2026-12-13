import type { AnalysisResult, ParsedFile, ScannedFile } from "../types.ts";
import { buildDependencyGraph } from "./graph.ts";
import { parseFiles } from "./parser.ts";
import { scanRepository, type ScanOptions } from "./scanner.ts";

export interface AnalyzeRepoOutput {
  analysis: AnalysisResult;
  files: ScannedFile[];
  parsed: ParsedFile[];
}

export function analyzeRepository(
  rootDir: string,
  options: ScanOptions = {},
): AnalyzeRepoOutput {
  const files = scanRepository(rootDir, options);
  const parsed = parseFiles(files);
  const analysis = buildDependencyGraph(rootDir, parsed);
  return { analysis, files, parsed };
}
