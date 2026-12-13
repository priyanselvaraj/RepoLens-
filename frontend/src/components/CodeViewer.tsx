interface CodeViewerProps {
  filePath: string | null;
  content: string;
  highlightRange: [number, number] | null;
}

export function CodeViewer({
  filePath,
  content,
  highlightRange,
}: CodeViewerProps) {
  if (!filePath) {
    return (
      <div className="panel code-panel">
        <h2>Source Preview</h2>
        <p className="muted">
          Click a citation or "View Source" on any file to inspect its lines.
        </p>
      </div>
    );
  }

  const lines = content.split(/\r?\n/);

  return (
    <div className="panel code-panel">
      <div className="panel-header">
        <div>
          <h2>Source Preview</h2>
          <p className="mono file-title">
            {filePath}
            {highlightRange
              ? ` (highlighted L${highlightRange[0]}–L${highlightRange[1]})`
              : ""}
          </p>
        </div>
      </div>
      <div className="code-scroll">
        <table className="code-table">
          <tbody>
            {lines.map((line, idx) => {
              const lineNumber = idx + 1;
              const isHighlighted =
                highlightRange !== null &&
                lineNumber >= highlightRange[0] &&
                lineNumber <= highlightRange[1];
              return (
                <tr
                  key={lineNumber}
                  className={isHighlighted ? "code-line highlighted" : "code-line"}
                >
                  <td className="line-num">{lineNumber}</td>
                  <td className="line-text">{line || " "}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
