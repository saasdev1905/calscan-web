import { fetchJson } from "../lib/http.js";
import type { Nutrients, NutrientKey, Portion } from "../lib/types.js";

/**
 * USDA FoodData Central (free). We only read Foundation and SR Legacy foods:
 * laboratory-analysed whole foods, the most trusted public nutrient data.
 * https://fdc.nal.usda.gov/api-guide.html
 */
const BASE = "https://api.nal.usda.gov/fdc/v1";

/** USDA nutrient numbers -> our keys. Energy: 208 (SR Legacy) or 957 (Foundation, Atwater general). */
const MAP: Record<string, NutrientKey> = {
  "208": "kcal", "957": "kcal", "203": "protein", "204": "fat", "205": "carbs", "291": "fiber", "269": "sugar", "539": "addedSugar",
  "606": "satFat", "645": "monoFat", "646": "polyFat", "605": "transFat", "601": "cholesterol", "307": "sodium", "306": "potassium",
  "301": "calcium", "303": "iron", "304": "magnesium", "305": "phosphorus", "309": "zinc", "320": "vitA", "401": "vitC", "328": "vitD",
  "323": "vitE", "430": "vitK", "415": "vitB6", "418": "vitB12", "417": "folate", "255": "water", "262": "caffeine", "221": "alcohol",
};

export interface UsdaHit { fdcId: number; description: string; dataType: string }

/** USDA search parses Lucene-style operators; quotes, slashes, percent signs and colons in a description make it 400. */
export const searchable = (q: string) => q.replace(/["/%:()[\]{}^~*?!\\]/g, " ").replace(/\s+/g, " ").trim();
const canon = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

export async function usdaSearch(key: string, query: string, dataTypes: string[], pageSize = 10): Promise<UsdaHit[]> {
  query = searchable(query);
  const r = await fetchJson<{ foods?: { fdcId: number; description: string; dataType: string }[] }>(`${BASE}/foods/search?api_key=${encodeURIComponent(key)}`, {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ query, dataType: dataTypes, pageSize }),
  });
  return (r.foods ?? []).map((f) => ({ fdcId: f.fdcId, description: f.description, dataType: f.dataType }));
}

/**
 * Pick the search hit that matches a curated query best: exact description first,
 * then the Foundation entry, then the first hit. Descriptions are USDA's own
 * ("Bananas, raw"), so an exact match means we pinned the right food.
 */
export function pickHit(query: string, hits: UsdaHit[]): UsdaHit | null {
  if (!hits.length) return null;
  const q = canon(query), head = canon(query.split(",")[0]);
  return hits.find((h) => canon(h.description) === q)
    ?? hits.find((h) => h.dataType === "Foundation" && canon(h.description).startsWith(head))
    ?? hits.find((h) => canon(h.description).startsWith(head))
    ?? hits[0];
}

interface UsdaFood {
  fdcId: number; description: string; dataType: string;
  foodNutrients?: { nutrient?: { number?: string; unitName?: string }; amount?: number; number?: string; unitName?: string; value?: number }[];
  foodPortions?: { amount?: number; gramWeight?: number; modifier?: string; portionDescription?: string; measureUnit?: { name?: string } }[];
}

export async function usdaFood(key: string, fdcId: number): Promise<{ per100g: Nutrients; portions: Portion[]; description: string; dataType: string }> {
  const f = await fetchJson<UsdaFood>(`${BASE}/food/${fdcId}?api_key=${encodeURIComponent(key)}`);
  return { per100g: mapNutrients(f), portions: mapPortions(f), description: f.description, dataType: f.dataType };
}

export function mapNutrients(f: UsdaFood): Nutrients {
  const out: Nutrients = {};
  for (const n of f.foodNutrients ?? []) {
    const num = n.nutrient?.number ?? n.number;
    const amount = n.amount ?? n.value;
    if (!num || amount == null) continue;
    const k = MAP[num];
    if (!k) continue;
    // Foundation foods list both 208 and 957; prefer 957 (Atwater general) when present, else keep the first seen
    if (k === "kcal" && out.kcal != null && num !== "957") continue;
    let v = amount;
    const unit = (n.nutrient?.unitName ?? n.unitName ?? "").toUpperCase();
    if (unit === "KJ") v = v / 4.184;
    if (k === "vitD" && unit === "IU") v = v * 0.025;
    if (k === "vitA" && unit === "IU") v = v * 0.3;
    out[k] = Math.round(v * 1000) / 1000;
  }
  return out;
}

/** USDA portions ("1 cup, sliced" 150 g). Keep sensible ones, drop oddities and duplicates. */
export function mapPortions(f: UsdaFood): Portion[] {
  const seen = new Set<string>();
  const out: Portion[] = [];
  for (const p of f.foodPortions ?? []) {
    const g = p.gramWeight;
    if (!g || g <= 0 || g > 2000) continue;
    const unit = p.measureUnit?.name && p.measureUnit.name !== "undetermined" ? p.measureUnit.name : "";
    const desc = (p.portionDescription && p.portionDescription !== "Quantity not specified" ? p.portionDescription : "") || [p.amount && p.amount !== 1 ? p.amount : "", unit, p.modifier].filter(Boolean).join(" ").trim();
    if (!desc) continue;
    const label = desc.replace(/\s+/g, " ").toLowerCase();
    const k = `${label}|${Math.round(g)}`;
    if (seen.has(k)) continue;
    seen.add(k);
    out.push({ label, grams: Math.round(g * 10) / 10 });
    if (out.length >= 8) break;
  }
  return out;
}

/** How complete the record is: share of the nutrients we show that have a value. */
export function qualityScore(n: Nutrients, total = 30): number {
  const have = Object.values(n).filter((v) => v != null).length;
  const core = (["kcal", "protein", "fat", "carbs"] as const).every((k) => n[k] != null);
  return core ? Math.min(100, Math.round((have / total) * 100 + 20)) : Math.round((have / total) * 50);
}
