import type { Food, Product } from "../lib/types.js";

/**
 * CalScan Brief: two or three sentences about a food in our own words,
 * written by Claude from the food's own numbers. Descriptive, never advice,
 * never a diet claim. Written once per food and stored.
 */
export const BRIEF_MODEL = process.env.ANTHROPIC_MODEL || "claude-haiku-5-5";

const SYSTEM = `You write short "CalScan Brief" notes for a nutrition data site.
Write 2 or 3 plain sentences (at most 60 words) about the food using only the numbers given.
Rules:
- Only facts from the data. Never invent numbers or health claims. No medical or diet advice.
- Mention what the food is mostly made of (protein, fat, carbs, water) and one or two notable nutrients with their amounts.
- Compare to one everyday reference if useful (e.g. "about the same calories as a slice of bread").
- No hype, no emojis, no questions, no second person ("you").
- Output only the text.`;

/** Why the last reply was not used (for /v1/health), never contains the key. */
export let lastNote = "";

function describe(f: Pick<Food, "name" | "per100g" | "portions"> | Pick<Product, "name" | "per100g">): string {
  const n = f.per100g;
  const lines = [`Food: ${f.name}`, `Per 100 g: ${Object.entries(n).map(([k, v]) => `${k}=${v}`).join(", ")}`];
  const p = (f as Food).portions?.[0];
  if (p) lines.push(`Common portion: ${p.label} = ${p.grams} g (${Math.round(((n.kcal ?? 0) * p.grams) / 100)} kcal)`);
  return lines.join("\n");
}

export async function writeBrief(key: string, f: Food | Product, fetchImpl: typeof fetch = fetch): Promise<string | null> {
  const r = await fetchImpl("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "content-type": "application/json", "x-api-key": key, "anthropic-version": "2023-06-01" },
    body: JSON.stringify({ model: BRIEF_MODEL, max_tokens: 400, system: SYSTEM, messages: [{ role: "user", content: describe(f) }] }),
    signal: AbortSignal.timeout(30_000),
  });
  if (!r.ok) { const t = await r.text().catch(() => ""); throw new Error(`anthropic ${r.status} ${(/"type":"([a-z_]+)"[^}]*"message":"([^"]{0,60})/.exec(t) ?? []).slice(1).join(": ")}`); }
  const j = (await r.json()) as { content?: { type: string; text?: string }[]; stop_reason?: string };
  const text = (j.content ?? []).filter((c) => c.type === "text").map((c) => c.text ?? "").join(" ").replace(/\s+/g, " ").trim();
  lastNote = `stop=${j.stop_reason ?? "?"} len=${text.length}`;
  if (text.length < 40 || text.length > 600 || /\byou\b/i.test(text)) return null;
  return text;
}
