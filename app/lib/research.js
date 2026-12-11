import Anthropic from "@anthropic-ai/sdk";
import { COMPETITORS } from "./competitors.js";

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
  const notes = {};
  const queue = [...COMPETITORS.map((c) => ({ key: c.name, fn: () => researchCompetitor(client, c, req) })),
    { key: "__discover__", fn: () => discoverOthers(client, req) }];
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
Use ONLY the research notes provided. Do not add facts from memory. Output markdown exactly in this order:
# Competitor Intel Brief: <category / role>
_Run date: ${today()} | Request: <as typed> | Assumptions: <list>_
Then a line: "Covered: <competitors with data>. Not reached / no data: <list>."
## At a glance  (5 bullets max: Pay range seen (low-high, unit, N of M competitors with data), Dominant pay model, Biggest gap in market, Top opportunity, Data quality)
## Comparison  (markdown table; columns: Competitor | HQ | Pay range | Pay model | Flexibility | Onboarding / assessment | Perks | Credential handling | Source / date / confidence). One row per competitor covered, plus any newly found players marked "new". Cells terse. Every row has a link and a date or "No data found". Put links as markdown links.
## Opportunities to respond  (ranked; each tied to competitor rows; mark Evidence or Inference; confidence tag)
## Data gaps & caveats
## Sources  (numbered: title, url, date)
If a role was given, state credential handling per competitor. No unsourced numbers anywhere, including At a glance.`;
  const user = `Request:\n${requestSummary(req)}\n\nCompetitors researched: ${reached.join(", ")}\nResearch failed for: ${missed.join(", ") || "none"}\n\nRESEARCH NOTES\n` +
    COMPETITORS.map((c) => `### ${c.name} (${c.brands}; HQ ${c.hq})\n${notes[c.name]}`).join("\n\n") +
    `\n\n### Newly discovered players\n${notes.__discover__}`;
  const stream = client.messages.stream({ model: SYNTH_MODEL, max_tokens: 12000, system, messages: [{ role: "user", content: user }] });
  for await (const ev of stream) {
    if (ev.type === "content_block_delta" && ev.delta.type === "text_delta") yield { type: "text", delta: ev.delta.text };
  }
  yield { type: "done" };
}
