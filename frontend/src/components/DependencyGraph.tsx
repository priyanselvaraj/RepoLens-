import { useMemo, useState } from "react";
import type { GraphEdge, GraphNode } from "../types.ts";

interface DependencyGraphProps {
  nodes: GraphNode[];
  edges: GraphEdge[];
  selectedNodeId: string | null;
  onSelectNode: (nodeId: string) => void;
}

interface PositionedNode {
  node: GraphNode;
  x: number;
  y: number;
  radius: number;
}

const SVG_WIDTH = 860;
const SVG_HEIGHT = 480;

export function DependencyGraph({
  nodes,
  edges,
  selectedNodeId,
  onSelectNode,
}: DependencyGraphProps) {
  const [directoryFilter, setDirectoryFilter] = useState<string>("all");
  const [zoom, setZoom] = useState<number>(1);

  const directories = useMemo(() => {
    const dirs = Array.from(new Set(nodes.map((n) => n.directory))).sort();
    return ["all", ...dirs];
  }, [nodes]);

  const filteredNodes = useMemo(() => {
    const base =
      directoryFilter === "all"
        ? nodes
        : nodes.filter((n) => n.directory === directoryFilter);
    return [...base]
      .sort((a, b) => b.hotspotScore - a.hotspotScore || a.id.localeCompare(b.id))
      .slice(0, 45);
  }, [nodes, directoryFilter]);

  const positioned = useMemo(() => {
    const count = filteredNodes.length;
    if (count === 0) return new Map<string, PositionedNode>();

    // Group by directory columns and spread cleanly so edges stay readable
    const dirGroups = new Map<string, GraphNode[]>();
    for (const n of filteredNodes) {
      const list = dirGroups.get(n.directory) ?? [];
      list.push(n);
      dirGroups.set(n.directory, list);
    }

    const dirs = Array.from(dirGroups.keys()).sort();
    const map = new Map<string, PositionedNode>();
    const padX = 95;
    const padY = 60;
    const usableW = SVG_WIDTH - padX * 2;
    const usableH = SVG_HEIGHT - padY * 2;

    dirs.forEach((dir, colIdx) => {
      const colNodes = dirGroups.get(dir) ?? [];
      const x =
        dirs.length === 1
          ? SVG_WIDTH / 2
          : padX + (colIdx / (dirs.length - 1)) * usableW;

      colNodes.forEach((node, rowIdx) => {
        const y =
          colNodes.length === 1
            ? SVG_HEIGHT / 2
            : padY + (rowIdx / (colNodes.length - 1)) * usableH;
        const radius = Math.min(22, Math.max(8, 8 + Math.sqrt(node.hotspotScore)));
        map.set(node.id, { node, x, y, radius });
      });
    });

    return map;
  }, [filteredNodes]);

  const visibleEdges = useMemo(() => {
    return edges.filter(
      (e) => positioned.has(e.from) && positioned.has(e.to),
    );
  }, [edges, positioned]);

  return (
    <div className="panel graph-panel">
      <div className="panel-header">
        <div>
          <h2>Dependency Graph</h2>
          <p className="muted">
            Click any module node to inspect symbols, blast radius, and source.
          </p>
        </div>
        <div className="graph-controls">
          <select
            aria-label="Filter by directory"
            value={directoryFilter}
            onChange={(e) => setDirectoryFilter(e.target.value)}
          >
            {directories.map((dir) => (
              <option key={dir} value={dir}>
                {dir === "all" ? "All directories" : dir}
              </option>
            ))}
          </select>
          <button
            type="button"
            className="btn-secondary"
            onClick={() => setZoom((z) => Math.max(0.7, Number((z - 0.15).toFixed(2))))}
          >
            -
          </button>
          <span className="zoom-label">{Math.round(zoom * 100)}%</span>
          <button
            type="button"
            className="btn-secondary"
            onClick={() => setZoom((z) => Math.min(1.6, Number((z + 0.15).toFixed(2))))}
          >
            +
          </button>
        </div>
      </div>

      <div className="graph-canvas-wrap">
        <svg
          viewBox={`0 0 ${SVG_WIDTH} ${SVG_HEIGHT}`}
          className="graph-svg"
          role="img"
          aria-label="Module dependency graph"
        >
          <defs>
            <marker
              id="arrow"
              viewBox="0 0 10 10"
              refX="8"
              refY="5"
              markerWidth="6"
              markerHeight="6"
              orient="auto-start-reverse"
            >
              <path d="M 0 1 L 10 5 L 0 9 z" fill="#64748b" />
            </marker>
            <marker
              id="arrow-cycle"
              viewBox="0 0 10 10"
              refX="8"
              refY="5"
              markerWidth="6"
              markerHeight="6"
              orient="auto-start-reverse"
            >
              <path d="M 0 1 L 10 5 L 0 9 z" fill="#f87171" />
            </marker>
          </defs>

          <g
            transform={`translate(${SVG_WIDTH / 2}, ${SVG_HEIGHT / 2}) scale(${zoom}) translate(${-SVG_WIDTH / 2}, ${-SVG_HEIGHT / 2})`}
          >
            {visibleEdges.map((edge) => {
              const fromPos = positioned.get(edge.from)!;
              const toPos = positioned.get(edge.to)!;
              const isHighlighted =
                selectedNodeId === edge.from || selectedNodeId === edge.to;

              const dx = toPos.x - fromPos.x;
              const dy = toPos.y - fromPos.y;
              const dist = Math.hypot(dx, dy) || 1;
              const x1 = fromPos.x + (dx / dist) * fromPos.radius;
              const y1 = fromPos.y + (dy / dist) * fromPos.radius;
              const x2 = toPos.x - (dx / dist) * (toPos.radius + 4);
              const y2 = toPos.y - (dy / dist) * (toPos.radius + 4);

              return (
                <line
                  key={`${edge.from}->${edge.to}`}
                  x1={x1}
                  y1={y1}
                  x2={x2}
                  y2={y2}
                  stroke={
                    edge.inCycle
                      ? "#f87171"
                      : isHighlighted
                        ? "#38bdf8"
                        : "#475569"
                  }
                  strokeWidth={isHighlighted || edge.inCycle ? 2 : 1.2}
                  strokeDasharray={edge.inCycle ? "5 4" : undefined}
                  opacity={
                    selectedNodeId && !isHighlighted ? 0.22 : 0.85
                  }
                  markerEnd={edge.inCycle ? "url(#arrow-cycle)" : "url(#arrow)"}
                />
              );
            })}

            {Array.from(positioned.values()).map(({ node, x, y, radius }) => {
              const isSelected = selectedNodeId === node.id;
              const shortName = node.id.split("/").pop() ?? node.id;
              const fill = isSelected
                ? "#38bdf8"
                : node.fanIn > 2
                  ? "#f59e0b"
                  : "#1e293b";

              return (
                <g
                  key={node.id}
                  className="graph-node"
                  transform={`translate(${x}, ${y})`}
                  onClick={() => onSelectNode(node.id)}
                >
                  <circle
                    r={radius}
                    fill={fill}
                    stroke={isSelected ? "#e0f2fe" : "#94a3b8"}
                    strokeWidth={isSelected ? 2.5 : 1.5}
                  />
                  <text
                    y={radius + 13}
                    textAnchor="middle"
                    className="graph-label"
                  >
                    {shortName}
                  </text>
                  <title>
                    {`${node.id}\nLOC: ${node.loc} | In: ${node.fanIn} | Out: ${node.fanOut}`}
                  </title>
                </g>
              );
            })}
          </g>
        </svg>
      </div>
    </div>
  );
}
