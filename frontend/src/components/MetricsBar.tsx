import type { GraphMetrics } from "../types.ts";

interface MetricsBarProps {
  metrics: GraphMetrics;
}

export function MetricsBar({ metrics }: MetricsBarProps) {
  const topHotspot = metrics.topHotspots[0];
  const languages = Object.entries(metrics.languageBreakdown)
    .sort((a, b) => b[1].loc - a[1].loc)
    .map(([lang, info]) => `${lang} (${info.files})`)
    .join(" · ");

  return (
    <section className="metrics-grid" aria-label="Repository metrics">
      <div className="metric-card">
        <span className="metric-label">Files Scanned</span>
        <strong className="metric-value">{metrics.totalFiles}</strong>
        <span className="metric-sub">{languages || "No source files"}</span>
      </div>
      <div className="metric-card">
        <span className="metric-label">Lines of Code</span>
        <strong className="metric-value">{metrics.totalLoc.toLocaleString()}</strong>
        <span className="metric-sub">{metrics.totalSymbols} symbols indexed</span>
      </div>
      <div className="metric-card">
        <span className="metric-label">Dependency Edges</span>
        <strong className="metric-value">{metrics.totalEdges}</strong>
        <span className="metric-sub">
          {metrics.cycleCount === 0
            ? "0 circular dependency groups"
            : `${metrics.cycleCount} circular group(s)`}
        </span>
      </div>
      <div className="metric-card">
        <span className="metric-label">Top Coupling Hotspot</span>
        <strong className="metric-value metric-file" title={topHotspot?.filePath}>
          {topHotspot ? topHotspot.filePath.split("/").pop() : "—"}
        </strong>
        <span className="metric-sub">
          {topHotspot
            ? `in ${topHotspot.fanIn} · out ${topHotspot.fanOut} · score ${topHotspot.hotspotScore}`
            : "No edges"}
        </span>
      </div>
    </section>
  );
}
