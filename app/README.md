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

## Pay benchmarks from past Handshake projects (private, optional)
The brief includes a "Recommended pay" section with US and India subsections. If you provide internal aggregates, it uses past Handshake project pay as evidence; otherwise it uses competitors only.
- **This repo is public. Never commit internal data.** `app/data/internal-benchmarks.json` is gitignored.
- To enable on Vercel: paste the JSON (minified, one line) into the env var `INTERNAL_BENCHMARKS_JSON` in Project Settings > Environment Variables. It stays server-side; the app only sends it to the Anthropic API for each run and shows derived numbers in briefs.
- Anyone who can open your deployed URL can read pay conclusions in briefs, so set `APP_PASSWORD`, and ideally make this repo private and enable Vercel Deployment Protection.
- Regional multipliers (Europe, MENA, SEA, India vs US) are researched live every run from sources with dates and confidence; optional boxes on the page let you override any of them.
