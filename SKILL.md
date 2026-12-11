---
name: competitor-intel
description: Competitive research on what AI-data / expert-annotation marketplaces offer fellows (contributors) for a given project category, project type, requirement, or job title (e.g. "MDs for medical annotation", "Python coding evals", "JD legal reasoning"). Use when someone is scoping a new project and asks what competitors pay, offer, or require for the same kind of work. Returns one sourced comparison brief with a team-leader summary on top.
---

# Competitor Intel

Answer one question: **for this kind of project, what are competitors offering fellows, and where can we respond?**

Scope is competitor research only. Do not pull in or invent internal company data. Opportunities are inferred purely from the competitor evidence.

## 1. Parse the request

Extract (ask at most ONE clarifying question, only if the category is unusable; otherwise assume and state the assumption):
- **Category** (medical, coding, legal, finance, STEM, multilingual, creative, general)
- **Project type** (RLHF/preference ranking, rubric writing, red-teaming, evals, annotation, transcription, expert Q&A)
- **Role / credential** (e.g. MD, JD, CFA, PhD, senior engineer)
- **Requirements** (volume, hours, seniority, language)

## 2. Competitor set

Cover ALL competitors in `references/competitors.md`. No region filter. Do not drop one for being non-US; mark HQ in the table. Add any newly found player and note it as "new".

## 3. Research (live, every run)

Data goes stale; never answer from memory. For each competitor run web searches such as:
- `<competitor> <role/category> pay rate per hour`
- `<competitor> <category> expert contractor job listing`
- `<competitor> onboarding assessment credential verification`
- Also check: the competitor's own careers/job pages, Glassdoor/Indeed/Reddit (r/outlier_ai, r/DataAnnotationTech, r/mercor), Levels/Payscale, news.

Source priority: (1) official job listing or help-center page, (2) reputable press, (3) contributor-reported (Reddit, Glassdoor, reviews), (4) inference.

Use search `mode` "standard" first; escalate to "extended" for competitors whose results come back thin. If a subagent fan-out is available and the user has opted in, parallelize per competitor.

Practical notes from testing:
- WebSearch returns links only. Always open the best 1-2 official pages per competitor (WebFetch) and extract pay, unit, requirements, onboarding, credential check, and date.
- Many pages are undated or say "posted N months ago". Record that literally as a relative date and cap confidence at Medium.
- "Up to $X" is a ceiling, not typical pay. Say so. Flag removed or closed listings as stale (Low).
- Some pages (Greenhouse) fail to fetch; fall back to aggregator mirrors and mark Low.
- State at the top of the brief exactly which competitors were covered, and which were not reached.

## 4. Evidence rules (non-negotiable)

Every claim in the table needs: **source link, date of source (or "undated"), confidence tag**.
- **High**: official listing/page, dated within 6 months
- **Medium**: reputable secondary source, or official but older than 6 months
- **Low**: contributor-reported, single source, or undated
- **No data**: write literally `No data found`. Never guess, never fill a gap with a plausible number.
- Pay figures: record the quoted range exactly, currency, and the unit. Don't average across sources.
- Distinguish listed pay from reported pay.
- If a claim is an inference, label it `Inference`.

## 5. Output format

Follow `references/output-template.md` exactly. Order:
1. **At a glance** (5 bullets max, for team leaders: range of pay, dominant pay model, biggest gap, top opportunity, data quality)
2. **Comparison table**: competitor x pay range, pay model (hourly vs per-task), flexibility, onboarding/assessment, perks, credential handling, source+date+confidence
3. **Opportunities to respond** (ranked, each tied to evidence rows)
4. **Data gaps & caveats**
5. **Sources** list

Keep the table cells terse; put detail in a footnoted line. Save the brief as markdown and, if asked, also as a doc.

## 6. Quality check before returning

- Every table row has a link and a date, or `No data found`.
- No unsourced numbers anywhere, including At a glance.
- Role-specific: if a role like MD was asked, state how each competitor handles credentials (license verification, self-attested, none).
- Thin data is said plainly in the At a glance block.
