import type { GraphNode, ImpactReport } from "../types.ts";

interface NodeInspectorProps {
  node: GraphNode | null;
  impact: ImpactReport | null;
  onSelectFile: (filePath: string, highlightRange?: [number, number]) => void;
}

export function NodeInspector({
  node,
  impact,
  onSelectFile,
}: NodeInspectorProps) {
  if (!node) {
    return (
      <div className="panel inspector-panel">
        <h2>Module Inspector</h2>
        <p className="muted">
          Select a node in the dependency graph to inspect its symbols and blast
          radius.
        </p>
      </div>
    );
  }

  return (
    <div className="panel inspector-panel">
      <div className="panel-header">
        <div>
          <h2>Module Inspector</h2>
          <p className="mono file-title">{node.id}</p>
        </div>
        <button
          type="button"
          className="btn-primary"
          onClick={() => onSelectFile(node.id)}
        >
          View Source
        </button>
      </div>

      <div className="pill-row">
        <span className="pill">{node.language}</span>
        <span className="pill">{node.loc} LOC</span>
        <span className="pill">Fan-in: {node.fanIn}</span>
        <span className="pill">Fan-out: {node.fanOut}</span>
        <span className="pill">Hotspot: {node.hotspotScore}</span>
      </div>

      <div className="inspector-section">
        <h3>Symbols ({node.symbols.length})</h3>
        {node.symbols.length === 0 ? (
          <p className="muted">No top-level symbols detected.</p>
        ) : (
          <ul className="symbol-list">
            {node.symbols.map((sym) => (
              <li key={`${sym.name}-${sym.startLine}`}>
                <button
                  type="button"
                  className="link-btn"
                  onClick={() =>
                    onSelectFile(node.id, [sym.startLine, sym.endLine])
                  }
                >
                  <span className="badge">{sym.kind}</span>
                  <span className="mono">{sym.name}</span>
                  <span className="muted">
                    L{sym.startLine}–L{sym.endLine}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      {impact && (
        <div className="impact-columns">
          <div>
            <h3>Upstream Dependents ({impact.upstream.length})</h3>
            {impact.upstream.length === 0 ? (
              <p className="muted">No modules depend on this file.</p>
            ) : (
              <ul className="impact-list">
                {impact.upstream.map((item) => (
                  <li key={item.filePath}>
                    <button
                      type="button"
                      className="link-btn mono"
                      onClick={() => onSelectFile(item.filePath)}
                    >
                      d={item.depth} · {item.filePath}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <div>
            <h3>Downstream Imports ({impact.downstream.length})</h3>
            {impact.downstream.length === 0 ? (
              <p className="muted">No internal imports.</p>
            ) : (
              <ul className="impact-list">
                {impact.downstream.map((item) => (
                  <li key={item.filePath}>
                    <button
                      type="button"
                      className="link-btn mono"
                      onClick={() => onSelectFile(item.filePath)}
                    >
                      d={item.depth} · {item.filePath}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
