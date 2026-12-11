# Competitor Intel (live web app)

Type a project category, project type, requirement and/or job title (e.g. "MDs"). The app searches the web live across every competitor in `lib/competitors.js` and streams back a sourced comparison brief (leader summary, comparison table, opportunities, data gaps, sources with date + confidence).

Competitor research only. No internal data is in this repo.

## Deploy on Vercel
1. vercel.com > Add New > Project > import this GitHub repo.
2. Set **Root Directory** to `app`. Framework auto-detects as Next.js.
3. Add Environment Variables: `ANTHROPIC_API_KEY` (from console.anthropic.com; web search must be enabled for your org there) and optionally `APP_PASSWORD` (shared team password, strongly recommended so strangers cannot spend your key).
4. Deploy. Runs take 2 to 5 minutes (it searches every competitor live), so use a Vercel plan that allows 300s functions (Hobby with Fluid Compute is fine; set in Project Settings > Functions if needed).

## Run locally
```
cd app && npm install && cp .env.example .env.local   # add your key
npm run dev
```

## Optional env vars
`RESEARCH_MODEL`, `SYNTH_MODEL` (default `claude-sonnet-5-5`), `MAX_SEARCHES_PER_COMPETITOR` (6), `RESEARCH_CONCURRENCY` (5).
