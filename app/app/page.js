"use client";
import { useState, useRef, useEffect } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

const EXAMPLES = [
  { role: "MDs", category: "Medical", projectType: "Annotation / expert review" },
  { role: "Senior Python engineers", category: "Coding", projectType: "Evals" },
  { role: "JDs", category: "Legal", projectType: "Reasoning / rubric writing" },
];

export default function Home() {
  const [f, setF] = useState({ category: "", projectType: "", role: "", requirements: "", multipliers: { Europe: "", MENA: "", SEA: "", India: "" } });
  const [history, setHistory] = useState([]);
  const [pw, setPw] = useState("");
  const [status, setStatus] = useState({});
  const [phase, setPhase] = useState("idle");
  const [md, setMd] = useState("");
  const [err, setErr] = useState("");
  const abort = useRef(null);
  useEffect(() => { try { setHistory(JSON.parse(localStorage.getItem("ci-history") || "[]")); setPw(localStorage.getItem("ci-pw") || ""); } catch {} }, []);
  function saveHistory(md, f) {
    const h = [{ id: Date.now(), at: new Date().toISOString(), f, md }, ...history].slice(0, 15);
    setHistory(h); try { localStorage.setItem("ci-history", JSON.stringify(h)); } catch {}
  }
  const label = (n) => (n === "__discover__" ? "New players scan" : n.startsWith("__region_") ? n.slice(9, -2) + " pay research" : n);
  function download(text) {
    const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([text], { type: "text/markdown" }));
    a.download = `competitor-brief-${(f.role || f.category || "brief").replace(/\W+/g, "-")}-${new Date().toISOString().slice(0, 10)}.md`; a.click();
  }
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  async function run(e) {
    e?.preventDefault();
    if (!f.category.trim() && !f.projectType.trim() && !f.role.trim() && !f.requirements.trim()) { setErr("Enter at least one of category, project type, job title or requirements."); return; }
    for (const [r, v] of Object.entries(f.multipliers)) if (v !== "" && !(Number(v) > 0 && Number(v) <= 2)) { setErr(`${r} multiplier must be between 0 and 2, or blank to use the researched value.`); return; }
    try { localStorage.setItem("ci-pw", pw); } catch {}
    let finalMd = "";
    setStatus({}); setMd(""); setErr(""); setPhase("research");
    abort.current = new AbortController();
    try {
      const res = await fetch("/api/research", {
        method: "POST", signal: abort.current.signal,
        headers: { "Content-Type": "application/json", "x-app-password": pw },
        body: JSON.stringify(f),
      });
      if (!res.ok || !res.body) { const j = await res.json().catch(() => ({})); throw new Error(j.error || `HTTP ${res.status}`); }
      const reader = res.body.getReader(); const dec = new TextDecoder(); let buf = "";
      for (;;) {
        const { value, done } = await reader.read(); if (done) break;
        buf += dec.decode(value, { stream: true });
        let i; while ((i = buf.indexOf("\n")) >= 0) {
          const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1); if (!line) continue;
          const ev = JSON.parse(line);
          if (ev.type === "status") setStatus((s) => ({ ...s, [ev.name]: ev.state }));
          else if (ev.type === "phase") setPhase("synthesis");
          else if (ev.type === "text") { finalMd += ev.delta; setMd((m) => m + ev.delta); }
          else if (ev.type === "error") throw new Error(ev.error);
          else if (ev.type === "done") { setPhase("done"); saveHistory(finalMd, f); }
        }
      }
      setPhase((p) => (p === "done" ? p : "done"));
    } catch (x) { if (x.name !== "AbortError") { setErr(x.message); setPhase("idle"); } else setPhase("idle"); }
  }

  const names = Object.keys(status);
  const doneN = Object.values(status).filter((s) => s !== "running").length;
  const busy = phase === "research" || phase === "synthesis";

  return (
    <main>
      <h1>Competitor Intel <span className="live">LIVE</span></h1>
      <p className="sub">Searches the web in real time across every competitor and writes a sourced comparison brief. Competitor research only, no internal data.</p>
      <form onSubmit={run}>
        <div className="grid">
          <label>Project category<input value={f.category} onChange={set("category")} placeholder="Medical, coding, legal, finance..." /></label>
          <label>Project type<input value={f.projectType} onChange={set("projectType")} placeholder="RLHF, rubric writing, red-teaming, evals..." /></label>
          <label>Job title / credential<input value={f.role} onChange={set("role")} placeholder="MDs, JDs, CFAs, PhDs..." /></label>
          <label>Requirements<input value={f.requirements} onChange={set("requirements")} placeholder="Hours, seniority, language, volume..." /></label>
          </div>
        <div className="grid4"><div className="hint">Regional multipliers vs US (optional override; leave blank to use what the live research supports)</div>
          {["Europe", "MENA", "SEA", "India"].map((r) => (<label key={r}>{r}<input type="number" step="0.05" min="0.1" max="2" placeholder="auto" value={f.multipliers[r]} onChange={(e) => setF({ ...f, multipliers: { ...f.multipliers, [r]: e.target.value } })} /></label>))}
        </div>
        <div className="row">
          <button disabled={busy}>{busy ? "Researching…" : "Run live research"}</button>
          {busy && <button type="button" className="ghost" onClick={() => abort.current?.abort()}>Cancel</button>}
          <input type="password" className="pw" value={pw} onChange={(e) => setPw(e.target.value)} placeholder="Team password (if set)" />
        </div>
        <div className="ex">Try: {EXAMPLES.map((x, i) => <button type="button" className="chip" key={i} onClick={() => setF({ ...f, ...x, requirements: "" })}>{x.role}</button>)}</div>
      </form>
      {err && <p className="err">{err}</p>}
      {phase !== "idle" && (
        <section className="progress">
          <b>{phase === "research" ? `Searching the web: ${doneN} of ${names.length} sources done` : phase === "synthesis" ? "Writing brief…" : "Done"}</b>
          <div className="pills">{names.map((n) => <span key={n} className={"pill " + status[n]}>{label(n)}</span>)}</div>
        </section>
      )}
      {md && (<article className="brief"><ReactMarkdown remarkPlugins={[remarkGfm]}>{md}</ReactMarkdown>
        {phase === "done" && <p><button className="ghost" onClick={() => navigator.clipboard.writeText(md)}>Copy markdown</button> <button className="ghost" onClick={() => download(md)}>Download .md</button> <button className="ghost" onClick={() => window.print()}>Print / PDF</button></p>}</article>)}
      {history.length > 0 && (<section className="progress"><b>Recent briefs (saved in this browser)</b>
        {history.map((h) => (<div key={h.id}><button className="chip" onClick={() => { setMd(h.md); setF(h.f); setPhase("done"); }}>{new Date(h.at).toLocaleString()} · {h.f.role || h.f.category || h.f.projectType}</button></div>))}
        <button className="ghost" onClick={() => { setHistory([]); localStorage.removeItem("ci-history"); }}>Clear history</button></section>)}
    </main>
  );
}
