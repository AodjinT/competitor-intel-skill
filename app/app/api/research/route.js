import { runResearch } from "../../../lib/research.js";

export const runtime = "nodejs";
export const maxDuration = 300;
export const dynamic = "force-dynamic";

export async function POST(request) {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) return Response.json({ error: "ANTHROPIC_API_KEY is not set on the server." }, { status: 500 });
  const pw = process.env.APP_PASSWORD;
  if (pw && request.headers.get("x-app-password") !== pw) return Response.json({ error: "Wrong or missing team password." }, { status: 401 });

  const body = await request.json().catch(() => ({}));
  const clean = (v) => (typeof v === "string" ? v.trim().slice(0, 300) : "");
  const req = { category: clean(body.category), projectType: clean(body.projectType), role: clean(body.role), requirements: clean(body.requirements), multipliers: Object.fromEntries(["Europe","MENA","SEA","India"].map((r) => [r, Number(body.multipliers?.[r]) || 0])) };
  if (!req.category && !req.projectType && !req.role && !req.requirements)
    return Response.json({ error: "Enter at least one of category, project type, requirement or job title." }, { status: 400 });

  const enc = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      try {
        for await (const ev of runResearch(req, apiKey)) controller.enqueue(enc.encode(JSON.stringify(ev) + "\n"));
      } catch (e) {
        controller.enqueue(enc.encode(JSON.stringify({ type: "error", error: e.message }) + "\n"));
      }
      controller.close();
    },
  });
  return new Response(stream, { headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store" } });
}
