import path from "node:path";
import type {
  ParsedFile,
  ScannedFile,
  SupportedLanguage,
  SymbolInfo,
  SymbolKind,
} from "../types.ts";

const JS_TS_EXTENSIONS = [
  "",
  ".ts",
  ".tsx",
  ".mts",
  ".js",
  ".jsx",
  ".mjs",
  ".cjs",
  "/index.ts",
  "/index.tsx",
  "/index.js",
  "/index.jsx",
];

function normalizePosix(p: string): string {
  return path.posix.normalize(p).replace(/^\/+/, "");
}

function resolveJsTsImport(
  fromFile: string,
  specifier: string,
  knownFiles: Set<string>,
): string | null {
  if (!specifier.startsWith(".")) return null;
  const fromDir = path.posix.dirname(fromFile);
  const rawTarget = normalizePosix(path.posix.join(fromDir, specifier));

  // Support ESM TypeScript imports written with `.js` / `.jsx` / `.mjs` extensions
  const stripped = rawTarget.replace(/\.(jsx?|mjs|cjs)$/, "");
  const candidates = new Set<string>();

  for (const ext of JS_TS_EXTENSIONS) {
    candidates.add(`${rawTarget}${ext}`);
    if (stripped !== rawTarget) {
      candidates.add(`${stripped}${ext}`);
    }
  }

  for (const candidate of candidates) {
    if (knownFiles.has(candidate)) {
      return candidate;
    }
  }
  return null;
}

function resolvePythonImport(
  fromFile: string,
  specifier: string,
  knownFiles: Set<string>,
): string | null {
  // Handle relative imports like `.utils` or `..core.graph`
  if (specifier.startsWith(".")) {
    const match = specifier.match(/^(\.+)(.*)$/);
    if (!match) return null;
    const dots = match[1].length;
    const rest = match[2].replace(/\./g, "/");
    let baseDir = path.posix.dirname(fromFile);
    for (let i = 1; i < dots; i++) {
      baseDir = path.posix.dirname(baseDir);
    }
    const targetBase = rest
      ? normalizePosix(path.posix.join(baseDir, rest))
      : normalizePosix(baseDir);
    for (const candidate of [
      `${targetBase}.py`,
      `${targetBase}/__init__.py`,
    ]) {
      if (knownFiles.has(candidate)) return candidate;
    }
    return null;
  }

  const modPath = specifier.replace(/\./g, "/");
  for (const candidate of [`${modPath}.py`, `${modPath}/__init__.py`]) {
    if (knownFiles.has(candidate)) return candidate;
  }
  return null;
}

function extractImports(
  content: string,
  language: SupportedLanguage,
): string[] {
  const imports = new Set<string>();

  if (language === "typescript" || language === "javascript") {
    const patterns = [
      /(?:import|export)\s+(?:type\s+)?(?:[\s\S]*?\s+from\s+)?["']([^"']+)["']/g,
      /require\(\s*["']([^"']+)["']\s*\)/g,
      /import\(\s*["']([^"']+)["']\s*\)/g,
    ];
    for (const regex of patterns) {
      for (const match of content.matchAll(regex)) {
        if (match[1]) imports.add(match[1]);
      }
    }
  } else if (language === "python") {
    const fromRegex = /^\s*from\s+([.\w]+)\s+import\s+/gm;
    const importRegex = /^\s*import\s+([\w.,\s]+)/gm;
    for (const match of content.matchAll(fromRegex)) {
      if (match[1]) imports.add(match[1]);
    }
    for (const match of content.matchAll(importRegex)) {
      if (match[1]) {
        for (const part of match[1].split(",")) {
          const name = part.trim().split(/\s+as\s+/)[0]?.trim();
          if (name) imports.add(name);
        }
      }
    }
  } else if (language === "go") {
    const singleImport = /^\s*import\s+"([^"]+)"/gm;
    for (const match of content.matchAll(singleImport)) {
      if (match[1]) imports.add(match[1]);
    }
  }

  return [...imports];
}

function findBlockEndLine(lines: string[], startIndex: number): number {
  let braceBalance = 0;
  let sawOpenBrace = false;

  for (let i = startIndex; i < lines.length; i++) {
    const line = lines[i];
    for (const ch of line) {
      if (ch === "{") {
        braceBalance++;
        sawOpenBrace = true;
      } else if (ch === "}") {
        braceBalance--;
      }
    }
    if (sawOpenBrace && braceBalance <= 0) {
      return i + 1;
    }
    // Single-line type alias or declaration without braces
    if (!sawOpenBrace && i > startIndex && /;\s*$/.test(lines[i - 1])) {
      return i;
    }
  }
  return Math.min(lines.length, startIndex + 1);
}

