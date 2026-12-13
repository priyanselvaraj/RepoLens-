export function getFallbackDashboardHtml(): string {
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>RepoLens — Codebase Onboarding & Architecture Explorer</title>
  <style>
    :root {
      color-scheme: dark;
      --bg: #0b1120;
      --surface: #111827;
      --surface-alt: #1e293b;
      --border: #263244;
      --text: #e2e8f0;
      --muted: #94a3b8;
      --accent: #38bdf8;
      --accent-strong: #0284c7;
      --danger: #f87171;
      font-family: Inter, system-ui, -apple-system, Segoe UI, Roboto, sans-serif;
    }
    * { box-sizing: border-box; }
    body { margin: 0; background: var(--bg); color: var(--text); }
    .mono { font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace; }
    .muted { color: var(--muted); margin: 0; font-size: 0.85rem; }
    .shell { max-width: 1440px; margin: 0 auto; padding: 20px; }
    .topbar { display: flex; flex-wrap: wrap; gap: 16px; align-items: center; justify-content: space-between; padding-bottom: 16px; border-bottom: 1px solid var(--border); margin-bottom: 18px; }
    .brand { display: flex; align-items: center; gap: 12px; }
    .brand h1 { margin: 0; font-size: 1.35rem; }
    .dot { width: 14px; height: 14px; border-radius: 50%; background: linear-gradient(135deg, #38bdf8, #818cf8); box-shadow: 0 0 14px rgba(56,189,248,0.55); }
    form.row { display: flex; gap: 8px; flex: 1; max-width: 560px; }
    input, select { background: var(--surface); color: var(--text); border: 1px solid var(--border); border-radius: 8px; padding: 9px 12px; font-size: 0.9rem; }
    input { flex: 1; min-width: 180px; }
    button { border: none; border-radius: 8px; padding: 9px 14px; font-weight: 600; cursor: pointer; font-size: 0.86rem; }
    .btn-primary { background: var(--accent-strong); color: #fff; }
    .btn-primary:hover { background: var(--accent); color: #082f49; }
    .btn-sec { background: var(--surface-alt); color: var(--text); border: 1px solid var(--border); }
    .metrics { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 14px; margin-bottom: 18px; }
    .card, .panel { background: var(--surface); border: 1px solid var(--border); border-radius: 12px; padding: 16px; }
    .card { display: flex; flex-direction: column; gap: 6px; }
    .label { font-size: 0.76rem; text-transform: uppercase; letter-spacing: 0.05em; color: var(--muted); }
    .val { font-size: 1.5rem; font-weight: 700; }
    .grid-two { display: grid; grid-template-columns: 1.25fr 1fr; gap: 18px; margin-bottom: 18px; }
    @media (max-width: 1024px) { .grid-two { grid-template-columns: 1fr; } }
    .panel-head { display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; margin-bottom: 12px; }
    .panel h2 { margin: 0 0 4px; font-size: 1.02rem; }
    .panel h3 { margin: 12px 0 6px; font-size: 0.94rem; }
    .svg-wrap { background: #090e1a; border: 1px solid var(--border); border-radius: 10px; overflow: hidden; }
    svg { width: 100%; height: auto; display: block; }
    .pills { display: flex; flex-wrap: wrap; gap: 6px; margin: 10px 0; }
    .pill { background: var(--surface-alt); border: 1px solid var(--border); border-radius: 999px; padding: 3px 9px; font-size: 0.76rem; color: #cbd5e1; }
    .list { list-style: none; padding: 0; margin: 6px 0 0; max-height: 170px; overflow-y: auto; }
    .link-btn { background: none; border: none; color: var(--accent); padding: 4px 0; cursor: pointer; font-size: 0.84rem; text-align: left; }
    .link-btn:hover { text-decoration: underline; }
    .impact-cols { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
    pre { background: #090e1a; border: 1px solid var(--border); border-radius: 8px; padding: 12px; overflow-x: auto; font-size: 0.82rem; white-space: pre-wrap; }
    .code-scroll { max-height: 360px; overflow: auto; background: #090e1a; border: 1px solid var(--border); border-radius: 8px; }
    table { width: 100%; border-collapse: collapse; font-size: 0.8rem; }
    td.ln { width: 44px; text-align: right; padding: 1px 10px 1px 6px; color: var(--muted); border-right: 1px solid var(--border); user-select: none; }
    td.lt { padding: 1px 10px; white-space: pre; }
    tr.hl { background: rgba(56,189,248,0.16); }
    .err { color: var(--danger); margin-bottom: 12px; }
    .chips { display: flex; flex-wrap: wrap; gap: 6px; margin: 8px 0; }
    .chip { background: var(--surface-alt); color: var(--text); border: 1px solid var(--border); border-radius: 8px; padding: 5px 10px; font-size: 0.78rem; }
  </style>
</head>
<body>
  <div class="shell">
    <header class="topbar">
      <div class="brand">
        <span class="dot"></span>
        <div>
          <h1>RepoLens</h1>
          <p class="muted">Codebase Onboarding &amp; Architecture Explorer</p>
        </div>
      </div>
      <form class="row" id="scan-form">
        <input id="repo-input" type="text" placeholder="Path to local repository..." />
        <button class="btn-primary" type="submit">Analyze Repo</button>
      </form>
    </header>

    <div id="error-box" class="err"></div>
    <section class="metrics" id="metrics-bar"></section>

    <div class="grid-two">
      <div class="panel">
        <div class="panel-head">
          <div>
            <h2>Dependency Graph</h2>
            <p class="muted">Click any module node to inspect symbols and blast radius.</p>
          </div>
          <select id="dir-filter"><option value="all">All directories</option></select>
        </div>
        <div class="svg-wrap">
          <svg id="graph-svg" viewBox="0 0 860 460" role="img" aria-label="Dependency graph"></svg>
        </div>
      </div>

      <div class="panel" id="inspector-panel">
        <h2>Module Inspector</h2>
        <p class="muted">Select a node in the graph.</p>
      </div>
    </div>

    <div class="grid-two">
      <div class="panel">
        <div class="panel-head">
          <div>
            <h2>Cited Codebase Q&amp;A</h2>
            <p class="muted">Hybrid BM25 + symbol search with exact file &amp; line citations.</p>
          </div>
          <span class="pill" id="ask-mode" style="display:none"></span>
        </div>
        <form class="row" id="ask-form" style="max-width:none">
          <input id="ask-input" type="text" placeholder="Ask where a feature, symbol, or rule is implemented..." />
          <button class="btn-primary" type="submit">Ask</button>
        </form>
        <div class="chips" id="sample-chips"></div>
        <div id="ask-output"></div>
      </div>

      <div class="panel" id="code-panel">
        <h2>Source Preview</h2>
        <p class="muted">Click any citation or "View Source" to inspect highlighted lines.</p>
      </div>
    </div>

    <div class="panel">
      <div class="panel-head">
        <div>
          <h2>Mermaid Architecture Export</h2>
          <p class="muted">Paste directly into GitHub README.md to render diagrams.</p>
        </div>
        <button class="btn-sec" id="copy-mermaid" type="button">Copy Mermaid</button>
      </div>
      <pre class="mono" id="mermaid-pre"></pre>
    </div>
  </div>

  <script>
    const SAMPLES = [
      "Where are circular dependencies detected?",
      "How does BM25 retrieval score code chunks?",
      "Where are API routes and HTTP endpoints handled?"
    ];
    let analysis = null;
    let selectedNodeId = null;

    function esc(s) {
      return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
    }

    async function loadAnalysis() {
      const res = await fetch("/api/analysis");
      analysis = await res.json();
      document.getElementById("repo-input").value = analysis.repoRoot;
      renderAll();
      const first = (analysis.metrics.topHotspots[0] && analysis.metrics.topHotspots[0].filePath) || (analysis.nodes[0] && analysis.nodes[0].id);
      if (first) await selectNode(first);
    }

    function renderAll() {
      const m = analysis.metrics;
      const top = m.topHotspots[0];
      const langs = Object.entries(m.languageBreakdown).map(([k, v]) => k + " (" + v.files + ")").join(" · ");
      document.getElementById("metrics-bar").innerHTML = [
        card("Files Scanned", m.totalFiles, langs || "No source files"),
        card("Lines of Code", m.totalLoc.toLocaleString(), m.totalSymbols + " symbols indexed"),
        card("Dependency Edges", m.totalEdges, m.cycleCount + " circular group(s)"),
        card("Top Coupling Hotspot", top ? top.filePath.split("/").pop() : "—", top ? ("in " + top.fanIn + " · out " + top.fanOut + " · score " + top.hotspotScore) : "")
      ].join("");

      const sel = document.getElementById("dir-filter");
      const dirs = Array.from(new Set(analysis.nodes.map(n => n.directory))).sort();
      sel.innerHTML = '<option value="all">All directories</option>' + dirs.map(d => '<option value="' + esc(d) + '">' + esc(d) + '</option>').join("");
      renderGraph();
      document.getElementById("mermaid-pre").textContent = analysis.mermaidDiagram;
    }

    function card(label, val, sub) {
      return '<div class="card"><span class="label">' + esc(label) + '</span><span class="val">' + esc(val) + '</span><span class="muted">' + esc(sub) + '</span></div>';
    }

    function renderGraph() {
      const filter = document.getElementById("dir-filter").value;
      const matching = filter === "all" ? analysis.nodes : analysis.nodes.filter(n => n.directory === filter);
      const nodes = matching
        .slice()
        .sort((a, b) => b.hotspotScore - a.hotspotScore || a.id.localeCompare(b.id))
        .slice(0, 28)
        .sort((a, b) => a.directory.localeCompare(b.directory) || a.id.localeCompare(b.id));

      const count = nodes.length;
      const cols = Math.min(6, Math.max(2, Math.ceil(Math.sqrt(count * 1.4))));
      const rows = Math.max(1, Math.ceil(count / cols));
      const W = 920, H = Math.max(460, rows * 95 + 70), px = 95, py = 60;
      const pos = new Map();
      nodes.forEach((node, idx) => {
        const col = idx % cols;
        const row = Math.floor(idx / cols);
        const stagger = row % 2 === 1 ? 18 : -18;
        const baseX = cols === 1 ? W / 2 : px + (col / (cols - 1)) * (W - px * 2);
        const x = Math.max(55, Math.min(W - 55, baseX + (cols > 2 ? stagger : 0)));
        const y = rows === 1 ? H / 2 : py + (row / (rows - 1)) * (H - py * 2);
        const r = Math.min(20, Math.max(9, 9 + Math.sqrt(node.hotspotScore) * 0.85));
        pos.set(node.id, { node, x, y, r });
      });

      const parts = ['<defs><marker id="arr" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0 1 L10 5 L0 9 z" fill="#64748b"/></marker></defs>'];
      for (const e of analysis.edges) {
        const a = pos.get(e.from), b = pos.get(e.to);
        if (!a || !b) continue;
        const hi = selectedNodeId === e.from || selectedNodeId === e.to;
        const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1;
        parts.push('<line x1="' + (a.x + dx / d * a.r) + '" y1="' + (a.y + dy / d * a.r) + '" x2="' + (b.x - dx / d * (b.r + 4)) + '" y2="' + (b.y - dy / d * (b.r + 4)) + '" stroke="' + (e.inCycle ? "#f87171" : hi ? "#38bdf8" : "#475569") + '" stroke-width="' + (hi ? 2 : 1.2) + '" opacity="' + (selectedNodeId && !hi ? 0.25 : 0.85) + '" marker-end="url(#arr)"/>');
      }
      for (const { node, x, y, r } of pos.values()) {
        const sel = selectedNodeId === node.id;
        const fill = sel ? "#38bdf8" : node.fanIn > 2 ? "#f59e0b" : "#1e293b";
        const raw = node.id.split("/").pop();
        const name = raw.length > 18 ? raw.slice(0, 16) + "…" : raw;
        parts.push('<g style="cursor:pointer" data-id="' + esc(node.id) + '" transform="translate(' + x + ',' + y + ')"><circle r="' + r + '" fill="' + fill + '" stroke="' + (sel ? "#e0f2fe" : "#94a3b8") + '" stroke-width="' + (sel ? 2.5 : 1.5) + '"/><text y="' + (r + 14) + '" text-anchor="middle" fill="#cbd5e1" font-size="10.5">' + esc(name) + '</text><title>' + esc(node.id) + '</title></g>');
      }
      const svg = document.getElementById("graph-svg");
      svg.setAttribute("viewBox", "0 0 " + W + " " + H);
      svg.innerHTML = parts.join("");
      svg.querySelectorAll("g[data-id]").forEach(g => {
        g.addEventListener("click", () => selectNode(g.getAttribute("data-id")));
      });
    }

    async function selectNode(id) {
      selectedNodeId = id;
      renderGraph();
      const node = analysis.nodes.find(n => n.id === id);
      const res = await fetch("/api/impact?file=" + encodeURIComponent(id) + "&depth=4");
      const impact = res.ok ? await res.json() : { upstream: [], downstream: [] };
      const panel = document.getElementById("inspector-panel");
      panel.innerHTML =
        '<div class="panel-head"><div><h2>Module Inspector</h2><p class="mono" style="color:var(--accent);font-size:0.84rem;margin:2px 0 0">' + esc(node.id) + '</p></div><button class="btn-primary" id="view-src-btn">View Source</button></div>' +
        '<div class="pills"><span class="pill">' + esc(node.language) + '</span><span class="pill">' + node.loc + ' LOC</span><span class="pill">Fan-in: ' + node.fanIn + '</span><span class="pill">Fan-out: ' + node.fanOut + '</span><span class="pill">Hotspot: ' + node.hotspotScore + '</span></div>' +
        '<h3>Symbols (' + node.symbols.length + ')</h3>' +
        '<ul class="list">' + (node.symbols.map(s => '<li><button class="link-btn mono" data-file="' + esc(node.id) + '" data-s="' + s.startLine + '" data-e="' + s.endLine + '">[' + esc(s.kind) + '] ' + esc(s.name) + ' (L' + s.startLine + '–L' + s.endLine + ')</button></li>').join("") || '<li class="muted">No symbols</li>') + '</ul>' +
        '<div class="impact-cols"><div><h3>Upstream (' + impact.upstream.length + ')</h3><ul class="list">' + (impact.upstream.map(u => '<li><button class="link-btn mono" data-file="' + esc(u.filePath) + '">d=' + u.depth + ' · ' + esc(u.filePath) + '</button></li>').join("") || '<li class="muted">None</li>') + '</ul></div><div><h3>Downstream (' + impact.downstream.length + ')</h3><ul class="list">' + (impact.downstream.map(d => '<li><button class="link-btn mono" data-file="' + esc(d.filePath) + '">d=' + d.depth + ' · ' + esc(d.filePath) + '</button></li>').join("") || '<li class="muted">None</li>') + '</ul></div></div>';

      document.getElementById("view-src-btn").addEventListener("click", () => openFile(node.id));
      panel.querySelectorAll("button[data-file]").forEach(btn => {
        btn.addEventListener("click", () => {
          const s = btn.getAttribute("data-s"), e = btn.getAttribute("data-e");
          openFile(btn.getAttribute("data-file"), s && e ? [Number(s), Number(e)] : null);
        });
      });
    }

    async function openFile(filePath, range) {
      const res = await fetch("/api/file?path=" + encodeURIComponent(filePath));
      if (!res.ok) return;
      const data = await res.json();
      const lines = data.content.split(/\\r?\\n/);
      const rows = lines.map((line, i) => {
        const ln = i + 1;
        const hl = range && ln >= range[0] && ln <= range[1];
        return '<tr class="' + (hl ? "hl" : "") + '"><td class="ln">' + ln + '</td><td class="lt mono">' + esc(line || " ") + '</td></tr>';
      }).join("");
      document.getElementById("code-panel").innerHTML =
        '<h2>Source Preview</h2><p class="mono" style="color:var(--accent);font-size:0.84rem;margin:2px 0 10px">' + esc(filePath) + (range ? ' (L' + range[0] + '–L' + range[1] + ')' : '') + '</p>' +
        '<div class="code-scroll"><table><tbody>' + rows + '</tbody></table></div>';
    }

    async function runAsk(q) {
      const res = await fetch("/api/ask", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ query: q, topK: 5 }) });
      const data = await res.json();
      const mode = document.getElementById("ask-mode");
      mode.style.display = "inline-block";
      mode.textContent = "Mode: " + data.mode;
      const hitsHtml = data.hits.map(h => '<div><button class="link-btn mono" data-file="' + esc(h.chunk.filePath) + '" data-s="' + h.chunk.startLine + '" data-e="' + h.chunk.endLine + '">' + esc(h.citation) + ' (score ' + h.score + ')</button></div>').join("");
      document.getElementById("ask-output").innerHTML = '<pre class="mono">' + esc(data.answer) + '</pre><h3>Cited Snippets</h3>' + hitsHtml;
      document.getElementById("ask-output").querySelectorAll("button[data-file]").forEach(btn => {
        btn.addEventListener("click", () => openFile(btn.getAttribute("data-file"), [Number(btn.getAttribute("data-s")), Number(btn.getAttribute("data-e"))]));
      });
    }

    document.getElementById("dir-filter").addEventListener("change", renderGraph);
    document.getElementById("copy-mermaid").addEventListener("click", () => navigator.clipboard.writeText(analysis.mermaidDiagram));
    document.getElementById("scan-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      document.getElementById("error-box").textContent = "";
      const pathVal = document.getElementById("repo-input").value.trim();
      const res = await fetch("/api/analyze", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ path: pathVal }) });
      const data = await res.json();
      if (!res.ok) { document.getElementById("error-box").textContent = data.error || "Failed"; return; }
      analysis = data;
      renderAll();
      const first = (analysis.metrics.topHotspots[0] && analysis.metrics.topHotspots[0].filePath) || (analysis.nodes[0] && analysis.nodes[0].id);
      if (first) await selectNode(first);
    });
    document.getElementById("ask-form").addEventListener("submit", (e) => {
      e.preventDefault();
      const q = document.getElementById("ask-input").value.trim();
      if (q) runAsk(q);
    });
    const chips = document.getElementById("sample-chips");
    SAMPLES.forEach(s => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "chip";
      b.textContent = s;
      b.addEventListener("click", () => { document.getElementById("ask-input").value = s; runAsk(s); });
      chips.appendChild(b);
    });

    loadAnalysis();
  </script>
</body>
</html>`;
}
