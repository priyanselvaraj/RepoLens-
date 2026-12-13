import fs from "node:fs";
import path from "node:path";
import type { ScannedFile, SupportedLanguage } from "../types.ts";

const DEFAULT_IGNORED_DIRS = new Set([
  ".git",
  "node_modules",
  "dist",
  "build",
  "out",
  ".next",
  ".nuxt",
  ".turbo",
  ".venv",
  "venv",
  "__pycache__",
  "coverage",
  ".pytest_cache",
  ".mypy_cache",
  "target",
]);

const MAX_FILE_SIZE_BYTES = 512 * 1024; // 512 KB guard for generated bundles

const EXTENSION_LANGUAGE_MAP: Record<string, SupportedLanguage> = {
  ".ts": "typescript",
  ".tsx": "typescript",
  ".mts": "typescript",
  ".cts": "typescript",
  ".js": "javascript",
  ".jsx": "javascript",
  ".mjs": "javascript",
  ".cjs": "javascript",
  ".py": "python",
  ".go": "go",
  ".md": "markdown",
};

export function toPosixPath(filePath: string): string {
  return filePath.split(path.sep).join("/");
}

export function detectLanguage(filePath: string): SupportedLanguage {
  const ext = path.extname(filePath).toLowerCase();
  return EXTENSION_LANGUAGE_MAP[ext] ?? "other";
}

export function countLines(content: string): number {
  if (!content) return 0;
  return content.split(/\r?\n/).length;
}

export interface ScanOptions {
  ignoreDirs?: Set<string>;
  maxFileSizeBytes?: number;
  includeMarkdown?: boolean;
}

export function scanRepository(
  rootDir: string,
  options: ScanOptions = {},
): ScannedFile[] {
  const resolvedRoot = path.resolve(rootDir);
  if (!fs.existsSync(resolvedRoot)) {
    throw new Error(`Repository path does not exist: ${resolvedRoot}`);
  }
  const stat = fs.statSync(resolvedRoot);
  if (!stat.isDirectory()) {
    throw new Error(`Repository path is not a directory: ${resolvedRoot}`);
  }

  const ignoreDirs = options.ignoreDirs ?? DEFAULT_IGNORED_DIRS;
  const maxBytes = options.maxFileSizeBytes ?? MAX_FILE_SIZE_BYTES;
  const includeMarkdown = options.includeMarkdown ?? false;

  const results: ScannedFile[] = [];

  function walk(currentDir: string): void {
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(currentDir, { withFileTypes: true });
    } catch {
      // Gracefully skip unreadable/protected directories (e.g., EPERM, EACCES)
      return;
    }
    entries.sort((a, b) => a.name.localeCompare(b.name));

    for (const entry of entries) {
      if (entry.isSymbolicLink()) continue;
      if (entry.isDirectory()) {
        if (ignoreDirs.has(entry.name)) continue;
        walk(path.join(currentDir, entry.name));
        continue;
      }
      if (!entry.isFile()) continue;

      const absPath = path.join(currentDir, entry.name);
      const language = detectLanguage(entry.name);
      if (language === "other") continue;
      if (language === "markdown" && !includeMarkdown) continue;

      let buffer: Buffer;
      try {
        const fileStat = fs.statSync(absPath);
        if (fileStat.size > maxBytes) continue;
        buffer = fs.readFileSync(absPath);
      } catch {
        continue;
      }
      // Skip binary-looking files containing null bytes
      if (buffer.includes(0)) continue;

      const content = buffer.toString("utf8");
      const relPath = toPosixPath(path.relative(resolvedRoot, absPath));
      results.push({
        path: relPath,
        absolutePath: absPath,
        language,
        loc: countLines(content),
        sizeBytes: buffer.length,
        content,
      });
    }
  }

  walk(resolvedRoot);
  return results;
}
