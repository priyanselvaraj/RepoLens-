import { useState, type FormEvent } from "react";
import type { AskResponse } from "../types.ts";

interface AskPanelProps {
  onOpenCitation: (filePath: string, range: [number, number]) => void;
}

const SAMPLE_QUESTIONS = [
  "Where are circular dependencies detected?",
  "How does BM25 retrieval score code chunks?",
  "Where are API routes and path traversal checks defined?",
];

export function AskPanel({ onOpenCitation }: AskPanelProps) {
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<AskResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function runQuery(text: string): Promise<void> {
    const trimmed = text.trim();
    if (!trimmed) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/ask", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query: trimmed, topK: 5 }),
      });
      if (!res.ok) throw new Error(`Request failed (${res.status})`);
      const data = (await res.json()) as AskResponse;
      setResult(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to query codebase");
    } finally {
      setLoading(false);
    }
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    void runQuery(query);
  }

  return (
    <div className="panel ask-panel">
      <div className="panel-header">
        <div>
          <h2>Cited Codebase Q&A</h2>
          <p className="muted">
            Hybrid BM25 + symbol search with exact file & line citations.
          </p>
        </div>
        {result && (
          <span className="pill">
            Mode: {result.mode}
          </span>
        )}
      </div>

      <form className="ask-form" onSubmit={handleSubmit}>
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Ask where a feature, symbol, or rule is implemented..."
        />
        <button type="submit" className="btn-primary" disabled={loading}>
          {loading ? "Searching..." : "Ask"}
        </button>
      </form>

      <div className="sample-row">
        {SAMPLE_QUESTIONS.map((sample) => (
          <button
            key={sample}
            type="button"
            className="chip"
            onClick={() => {
              setQuery(sample);
              void runQuery(sample);
            }}
          >
            {sample}
          </button>
        ))}
      </div>

      {error && <p className="error-text">{error}</p>}

      {result && (
        <div className="ask-results">
          <pre className="answer-box">{result.answer}</pre>
          <h3>Cited Snippets ({result.hits.length})</h3>
          <div className="hits-list">
            {result.hits.map((hit) => (
              <div key={hit.citation} className="hit-card">
                <div className="hit-header">
                  <button
                    type="button"
                    className="link-btn mono"
                    onClick={() =>
                      onOpenCitation(hit.chunk.filePath, [
                        hit.chunk.startLine,
                        hit.chunk.endLine,
                      ])
                    }
                  >
                    {hit.citation}
                  </button>
                  <span className="pill">score {hit.score}</span>
                </div>
                {hit.chunk.symbols.length > 0 && (
                  <p className="muted small">
                    Symbols: {hit.chunk.symbols.join(", ")}
                  </p>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
