import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { randomBytes } from "node:crypto";
import sharp from "sharp";
import type { Food, Nutrients } from "./types.js";
import { matchFood } from "./recipeNutrition.js";

/**
 * Photo Scan: a meal photo in, foods + portions + calories + macros out.
 * 1. The photo is shrunk to 1024 px JPEG (cost and speed).
 * 2. A vision model names each food, estimates grams and gives per-100 g macros.
 * 3. Every item is matched to our USDA foods; when matched, the USDA numbers
 *    replace the model's, so the result is priced with the same data as the site.
 * 4. The scan is stored per user with the photo, so it can be edited and
 *    added to the diary later.
 */
export const SCAN_MODEL = process.env.SCAN_MODEL || "claude-sonnet-5-5";

export interface ScanItem {
  name: string; grams: number; per100g: Nutrients; confidence: number;
  /** our food page, when the item matched */
  slug: string | null; source: "usda" | "model";
}
export interface ScanResult { id: string; createdAt: number; items: ScanItem[]; totals: Nutrients; note: string; model: string; image: string | null }

const SYSTEM = `You are a nutrition estimator. The user sends a photo of food.
Reply with JSON only, no prose, in this exact shape:
{"items":[{"name":"plain food name, singular, lower case (e.g. grilled chicken breast, white rice, broccoli)","grams":number,"kcal_per_100g":number,"protein_per_100g":number,"fat_per_100g":number,"carbs_per_100g":number,"confidence":0-1}],"note":"one short sentence about what limits the estimate (hidden oils, sauces, portion depth), or empty"}
Rules: list every distinct food visible, including drinks and sauces. Estimate grams as served from plate size and depth; typical plates are 25-27 cm. Use standard per-100 g values for the cooked food as it appears. If nothing edible is visible, return {"items":[],"note":"No food recognised."}.`;

const num = (v: unknown, lo: number, hi: number) => { const n = Number(v); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : null; };

/** Parse the model's JSON, tolerating code fences and junk around it. */
export function parseScan(text: string): { items: Omit<ScanItem, "slug" | "source">[]; note: string } | null {
  const m = /\{[\s\S]*\}/.exec(text);
  if (!m) return null;
  let j: any;
  try { j = JSON.parse(m[0]); } catch { return null; }
  if (!Array.isArray(j.items)) return null;
  const items = j.items.slice(0, 20).map((it: any) => {
    const name = String(it?.name ?? "").trim().toLowerCase().slice(0, 60);
    const grams = num(it?.grams, 1, 3000), kcal = num(it?.kcal_per_100g, 0, 950);
    if (!name || grams == null || kcal == null) return null;
    return { name, grams: Math.round(grams), confidence: num(it?.confidence, 0, 1) ?? 0.5, per100g: { kcal, protein: num(it?.protein_per_100g, 0, 100) ?? 0, fat: num(it?.fat_per_100g, 0, 100) ?? 0, carbs: num(it?.carbs_per_100g, 0, 100) ?? 0 } };
  }).filter(Boolean);
  return { items, note: String(j.note ?? "").slice(0, 200) };
}

/** Replace the model's numbers with USDA's where a food matches. */
export function priceItems(items: Omit<ScanItem, "slug" | "source">[], foods: Food[]): ScanItem[] {
  return items.map((it) => {
    const f = matchFood(it.name, foods);
    if (!f) return { ...it, slug: null, source: "model" };
    const n = f.per100g;
    return { ...it, name: f.name.toLowerCase(), slug: f.slug, source: "usda", per100g: { kcal: n.kcal ?? it.per100g.kcal, protein: n.protein ?? it.per100g.protein, fat: n.fat ?? it.per100g.fat, carbs: n.carbs ?? it.per100g.carbs, fiber: n.fiber, sugar: n.sugar, sodium: n.sodium } };
  });
}

export function totals(items: ScanItem[]): Nutrients {
  const t: Nutrients = { kcal: 0, protein: 0, fat: 0, carbs: 0 };
  for (const it of items) for (const k of ["kcal", "protein", "fat", "carbs", "fiber", "sugar", "sodium"] as const) {
    const v = it.per100g[k]; if (v == null) continue;
    t[k] = Math.round(((t[k] ?? 0) + (v * it.grams) / 100) * 10) / 10;
  }
  return t;
}

