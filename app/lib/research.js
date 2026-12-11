import Anthropic from "@anthropic-ai/sdk";
import { COMPETITORS } from "./competitors.js";
import { loadInternal } from "./internal.js";

const RESEARCH_MODEL = process.env.RESEARCH_MODEL || "claude-sonnet-5-5";
const SYNTH_MODEL = process.env.SYNTH_MODEL || "claude-sonnet-5-5";
const CONCURRENCY = Number(process.env.RESEARCH_CONCURRENCY || 5);
const MAX_SEARCHES = Number(process.env.MAX_SEARCHES_PER_COMPETITOR || 6);

const today = () => new Date().toISOString().slice(0, 10);

const EVIDENCE_RULES = `Evidence rules (non-negotiable):
- Every claim needs: source URL, date of source (or "undated"), confidence tag.
- High = official job listing/help-center page dated within 6 months. Medium = reputable secondary source, or official but older than 6 months. Low = contributor-reported (Reddit, Glassdoor, reviews), single source, or undated.
- If nothing is found write literally "No data found". Never guess or fill a gap with a plausible number.
- Record pay exactly as quoted: range, currency, unit (hourly vs per-task). Never average across sources. "Up to $X" is a ceiling, say so. Distinguish listed pay from reported pay.
- Pages saying "posted N months ago" are recorded as that relative date, confidence capped at Medium. Closed/removed listings are stale (Low).
- Label inferences "Inference".
- Competitor research only. Do not use or invent any internal company data.`;

export function requestSummary(r) {
  return [
    r.category && `Category: ${r.category}`,
    r.projectType && `Project type: ${r.projectType}`,
    r.role && `Role / credential: ${r.role}`,
    r.requirements && `Requirements: ${r.requirements}`,
  ].filter(Boolean).join("\n");
}

function textOf(content) {
  return content.filter((b) => b.type === "text").map((b) => b.text).join("\n").trim();
}

async function runWithSearch(client, { model, system, prompt, maxSearches }) {
  const tools = [{ type: "web_search_20250305", name: "web_search", max_uses: maxSearches }];
  const messages = [{ role: "user", content: prompt }];
  let text = "";
  for (let i = 0; i < 4; i++) {
    const res = await client.messages.create({ model, max_tokens: 4000, system, tools, messages });
    text += (text ? "\n" : "") + textOf(res.content);
    if (res.stop_reason !== "pause_turn") break;
    messages.push({ role: "assistant", content: res.content });
  }
  return text;
}

async function researchCompetitor(client, c, req) {
  const system = `You are a competitive-intelligence researcher. Today is ${today()}. Use live web search; never answer from memory.
${EVIDENCE_RULES}`;
  const prompt = `Research what ${c.name} (${c.brands}) offers fellows/contributors for this kind of project:
${requestSummary(req)}

Search for things like: "${c.name} ${req.role || req.category || ""} pay rate per hour", "${c.name} ${req.category || ""} expert contractor job listing", "${c.name} onboarding assessment credential verification". Prefer official job listings/help-center pages, then reputable press, then contributor reports (Reddit r/outlier_ai, r/DataAnnotationTech, r/mercor, Glassdoor, Indeed).

Return compact notes (max ~350 words) in this form, one bullet per field, each with [source URL | source date or "undated" | High/Medium/Low] or "No data found":
- Pay range (exact quote, currency, unit; listed vs reported)
- Pay model (hourly / per-task / mixed)
- Flexibility (hours, remote, volume)
- Onboarding / assessment
- Perks / bonuses
- Credential handling (license verification / self-attested / none)
- Other notable facts (e.g. recent news, listing closed)`;
  return runWithSearch(client, { model: RESEARCH_MODEL, system, prompt, maxSearches: MAX_SEARCHES });
}

const REGIONS = {
  Europe: "Europe (EU/UK; note Western vs Eastern Europe differences)",
  MENA: "MENA (Middle East and North Africa; note Gulf vs North Africa differences)",
  SEA: "Southeast Asia (e.g. Philippines, Vietnam, Indonesia, Malaysia, Singapore, Thailand)",
  India: "India",
};

async function researchRegion(client, region, req) {
  const system = `You are a compensation researcher. Today is ${today()}. Use live web search; never answer from memory.
${EVIDENCE_RULES}`;
  const prompt = `For this kind of expert AI-training / annotation work:
${requestSummary(req)}
Research ${REGIONS[region]} pay: (1) what AI-data marketplaces (Mercor, Outlier/Scale, Alignerr, Turing, Toloka, Appen, Invisible, micro1, DataAnnotation, Prolific etc.) offer contributors in this region for the same role/credential, hourly, ideally with the US rate for the same role/listing so a ratio can be computed; (2) typical local professional pay for that profession in the region converted to USD/hour (state FX/source); (3) cost-of-living / PPP context (e.g. World Bank PPP conversion factor). Return compact notes (max 300 words), each figure with [source URL | date or "undated" | High/Medium/Low]. End with "Supported ${region}-to-US ratio: ..." giving a ratio ONLY if computed from cited figures (show the arithmetic), else "No data found".`;
  return runWithSearch(client, { model: RESEARCH_MODEL, system, prompt, maxSearches: 6 });
}

async function discoverOthers(client, req) {
  const names = COMPETITORS.map((c) => c.name).join(", ");
  const system = `You are a competitive-intelligence researcher. Today is ${today()}. Use live web search; never answer from memory.
${EVIDENCE_RULES}`;
  const prompt = `Find other companies (US-based AI-data / expert-annotation / RLHF marketplaces, any region is acceptable if relevant) hiring expert contributors for this kind of project that are NOT in this list: ${names}.
${requestSummary(req)}
Return up to 4 new players, each with 1-2 lines on what they offer fellows (pay, model, credential handling) and [source URL | date or "undated" | confidence]. Mark each as "new". If none found, say "No new players found".`;
  return runWithSearch(client, { model: RESEARCH_MODEL, system, prompt, maxSearches: 4 });
}

