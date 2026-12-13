import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { analyzeRepository } from "../analyzer/index.ts";
import { computeImpact, generateMermaidDiagram } from "../analyzer/graph.ts";
import { getFallbackDashboardHtml } from "./fallback-ui.ts";
import {
  answerQuestion,
  buildChunks,
  CodeIndex,
} from "../retrieval/indexer.ts";
import type { AnalysisResult, SymbolInfo } from "../types.ts";

interface WorkspaceState {
  repoRoot: string;
  analysis: AnalysisResult;
  index: CodeIndex;
}

const MIME_TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon",
};

function sendJson(
  res: http.ServerResponse,
  status: number,
  payload: unknown,
): void {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
  });
  res.end(body);
}

async function readJsonBody(req: http.IncomingMessage): Promise<Record<string, unknown>> {
  const chunks: Buffer[] = [];
  let total = 0;
  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    total += buf.length;
    if (total > 1024 * 1024) {
      throw new Error("Request body too large");
    }
    chunks.push(buf);
  }
  const raw = Buffer.concat(chunks).toString("utf8").trim();
  if (!raw) return {};
  return JSON.parse(raw) as Record<string, unknown>;
}

function buildState(repoPath: string): WorkspaceState {
  const resolved = path.resolve(repoPath);
  const { analysis, files } = analyzeRepository(resolved);
  const symbolsByFile = new Map<string, SymbolInfo[]>();
  for (const node of analysis.nodes) {
    symbolsByFile.set(node.id, node.symbols);
  }
  const chunks = buildChunks(files, symbolsByFile);
  const index = new CodeIndex(chunks);
  return { repoRoot: resolved, analysis, index };
}

function resolveSafeFilePath(repoRoot: string, relPath: string): string | null {
  // Prevent directory traversal outside repoRoot
  const normalized = path.normalize(relPath);
  const candidate = path.resolve(repoRoot, normalized);
  const rootWithSep = repoRoot.endsWith(path.sep)
    ? repoRoot
    : repoRoot + path.sep;
  if (candidate !== repoRoot && !candidate.startsWith(rootWithSep)) {
    return null;
  }
  return candidate;
}

export interface ServerOptions {
  initialRepoPath: string;
  staticDir?: string;
}

export function createRepoLensServer(options: ServerOptions): {
  server: http.Server;
  getState: () => WorkspaceState;
} {
  let state = buildState(options.initialRepoPath);

  const server = http.createServer(async (req, res) => {
    const method = req.method ?? "GET";
    if (method === "OPTIONS") {
      res.writeHead(204, {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
        "Access-Control-Allow-Headers": "Content-Type",
      });
      res.end();
      return;
    }

    const reqUrl = new URL(req.url ?? "/", "http://localhost");
    const pathname = reqUrl.pathname;

    try {
      if (pathname === "/api/health" && method === "GET") {
        sendJson(res, 200, {
          status: "ok",
          repoRoot: state.repoRoot,
          analyzedAt: state.analysis.analyzedAt,
          totalFiles: state.analysis.metrics.totalFiles,
        });
        return;
      }

      if (pathname === "/api/analysis" && method === "GET") {
        sendJson(res, 200, state.analysis);
        return;
      }

      if (pathname === "/api/analyze" && method === "POST") {
        const body = await readJsonBody(req);
        const targetPath =
          typeof body.path === "string" && body.path.trim()
            ? body.path.trim()
            : state.repoRoot;
        state = buildState(targetPath);
        sendJson(res, 200, state.analysis);
        return;
      }

      if (pathname === "/api/impact" && method === "GET") {
        const file = reqUrl.searchParams.get("file");
        const depthParam = Number(reqUrl.searchParams.get("depth") ?? "5");
        if (!file) {
          sendJson(res, 400, { error: "Missing 'file' query parameter" });
          return;
        }
        const exists = state.analysis.nodes.some((n) => n.id === file);
        if (!exists) {
          sendJson(res, 404, { error: `File not in graph: ${file}` });
          return;
        }
        const depth = Number.isFinite(depthParam)
          ? Math.max(1, Math.min(10, depthParam))
          : 5;
        sendJson(res, 200, computeImpact(state.analysis, file, depth));
        return;
      }

      if (pathname === "/api/mermaid" && method === "GET") {
        const groupByDir = reqUrl.searchParams.get("groupByDir") !== "false";
        const maxNodesParam = Number(reqUrl.searchParams.get("maxNodes") ?? "40");
        const maxNodes = Number.isFinite(maxNodesParam)
          ? Math.max(5, Math.min(100, maxNodesParam))
          : 40;
        const diagram = generateMermaidDiagram(
          state.analysis.nodes,
          state.analysis.edges,
          { groupByDirectory: groupByDir, maxNodes },
        );
        sendJson(res, 200, { mermaid: diagram });
        return;
      }

      if (pathname === "/api/ask" && method === "POST") {
        const body = await readJsonBody(req);
        const query = typeof body.query === "string" ? body.query.trim() : "";
        if (!query) {
          sendJson(res, 400, { error: "Missing 'query' in request body" });
          return;
        }
        const topK =
          typeof body.topK === "number"
            ? Math.max(1, Math.min(15, body.topK))
            : 5;
        const result = await answerQuestion(state.analysis, state.index, query, {
          topK,
        });
        sendJson(res, 200, result);
        return;
      }

      if (pathname === "/api/file" && method === "GET") {
        const rel = reqUrl.searchParams.get("path");
        if (!rel) {
          sendJson(res, 400, { error: "Missing 'path' query parameter" });
          return;
        }
        const safePath = resolveSafeFilePath(state.repoRoot, rel);
        if (!safePath || !fs.existsSync(safePath) || !fs.statSync(safePath).isFile()) {
          sendJson(res, 404, { error: "File not found" });
          return;
        }
        const content = fs.readFileSync(safePath, "utf8");
        sendJson(res, 200, { path: rel, content });
        return;
      }

      // Serve static built frontend if configured
      if (options.staticDir && fs.existsSync(options.staticDir)) {
        const staticRoot = path.resolve(options.staticDir);
        const requested = pathname === "/" ? "/index.html" : pathname;
        const candidate = resolveSafeFilePath(
          staticRoot,
          requested.replace(/^\/+/, ""),
        );
        const fileToServe =
          candidate && fs.existsSync(candidate) && fs.statSync(candidate).isFile()
            ? candidate
            : path.join(staticRoot, "index.html");

        if (fs.existsSync(fileToServe)) {
          const ext = path.extname(fileToServe).toLowerCase();
          res.writeHead(200, {
            "Content-Type": MIME_TYPES[ext] ?? "application/octet-stream",
          });
          fs.createReadStream(fileToServe).pipe(res);
          return;
        }
      }

      // Serve built-in dashboard UI when frontend/dist is not built locally
      if (method === "GET" && (pathname === "/" || pathname === "/index.html")) {
        res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
        res.end(getFallbackDashboardHtml());
        return;
      }

      sendJson(res, 404, { error: "Not found" });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Internal error";
      sendJson(res, 500, { error: message });
    }
  });

  return { server, getState: () => state };
}
