import { useEffect, useState, type FormEvent } from "react";
import { AskPanel } from "./components/AskPanel.tsx";
import { CodeViewer } from "./components/CodeViewer.tsx";
import { DependencyGraph } from "./components/DependencyGraph.tsx";
import { MermaidPanel } from "./components/MermaidPanel.tsx";
import { MetricsBar } from "./components/MetricsBar.tsx";
import { NodeInspector } from "./components/NodeInspector.tsx";
import type { AnalysisResult, ImpactReport } from "./types.ts";

export function App() {
  const [analysis, setAnalysis] = useState<AnalysisResult | null>(null);
  const [repoInput, setRepoInput] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [impact, setImpact] = useState<ImpactReport | null>(null);
  const [viewerFile, setViewerFile] = useState<string | null>(null);
  const [viewerContent, setViewerContent] = useState<string>("");
  const [highlightRange, setHighlightRange] = useState<[number, number] | null>(
    null,
  );

  async function loadInitialAnalysis(): Promise<void> {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/analysis");
      if (!res.ok) throw new Error(`Failed to fetch analysis (${res.status})`);
      const data = (await res.json()) as AnalysisResult;
      setAnalysis(data);
      setRepoInput(data.repoRoot);
      const firstHotspot = data.metrics.topHotspots[0]?.filePath ?? data.nodes[0]?.id ?? null;
      if (firstHotspot) {
        await selectNode(firstHotspot);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load RepoLens API");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadInitialAnalysis();
  }, []);

  async function selectNode(nodeId: string): Promise<void> {
    setSelectedNodeId(nodeId);
    try {
      const res = await fetch(
        `/api/impact?file=${encodeURIComponent(nodeId)}&depth=4`,
      );
      if (res.ok) {
        setImpact((await res.json()) as ImpactReport);
      }
    } catch {
      setImpact(null);
    }
  }

  async function openFile(
    filePath: string,
    range?: [number, number],
  ): Promise<void> {
    setSelectedNodeId(filePath);
    setHighlightRange(range ?? null);
    try {
      const res = await fetch(`/api/file?path=${encodeURIComponent(filePath)}`);
      if (!res.ok) return;
      const data = (await res.json()) as { path: string; content: string };
      setViewerFile(data.path);
      setViewerContent(data.content);
    } catch {
      // Ignore transient fetch errors
    }
  }

  async function handleAnalyzeSubmit(e: FormEvent): Promise<void> {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ path: repoInput.trim() }),
      });
      const payload = (await res.json()) as AnalysisResult & { error?: string };
      if (!res.ok) throw new Error(payload.error ?? `Analyze failed (${res.status})`);
      setAnalysis(payload);
      setViewerFile(null);
      setViewerContent("");
      setHighlightRange(null);
      const first = payload.metrics.topHotspots[0]?.filePath ?? payload.nodes[0]?.id ?? null;
      if (first) await selectNode(first);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Analysis failed");
    } finally {
      setLoading(false);
    }
  }

  const selectedNode =
    analysis?.nodes.find((n) => n.id === selectedNodeId) ?? null;

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand">
          <span className="brand-dot" />
          <div>
            <h1>RepoLens</h1>
            <p className="muted small">
              Codebase Onboarding & Architecture Explorer
            </p>
          </div>
        </div>

        <form className="scan-form" onSubmit={handleAnalyzeSubmit}>
          <input
            type="text"
            value={repoInput}
            onChange={(e) => setRepoInput(e.target.value)}
            placeholder="Path to local repository..."
            aria-label="Repository path"
          />
          <button type="submit" className="btn-primary" disabled={loading}>
            {loading ? "Scanning..." : "Analyze Repo"}
          </button>
        </form>
      </header>

      {error && <div className="banner-error">{error}</div>}

      {analysis && (
        <main className="main-content">
          <MetricsBar metrics={analysis.metrics} />

          <div className="grid-two">
            <DependencyGraph
              nodes={analysis.nodes}
              edges={analysis.edges}
              selectedNodeId={selectedNodeId}
              onSelectNode={(id) => void selectNode(id)}
            />
            <NodeInspector
              node={selectedNode}
              impact={impact}
              onSelectFile={(fp, range) => void openFile(fp, range)}
            />
          </div>

          <div className="grid-two">
            <AskPanel
              onOpenCitation={(fp, range) => void openFile(fp, range)}
            />
            <CodeViewer
              filePath={viewerFile}
              content={viewerContent}
              highlightRange={highlightRange}
            />
          </div>

          <MermaidPanel diagram={analysis.mermaidDiagram} />
        </main>
      )}
    </div>
  );
}