export async function* runResearch(req, apiKey) {
  const client = new Anthropic({ apiKey, maxRetries: 4 });
  const ov = {}; for (const r of Object.keys(REGIONS)) { const v = Number(req.multipliers?.[r]); if (v > 0 && v <= 2) ov[r] = v; }
  const internal = loadInternal();
  const notes = {};
  const queue = [...COMPETITORS.map((c) => ({ key: c.name, fn: () => researchCompetitor(client, c, req) })),
    { key: "__discover__", fn: () => discoverOthers(client, req) },
    ...Object.keys(REGIONS).map((r) => ({ key: `__region_${r}__`, fn: () => researchRegion(client, r, req) }))];
  const events = [];
  let wake;
  const push = (e) => { events.push(e); wake?.(); };
  let active = 0, idx = 0, finished = 0;
  const total = queue.length;
  const launch = () => {
    while (active < CONCURRENCY && idx < total) {
      const job = queue[idx++];
      active++;
      push({ type: "status", name: job.key, state: "running" });
      job.fn().then((t) => { notes[job.key] = t || "No data found"; push({ type: "status", name: job.key, state: "done" }); })
        .catch((e) => { notes[job.key] = `RESEARCH FAILED: ${e.message}`; push({ type: "status", name: job.key, state: "failed", error: e.message }); })
        .finally(() => { active--; finished++; launch(); });
    }
  };
  launch();
  while (finished < total || events.length) {
    if (!events.length) await new Promise((r) => (wake = r));
    while (events.length) yield events.shift();
  }

  yield { type: "phase", phase: "synthesis" };
  const reached = COMPETITORS.filter((c) => !notes[c.name]?.startsWith("RESEARCH FAILED")).map((c) => c.name);
  const missed = COMPETITORS.filter((c) => notes[c.name]?.startsWith("RESEARCH FAILED")).map((c) => c.name);
  const system = `You write competitor-intel briefs for team leaders scoping AI expert-annotation projects. Today is ${today()}.
${EVIDENCE_RULES}
Use ONLY the research notes and internal benchmarks provided. Do not add facts from memory. Output markdown exactly in this order:
# Competitor Intel Brief: <category / role>
_Run date: ${today()} | Request: <as typed> | Assumptions: <list>_
Then a line: "Covered: <competitors with data>. Not reached / no data: <list>."
## At a glance  (5 bullets max: Pay range seen (low-high, unit, N of M competitors with data), Dominant pay model, Biggest gap in market, Top opportunity, Data quality)
## Comparison  (markdown table; columns: Competitor | HQ | Pay range | Pay model | Flexibility | Onboarding / assessment | Perks | Credential handling | Source / date / confidence). One row per competitor covered, plus any newly found players marked "new". Cells terse. Every row has a link and a date or "No data found". Put links as markdown links.
## Opportunities to respond  (ranked; each tied to competitor rows; mark Evidence or Inference; confidence tag)
## Recommended pay
Subsections for "### United States" (the base), "### Europe", "### MENA", "### Southeast Asia" and "### India". For the requested title give a recommended hourly USD range (low / target / high) for US with step-by-step justification: (a) competitor listed/reported pay from the notes, (b) Handshake past-project hourly pay for the closest domain/tier from the INTERNAL BENCHMARKS (cite as "Handshake past projects, n projects, n fellows, median/p25/p75"; say plainly which domain/tier you used as a proxy and why, since internal rows are by domain and tier, not exact job title), (c) how you weigh them. Never invent numbers; show the arithmetic. For each other region derive a regional multiplier vs US from that region's research notes (competitor regional rates, local expert pay, PPP) and the internal observed regional pairs, show the evidence and arithmetic, and apply it to the US range. If the team supplied an override multiplier for a region (given below) use it as the applied value, and say whether the evidence supports it. If a region has no data, say "No data found" and use no multiplier except an override. Finish with a "Regional multipliers" table: Region | Evidence-based multiplier | Applied | Sources/dates | Confidence. Table: Region | Low | Target | High | Basis | Confidence. Mark internal-derived figures "Internal" and competitor-derived "External". If no internal data was provided, say so and base it on competitors only.
## Data gaps & caveats
## Sources  (numbered: title, url, date)
If a role was given, state credential handling per competitor. No unsourced numbers anywhere, including At a glance.`;
  const user = `Request:\n${requestSummary(req)}\n\nCompetitors researched: ${reached.join(", ")}\nResearch failed for: ${missed.join(", ") || "none"}\n\nRESEARCH NOTES\n` +
    COMPETITORS.map((c) => `### ${c.name} (${c.brands}; HQ ${c.hq})\n${notes[c.name]}`).join("\n\n") +
    `\n\n### Regional research\n${Object.keys(REGIONS).map((r) => `#### ${r}\n${notes[`__region_${r}__`]}`).join("\n\n")}` +
    `\n\n### INTERNAL BENCHMARKS (Handshake past projects; private, aggregates only)\n${internal ? JSON.stringify(internal) : "NOT PROVIDED"}\nTeam override multipliers vs US (apply when present): ${JSON.stringify(ov)}` +
    `\n\n### Newly discovered players\n${notes.__discover__}`;
  const stream = client.messages.stream({ model: SYNTH_MODEL, max_tokens: 12000, system, messages: [{ role: "user", content: user }] });
  for await (const ev of stream) {
    if (ev.type === "content_block_delta" && ev.delta.type === "text_delta") yield { type: "text", delta: ev.delta.text };
  }
  yield { type: "done" };
}
