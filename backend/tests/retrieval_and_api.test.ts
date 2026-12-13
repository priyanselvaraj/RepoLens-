import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { analyzeRepository } from "../src/analyzer/index.ts";
import { createRepoLensServer } from "../src/api/server.ts";
import {
  answerQuestion,
  buildChunks,
  CodeIndex,
} from "../src/retrieval/indexer.ts";
import type { SymbolInfo } from "../src/types.ts";

function createSampleRepo(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "repolens-api-test-"));
  const files: Record<string, string> = {
    "src/billing/invoice.ts": [
      "export interface InvoiceItem {",
      "  sku: string;",
      "  amountCents: number;",
      "}",
      "export function calculateInvoiceTotal(items: InvoiceItem[]): number {",
      "  return items.reduce((sum, item) => sum + item.amountCents, 0);",
      "}",
    ].join("\n"),
    "src/auth/jwt.ts": [
      "export function verifyJwtSignature(token: string, secret: string): boolean {",
      "  return token.length > 0 && secret.length > 0;",
      "}",
    ].join("\n"),
  };

  for (const [rel, content] of Object.entries(files)) {
    const abs = path.join(dir, rel);
    fs.mkdirSync(path.dirname(abs), { recursive: true });
    fs.writeFileSync(abs, content, "utf8");
  }
  return dir;
}

test("CodeIndex and answerQuestion return accurate file#line citations", async () => {
  const repoDir = createSampleRepo();
  try {
    const { analysis, files } = analyzeRepository(repoDir);
    const symbolsByFile = new Map<string, SymbolInfo[]>();
    for (const node of analysis.nodes) {
      symbolsByFile.set(node.id, node.symbols);
    }
    const index = new CodeIndex(buildChunks(files, symbolsByFile));
    const response = await answerQuestion(
      analysis,
      index,
      "Where is calculateInvoiceTotal implemented?",
      { geminiApiKey: "" },
    );

    assert.equal(response.mode, "deterministic");
    assert.ok(response.hits.length >= 1);
    assert.equal(response.hits[0].chunk.filePath, "src/billing/invoice.ts");
    assert.match(response.answer, /src\/billing\/invoice\.ts#L1-L7/);
  } finally {
    fs.rmSync(repoDir, { recursive: true, force: true });
  }
});

test("HTTP server exposes analysis, impact, ask, and blocks path traversal", async () => {
  const repoDir = createSampleRepo();
  const { server } = createRepoLensServer({ initialRepoPath: repoDir });

  await new Promise<void>((resolve) => {
    server.listen(0, "127.0.0.1", () => resolve());
  });

  try {
    const addr = server.address();
    assert.ok(addr && typeof addr === "object");
    const baseUrl = `http://127.0.0.1:${addr.port}`;

    const healthRes = await fetch(`${baseUrl}/api/health`);
    assert.equal(healthRes.status, 200);
    const health = (await healthRes.json()) as { totalFiles: number };
    assert.equal(health.totalFiles, 2);

    const rootRes = await fetch(`${baseUrl}/`);
    assert.equal(rootRes.status, 200);
    assert.match(rootRes.headers.get("content-type") ?? "", /text\/html/);
    const html = await rootRes.text();
    assert.match(html, /RepoLens/);

    const askRes = await fetch(`${baseUrl}/api/ask`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ query: "JWT signature verification" }),
    });
    assert.equal(askRes.status, 200);
    const askJson = (await askRes.json()) as {
      hits: Array<{ citation: string }>;
    };
    assert.match(askJson.hits[0].citation, /^src\/auth\/jwt\.ts#L/);

    const traversalRes = await fetch(`${baseUrl}/api/file?path=../../etc/passwd`);
    assert.equal(traversalRes.status, 404);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    fs.rmSync(repoDir, { recursive: true, force: true });
  }
});
