import { useState } from "react";

interface MermaidPanelProps {
  diagram: string;
}

export function MermaidPanel({ diagram }: MermaidPanelProps) {
  const [copied, setCopied] = useState(false);

  async function handleCopy() {
    await navigator.clipboard.writeText(diagram);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }

  function handleDownload() {
    const blob = new Blob([diagram], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "architecture.mmd";
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="panel mermaid-panel">
      <div className="panel-header">
        <div>
          <h2>Mermaid Architecture Export</h2>
          <p className="muted">
            Paste directly into GitHub README.md files to render live diagrams.
          </p>
        </div>
        <div className="graph-controls">
          <button type="button" className="btn-secondary" onClick={handleCopy}>
            {copied ? "Copied!" : "Copy Mermaid"}
          </button>
          <button
            type="button"
            className="btn-secondary"
            onClick={handleDownload}
          >
            Download .mmd
          </button>
        </div>
      </div>
      <pre className="mermaid-code">{diagram}</pre>
    </div>
  );
}
