import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { analyzeRepository } from "../src/analyzer/index.ts";
import { computeImpact } from "../src/analyzer/graph.ts";

function createTempRepo(files: Record<string, string>): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "repolens-test-"));
  for (const [rel, content] of Object.entries(files)) {
    const abs = path.join(dir, rel);
    fs.mkdirSync(path.dirname(abs), { recursive: true });
    fs.writeFileSync(abs, content, "utf8");
  }
  return dir;
}

test("analyzeRepository builds dependency graph, symbols, and detects cycles", () => {
  const repoDir = createTempRepo({
    "src/index.ts": [
      'import { authHandler } from "./auth/service.js";',
      'import { formatUser } from "./utils.js";',
      "export function bootstrap() {",
      "  return authHandler(formatUser('alice'));",
      "}",
    ].join("\n"),
    "src/auth/service.ts": [
      'import { verifyToken } from "./token.js";',
      "export function authHandler(name: string) {",
      "  return verifyToken(name);",
      "}",
    ].join("\n"),
    "src/auth/token.ts": [
      'import { authHandler } from "./service.js";',
      "export function verifyToken(input: string) {",
      "  return Boolean(input && authHandler);",
      "}",
    ].join("\n"),
    "src/utils.ts": [
      "export const formatUser = (name: string) => name.trim().toLowerCase();",
    ].join("\n"),
    "node_modules/ignored/index.ts": "export const ignored = 1;",
  });

  try {
    const { analysis } = analyzeRepository(repoDir);

    assert.equal(analysis.metrics.totalFiles, 4);
    assert.equal(analysis.metrics.totalEdges, 4);
    assert.equal(analysis.metrics.cycleCount, 1);
    assert.deepEqual(analysis.cycles[0], [
      "src/auth/service.ts",
      "src/auth/token.ts",
    ]);

    const utilsNode = analysis.nodes.find((n) => n.id === "src/utils.ts");
    assert.ok(utilsNode);
    assert.equal(utilsNode.fanIn, 1);
    assert.equal(utilsNode.fanOut, 0);
    assert.equal(utilsNode.symbols[0]?.name, "formatUser");

    const impact = computeImpact(analysis, "src/utils.ts");
    assert.deepEqual(impact.upstream, [{ filePath: "src/index.ts", depth: 1 }]);
    assert.deepEqual(impact.downstream, []);

    assert.match(analysis.mermaidDiagram, /flowchart LR/);
    assert.match(analysis.mermaidDiagram, /-\. cycle \.->/);
  } finally {
    fs.rmSync(repoDir, { recursive: true, force: true });
  }
});

test("analyzeRepository parses Python relative and package imports", () => {
  const repoDir = createTempRepo({
    "app/__init__.py": "",
    "app/main.py": [
      "from .db import get_connection",
      "def run_app():",
      "    return get_connection()",
    ].join("\n"),
    "app/db.py": [
      "class ConnectionPool:",
      "    pass",
      "def get_connection():",
      "    return ConnectionPool()",
    ].join("\n"),
  });

  try {
    const { analysis } = analyzeRepository(repoDir);
    assert.equal(analysis.metrics.totalFiles, 3);
    const edge = analysis.edges.find((e) => e.from === "app/main.py");
    assert.equal(edge?.to, "app/db.py");
    const dbNode = analysis.nodes.find((n) => n.id === "app/db.py");
    assert.deepEqual(
      dbNode?.symbols.map((s) => s.name),
      ["ConnectionPool", "get_connection"],
    );
  } finally {
    fs.rmSync(repoDir, { recursive: true, force: true });
  }
});