function findPythonBlockEndLine(lines: string[], startIndex: number): number {
  const headerLine = lines[startIndex] ?? "";
  const baseIndent = headerLine.match(/^(\s*)/)?.[1].length ?? 0;

  let lastContentLine = startIndex + 1;
  for (let i = startIndex + 1; i < lines.length; i++) {
    const line = lines[i];
    if (/^\s*(#.*)?$/.test(line)) continue;
    const indent = line.match(/^(\s*)/)?.[1].length ?? 0;
    if (indent <= baseIndent) {
      return lastContentLine;
    }
    lastContentLine = i + 1;
  }
  return lastContentLine;
}

function extractSymbols(
  filePath: string,
  content: string,
  language: SupportedLanguage,
): SymbolInfo[] {
  const lines = content.split(/\r?\n/);
  const symbols: SymbolInfo[] = [];

  if (language === "typescript" || language === "javascript") {
    const matchers: Array<{ regex: RegExp; kind: SymbolKind }> = [
      {
        regex:
          /^\s*(export\s+(?:default\s+)?)?(?:async\s+)?function\s+([A-Za-z_$][\w$]*)/,
        kind: "function",
      },
      {
        regex:
          /^\s*(export\s+(?:default\s+)?)?(?:abstract\s+)?class\s+([A-Za-z_$][\w$]*)/,
        kind: "class",
      },
      {
        regex: /^\s*(export\s+)?interface\s+([A-Za-z_$][\w$]*)/,
        kind: "interface",
      },
      {
        regex: /^\s*(export\s+)?type\s+([A-Za-z_$][\w$]*)\s*=/,
        kind: "type",
      },
      {
        regex:
          /^\s*(export\s+)?const\s+([A-Za-z_$][\w$]*)\s*=\s*(?:async\s+)?(?:\([^)]*\)|[A-Za-z_$][\w$]*)\s*=>/,
        kind: "function",
      },
    ];

    for (let idx = 0; idx < lines.length; idx++) {
      const line = lines[idx];
      for (const { regex, kind } of matchers) {
        const m = line.match(regex);
        if (m) {
          const exported = Boolean(m[1]);
          const name = m[2];
          symbols.push({
            name,
            kind,
            filePath,
            startLine: idx + 1,
            endLine: findBlockEndLine(lines, idx),
            exported,
          });
          break;
        }
      }
    }
  } else if (language === "python") {
    for (let idx = 0; idx < lines.length; idx++) {
      const line = lines[idx];
      const defMatch = line.match(/^\s*(?:async\s+)?def\s+([A-Za-z_]\w*)\s*\(/);
      if (defMatch) {
        symbols.push({
          name: defMatch[1],
          kind: /^\s+/.test(line) ? "method" : "function",
          filePath,
          startLine: idx + 1,
          endLine: findPythonBlockEndLine(lines, idx),
          exported: !defMatch[1].startsWith("_"),
        });
        continue;
      }
      const classMatch = line.match(/^\s*class\s+([A-Za-z_]\w*)/);
      if (classMatch) {
        symbols.push({
          name: classMatch[1],
          kind: "class",
          filePath,
          startLine: idx + 1,
          endLine: findPythonBlockEndLine(lines, idx),
          exported: !classMatch[1].startsWith("_"),
        });
      }
    }
  } else if (language === "go") {
    for (let idx = 0; idx < lines.length; idx++) {
      const line = lines[idx];
      const fnMatch = line.match(
        /^\s*func\s+(?:\([^)]+\)\s*)?([A-Za-z_]\w*)\s*\(/,
      );
      if (fnMatch) {
        symbols.push({
          name: fnMatch[1],
          kind: "function",
          filePath,
          startLine: idx + 1,
          endLine: findBlockEndLine(lines, idx),
          exported: /^[A-Z]/.test(fnMatch[1]),
        });
        continue;
      }
      const typeMatch = line.match(
        /^\s*type\s+([A-Za-z_]\w*)\s+(struct|interface)\b/,
      );
      if (typeMatch) {
        symbols.push({
          name: typeMatch[1],
          kind: typeMatch[2] === "interface" ? "interface" : "type",
          filePath,
          startLine: idx + 1,
          endLine: findBlockEndLine(lines, idx),
          exported: /^[A-Z]/.test(typeMatch[1]),
        });
      }
    }
  }

  return symbols;
}

export function parseFiles(files: ScannedFile[]): ParsedFile[] {
  const knownFiles = new Set(files.map((f) => f.path));

  return files.map((file) => {
    const rawImports = extractImports(file.content, file.language);
    const resolvedSet = new Set<string>();
    const externalSet = new Set<string>();

    for (const spec of rawImports) {
      let resolved: string | null = null;
      if (file.language === "typescript" || file.language === "javascript") {
        resolved = resolveJsTsImport(file.path, spec, knownFiles);
      } else if (file.language === "python") {
        resolved = resolvePythonImport(file.path, spec, knownFiles);
      }

      if (resolved && resolved !== file.path) {
        resolvedSet.add(resolved);
      } else if (!spec.startsWith(".")) {
        externalSet.add(spec);
      }
    }

    return {
      filePath: file.path,
      language: file.language,
      loc: file.loc,
      rawImports,
      resolvedImports: [...resolvedSet].sort(),
      externalImports: [...externalSet].sort(),
      symbols: extractSymbols(file.path, file.content, file.language),
    };
  });
}
