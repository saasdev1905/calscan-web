import { fetchJson } from "../lib/http.js";
import type { Nutrients, Product } from "../lib/types.js";
import { qualityScore } from "./usda.js";

/**
 * Open Food Facts (free, open database of packaged products, 3M+ barcodes).
 * We only make a page for a product that is complete: photo, nutrition table,
 * recently edited and actually scanned by people. Everything else is skipped,
 * so the site never carries a thin page.
 * https://openfoodfacts.github.io/openfoodfacts-server/api/
 */
const BASE = "https://world.openfoodfacts.org";
const UA = "CalScan/1.0 (https://calscanai.app; hello@calscanai.app)";

const FIELDS = "code,product_name,product_name_en,brands,quantity,serving_size,serving_quantity,nutriments,ingredients_text_en,ingredients_text,nutriscore_grade,nova_group,image_front_url,image_front_small_url,categories_tags,countries_tags,last_modified_t,scans_n,unique_scans_n,completeness";

interface OffProduct {
  code: string; product_name?: string; product_name_en?: string; brands?: string; quantity?: string; serving_size?: string; serving_quantity?: number | string;
  nutriments?: Record<string, number | string>; ingredients_text_en?: string; ingredients_text?: string; nutriscore_grade?: string; nova_group?: number;
  image_front_url?: string; image_front_small_url?: string; categories_tags?: string[]; countries_tags?: string[]; last_modified_t?: number; scans_n?: number; unique_scans_n?: number;
}

export interface OffRules { minNutrients: number; minScans: number; maxAgeDays: number }

export async function offProduct(barcode: string): Promise<OffProduct | null> {
  const r = await fetchJson<{ status: number; product?: OffProduct }>(`${BASE}/api/v2/product/${encodeURIComponent(barcode)}.json?fields=${FIELDS}`, { headers: { "user-agent": UA } });
  return r.status === 1 && r.product ? r.product : null;
}

export async function offSearch(q: string, page = 1): Promise<OffProduct[]> {
  const u = `${BASE}/cgi/search.pl?search_terms=${encodeURIComponent(q)}&search_simple=1&action=process&json=1&page_size=24&page=${page}&fields=${FIELDS}&sort_by=unique_scans_n`;
  const r = await fetchJson<{ products?: OffProduct[] }>(u, { headers: { "user-agent": UA } });
  return r.products ?? [];
}

const num = (v: unknown): number | undefined => { const n = typeof v === "string" ? parseFloat(v) : (v as number); return Number.isFinite(n) ? Math.round(n * 1000) / 1000 : undefined; };

export function offNutrients(n: Record<string, number | string> = {}): Nutrients {
  const g = (k: string) => num(n[`${k}_100g`]);
  const out: Nutrients = {
    kcal: g("energy-kcal") ?? (g("energy") != null ? Math.round((g("energy") as number) / 4.184) : undefined),
    protein: g("proteins"), fat: g("fat"), satFat: g("saturated-fat"), monoFat: g("monounsaturated-fat"), polyFat: g("polyunsaturated-fat"), transFat: g("trans-fat"),
    cholesterol: g("cholesterol") != null ? (g("cholesterol") as number) * 1000 : undefined,
    carbs: g("carbohydrates"), fiber: g("fiber"), sugar: g("sugars"), addedSugar: g("added-sugars"),
    sodium: g("sodium") != null ? (g("sodium") as number) * 1000 : (g("salt") != null ? (g("salt") as number) * 400 : undefined),
    potassium: g("potassium") != null ? (g("potassium") as number) * 1000 : undefined,
    calcium: g("calcium") != null ? (g("calcium") as number) * 1000 : undefined,
    iron: g("iron") != null ? (g("iron") as number) * 1000 : undefined,
    magnesium: g("magnesium") != null ? (g("magnesium") as number) * 1000 : undefined,
    vitC: g("vitamin-c") != null ? (g("vitamin-c") as number) * 1000 : undefined,
    vitA: g("vitamin-a") != null ? (g("vitamin-a") as number) * 1e6 : undefined,
    vitD: g("vitamin-d") != null ? (g("vitamin-d") as number) * 1e6 : undefined,
    caffeine: g("caffeine") != null ? (g("caffeine") as number) * 1000 : undefined,
    alcohol: g("alcohol"),
  };
  for (const k of Object.keys(out) as (keyof Nutrients)[]) if (out[k] == null) delete out[k];
  return out;
}

export const productSlug = (name: string, brand: string | null, code: string) =>
  `${[brand, name].filter(Boolean).join(" ").toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 70).replace(/-+$/, "") || "product"}-${code}`;

/** null when the product fails our quality rules (no page for it). */
export function toProduct(p: OffProduct, rules: OffRules, now = Date.now()): Product | null {
  const name = (p.product_name_en || p.product_name || "").trim();
  if (!name || name.length < 3) return null;
  if (!p.image_front_url) return null;
  const per100g = offNutrients(p.nutriments);
  const have = Object.keys(per100g).length;
  if (per100g.kcal == null || have < rules.minNutrients) return null;
  const scans = p.unique_scans_n ?? p.scans_n ?? 0;
  if (scans < rules.minScans) return null;
  if (p.last_modified_t && now - p.last_modified_t * 1000 > rules.maxAgeDays * 86_400_000) return null;
  const brand = (p.brands ?? "").split(",")[0].trim() || null;
  const sq = num(p.serving_quantity);
  return {
    barcode: p.code, slug: productSlug(name, brand, p.code), name, brand, quantity: p.quantity?.trim() || null,
    per100g, serving: sq && sq > 0 ? { label: p.serving_size?.trim() || `1 serving (${sq} g)`, grams: sq } : null,
    ingredients: (p.ingredients_text_en || p.ingredients_text || "").trim() || null,
    nutriScore: p.nutriscore_grade && /^[a-e]$/.test(p.nutriscore_grade) ? p.nutriscore_grade.toUpperCase() : null,
    novaGroup: p.nova_group && p.nova_group >= 1 && p.nova_group <= 4 ? p.nova_group : null,
    image: p.image_front_url, categories: (p.categories_tags ?? []).map((t) => t.replace(/^en:/, "")).slice(0, 8),
    countries: (p.countries_tags ?? []).map((t) => t.replace(/^en:/, "")).slice(0, 6),
    quality: qualityScore(per100g, 20), source: "openfoodfacts", updatedAt: new Date(now).toISOString(), popularity: scans,
  };
}