export class Scanner {
  private dir: string;
  constructor(dataDir: string, private key: string, private foodsFn: () => Food[], private log: { warn: (o: any, m?: string) => void }) {
    this.dir = join(dataDir, "scans");
    mkdirSync(this.dir, { recursive: true });
  }
  get enabled() { return !!this.key; }

  /** Shrink and normalise any uploaded image to a 1024 px JPEG. */
  async normalise(input: Buffer): Promise<Buffer> {
    return sharp(input, { failOn: "none" }).rotate().resize(1024, 1024, { fit: "inside", withoutEnlargement: true }).jpeg({ quality: 82 }).toBuffer();
  }

  async analyse(jpeg: Buffer, fetchImpl: typeof fetch = fetch): Promise<{ items: ScanItem[]; note: string }> {
    if (!this.key) {
      // Demo: a plausible plate so the UI can be developed without a key
      return { items: priceItems([{ name: "chicken breast", grams: 150, confidence: 0.8, per100g: { kcal: 165, protein: 31, fat: 3.6, carbs: 0 } }, { name: "white rice", grams: 180, confidence: 0.7, per100g: { kcal: 130, protein: 2.7, fat: 0.3, carbs: 28 } }, { name: "broccoli", grams: 90, confidence: 0.8, per100g: { kcal: 34, protein: 2.8, fat: 0.4, carbs: 6.6 } }], this.foodsFn()), note: "Demo result: no vision key configured." };
    }
    const r = await fetchImpl("https://api.anthropic.com/v1/messages", {
      method: "POST", headers: { "content-type": "application/json", "x-api-key": this.key, "anthropic-version": "2023-06-01" },
      body: JSON.stringify({ model: SCAN_MODEL, max_tokens: 1200, system: SYSTEM, messages: [{ role: "user", content: [{ type: "image", source: { type: "base64", media_type: "image/jpeg", data: jpeg.toString("base64") } }, { type: "text", text: "Estimate this meal." }] }] }),
      signal: AbortSignal.timeout(60_000),
    });
    if (!r.ok) { const t = await r.text().catch(() => ""); throw new Error(`vision ${r.status} ${t.slice(0, 120)}`); }
    const j = (await r.json()) as { content?: { type: string; text?: string }[] };
    const text = (j.content ?? []).filter((c) => c.type === "text").map((c) => c.text ?? "").join("\n");
    const parsed = parseScan(text);
    if (!parsed) throw new Error("vision reply not parseable");
    return { items: priceItems(parsed.items, this.foodsFn()), note: parsed.note };
  }

  /** Store the result and photo under the user; returns the stored record. */
  save(userId: string, jpeg: Buffer, items: ScanItem[], note: string): ScanResult {
    const id = randomBytes(8).toString("hex");
    const udir = join(this.dir, userId);
    mkdirSync(udir, { recursive: true });
    writeFileSync(join(udir, `${id}.jpg`), jpeg);
    const rec: ScanResult = { id, createdAt: Date.now(), items, totals: totals(items), note, model: this.key ? SCAN_MODEL : "demo", image: `/api/v1/scan/${id}/photo` };
    const list = this.list(userId);
    list.unshift(rec);
    const p = join(udir, "index.json");
    writeFileSync(p + ".tmp", JSON.stringify(list.slice(0, 500))); renameSync(p + ".tmp", p);
    return rec;
  }
  list(userId: string): ScanResult[] {
    const p = join(this.dir, userId, "index.json");
    try { return existsSync(p) ? (JSON.parse(readFileSync(p, "utf8")) as ScanResult[]) : []; } catch { return []; }
  }
  update(userId: string, id: string, items: ScanItem[]): ScanResult | null {
    const list = this.list(userId);
    const rec = list.find((r) => r.id === id);
    if (!rec) return null;
    rec.items = items; rec.totals = totals(items);
    const p = join(this.dir, userId, "index.json");
    writeFileSync(p + ".tmp", JSON.stringify(list)); renameSync(p + ".tmp", p);
    return rec;
  }
  photo(userId: string, id: string): Buffer | null {
    if (!/^[a-f0-9]{16}$/.test(id)) return null;
    const p = join(this.dir, userId, `${id}.jpg`);
    return existsSync(p) ? readFileSync(p) : null;
  }
}
