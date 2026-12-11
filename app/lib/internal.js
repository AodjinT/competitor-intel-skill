import fs from "node:fs";
import path from "node:path";

// Optional private benchmark data (aggregates of past Handshake project pay).
// NEVER commit it: this repo is public. Supply it at runtime via either
//   - env var INTERNAL_BENCHMARKS_JSON (set in Vercel, stays private), or
//   - local file app/data/internal-benchmarks.json (gitignored, for local dev only).
export function loadInternal() {
  try {
    if (process.env.INTERNAL_BENCHMARKS_JSON) return JSON.parse(process.env.INTERNAL_BENCHMARKS_JSON);
    const p = path.join(process.cwd(), "data", "internal-benchmarks.json");
    if (fs.existsSync(p)) return JSON.parse(fs.readFileSync(p, "utf8"));
  } catch (e) { console.error("internal benchmarks unreadable:", e.message); }
  return null;
}
