import type {
  AnalysisResult,
  AskResponse,
  CodeChunk,
  ScannedFile,
  SearchHit,
  SymbolInfo,
} from "../types.ts";

const STOP_WORDS = new Set([
  "a",
  "an",
  "the",
  "is",
  "are",
  "was",
  "were",
  "in",
  "on",
  "at",
  "to",
  "for",
  "of",
  "and",
  "or",
  "how",
  "what",
  "where",
  "when",
  "which",
  "who",
  "why",
  "does",
  "do",
  "did",
  "this",
  "that",
  "with",
  "from",
  "by",
  "it",
  "be",
  "as",
  "into",
  "handled",
  "defined",
]);

export function tokenizeCodeText(text: string): string[] {
  // Split CamelCase / PascalCase and snake_case / kebab-case before lowercasing
  const expanded = text
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/[_\-./\\:(){}[\]<>,;"'`=+*?!@#%^&|~]+/g, " ");

  const tokens = expanded
    .toLowerCase()
    .split(/\s+/)
    .filter((tok) => tok.length >= 2 && !STOP_WORDS.has(tok));

  return tokens;
}

export function buildChunks(
  files: ScannedFile[],
  symbolsByFile: Map<string, SymbolInfo[]>,
  options: { chunkSize?: number; overlap?: number } = {},
): CodeChunk[] {
  const chunkSize = options.chunkSize ?? 45;
  const overlap = options.overlap ?? 10;
  const step = Math.max(1, chunkSize - overlap);
  const chunks: CodeChunk[] = [];

  for (const file of files) {
    const lines = file.content.split(/\r?\n/);
    const fileSymbols = symbolsByFile.get(file.path) ?? [];

    for (let startIdx = 0; startIdx < lines.length; startIdx += step) {
      const endIdx = Math.min(lines.length, startIdx + chunkSize);
      const startLine = startIdx + 1;
      const endLine = endIdx;
      const chunkContent = lines.slice(startIdx, endIdx).join("\n");

      const overlappingSymbols = fileSymbols
        .filter((s) => s.startLine <= endLine && s.endLine >= startLine)
        .map((s) => s.name);

      chunks.push({
        id: `${file.path}#L${startLine}-L${endLine}`,
        filePath: file.path,
        startLine,
        endLine,
        content: chunkContent,
        symbols: [...new Set(overlappingSymbols)],
      });

      if (endIdx >= lines.length) break;
    }
  }

  return chunks;
}

interface IndexedChunk {
  chunk: CodeChunk;
  tf: Map<string, number>;
  length: number;
  pathTokens: Set<string>;
  symbolTokens: Set<string>;
}

export class CodeIndex {
  private docs: IndexedChunk[] = [];
  private df = new Map<string, number>();
  private avgDocLength = 1;

  constructor(chunks: CodeChunk[]) {
    let totalLen = 0;
    for (const chunk of chunks) {
      const tokens = tokenizeCodeText(chunk.content);
      const tf = new Map<string, number>();
      for (const t of tokens) {
        tf.set(t, (tf.get(t) ?? 0) + 1);
      }
      for (const uniqueTerm of tf.keys()) {
        this.df.set(uniqueTerm, (this.df.get(uniqueTerm) ?? 0) + 1);
      }
      totalLen += tokens.length;

      this.docs.push({
        chunk,
        tf,
        length: tokens.length,
        pathTokens: new Set(tokenizeCodeText(chunk.filePath)),
        symbolTokens: new Set(chunk.symbols.flatMap(tokenizeCodeText)),
      });
    }
    this.avgDocLength =
      this.docs.length > 0 ? Math.max(1, totalLen / this.docs.length) : 1;
  }

  search(query: string, topK = 5): SearchHit[] {
    const queryTerms = [...new Set(tokenizeCodeText(query))];
    if (queryTerms.length === 0 || this.docs.length === 0) return [];

    const k1 = 1.5;
    const b = 0.75;
    const N = this.docs.length;
    const scored: SearchHit[] = [];

    for (const doc of this.docs) {
      let score = 0;
      const matchedTerms: string[] = [];

      for (const term of queryTerms) {
        const tf = doc.tf.get(term) ?? 0;
        if (tf > 0) {
          matchedTerms.push(term);
          const df = this.df.get(term) ?? 0;
          const idf = Math.log(1 + (N - df + 0.5) / (df + 0.5));
          const denom =
            tf + k1 * (1 - b + b * (doc.length / this.avgDocLength));
          score += idf * ((tf * (k1 + 1)) / denom);
        }

        // Boost exact matches in symbol names or file paths
        if (doc.symbolTokens.has(term)) {
          score += 2.2;
          if (!matchedTerms.includes(term)) matchedTerms.push(term);
        }
        if (doc.pathTokens.has(term)) {
          score += 1.4;
          if (!matchedTerms.includes(term)) matchedTerms.push(term);
        }
      }

      if (score > 0) {
        scored.push({
          chunk: doc.chunk,
          score: Number(score.toFixed(3)),
          matchedTerms,
          citation: `${doc.chunk.filePath}#L${doc.chunk.startLine}-L${doc.chunk.endLine}`,
        });
      }
    }

    scored.sort(
      (a, b) =>
        b.score - a.score || a.citation.localeCompare(b.citation),
    );
    return scored.slice(0, topK);
  }
}

async function tryGeminiSynthesis(
  query: string,
  hits: SearchHit[],
  apiKey: string,
): Promise<string | null> {
  const context = hits
    .map(
      (h, idx) =>
        `[${idx + 1}] ${h.citation} (symbols: ${h.chunk.symbols.join(", ") || "none"})\n${h.chunk.content}`,
    )
    .join("\n\n");

  const prompt = [
    "You are RepoLens, a precise codebase architecture assistant.",
    "Answer the user's question using ONLY the provided code snippets.",
    "Always cite exact locations using [file#Lstart-Lend] format.",
    "",
    `Question: ${query}`,
    "",
    "Snippets:",
    context,
  ].join("\n");

  const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`;
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: { temperature: 0.2, maxOutputTokens: 512 },
    }),
  });
  if (!res.ok) return null;
  const data = (await res.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  };
  return data.candidates?.[0]?.content?.parts?.[0]?.text?.trim() ?? null;
}

function buildDeterministicAnswer(
  analysis: AnalysisResult,
  query: string,
  hits: SearchHit[],
): string {
  if (hits.length === 0) {
    return `No direct symbol or code matches were found for "${query}" across ${analysis.metrics.totalFiles} files.`;
  }

  const lines = [
    `Found ${hits.length} relevant code section(s) for "${query}":`,
    "",
  ];

  for (const hit of hits) {
    const symbolLabel =
      hit.chunk.symbols.length > 0
        ? ` — symbols: ${hit.chunk.symbols.slice(0, 4).join(", ")}`
        : "";
    const previewLine =
      hit.chunk.content
        .split(/\r?\n/)
        .map((l) => l.trim())
        .find((l) => l.length > 0 && !l.startsWith("//") && !l.startsWith("#")) ??
      "";
    lines.push(
      `- [${hit.citation}] (score ${hit.score})${symbolLabel}${previewLine ? `\n  \`${previewLine.slice(0, 110)}\`` : ""}`,
    );
  }

  return lines.join("\n");
}

export async function answerQuestion(
  analysis: AnalysisResult,
  index: CodeIndex,
  query: string,
  options: { topK?: number; geminiApiKey?: string } = {},
): Promise<AskResponse> {
  const hits = index.search(query, options.topK ?? 5);
  const apiKey = options.geminiApiKey ?? process.env.GEMINI_API_KEY;

  if (apiKey && hits.length > 0) {
    try {
      const llmText = await tryGeminiSynthesis(query, hits, apiKey);
      if (llmText) {
        return {
          query,
          mode: "gemini",
          answer: llmText,
          hits,
        };
      }
    } catch {
      // Fall back cleanly to deterministic cited output if network/API is unavailable
    }
  }

  return {
    query,
    mode: "deterministic",
    answer: buildDeterministicAnswer(analysis, query, hits),
    hits,
  };
}
