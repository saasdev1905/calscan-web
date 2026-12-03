import type { Food, Nutrients, NutrientKey, Recipe } from "./types.js";

/**
 * Estimate a recipe's nutrition from its ingredient lines by matching each
 * line to one of our tier-1 foods and converting its measure to grams.
 * Honest by design: the estimate is only published when at least 70% of
 * the ingredients (by count) could be matched, and the page shows "x of y
 * ingredients matched".
 */
const UNITS: Record<string, number> = {
  g: 1, gram: 1, grams: 1, kg: 1000, oz: 28.35, ounce: 28.35, ounces: 28.35, lb: 453.6, lbs: 453.6, pound: 453.6, pounds: 453.6,
  ml: 1, l: 1000, cup: 240, cups: 240, tbsp: 15, tbs: 15, tablespoon: 15, tablespoons: 15, tsp: 5, teaspoon: 5, teaspoons: 5,
};
const FRACTIONS: Record<string, number> = { "½": 0.5, "¼": 0.25, "¾": 0.75, "⅓": 1 / 3, "⅔": 2 / 3, "1/2": 0.5, "1/4": 0.25, "3/4": 0.75, "1/3": 1 / 3, "2/3": 2 / 3, "1/8": 0.125 };

export function parseMeasure(m: string): { qty: number; unit: string | null } {
  let s = m.toLowerCase().replace(/\(.*?\)/g, " ").replace(/(\d)([a-z])/g, "$1 $2").trim();
  for (const [f, v] of Object.entries(FRACTIONS)) s = s.replace(f, ` ${v} `);
  const nums = s.match(/\d+(\.\d+)?/g)?.map(Number) ?? [];
  const qty = nums.length === 2 && nums[1] < 1 ? nums[0] + nums[1] : nums[0] ?? 1;
  const unit = Object.keys(UNITS).find((u) => new RegExp(`\\b${u}\\b`).test(s)) ?? null;
  return { qty: Number.isFinite(qty) && qty > 0 ? qty : 1, unit };
}

const norm = (s: string) => s.toLowerCase().replace(/[^a-z ]/g, " ").replace(/\s+/g, " ").trim();

/** Find our food for an ingredient line ("chicken breasts" -> chicken-breast). */
export function matchFood(ingredient: string, foods: Food[]): Food | null {
  const q = norm(ingredient);
  if (!q) return null;
  let best: { f: Food; score: number } | null = null;
  for (const f of foods) {
    const names = [f.name, ...f.aliases].map(norm);
    for (const n of names) {
      let score = 0;
      if (n === q) score = 100;
      else if (q === n + "s" || q + "s" === n) score = 95;
      else if (q.includes(n) && n.split(" ").length >= 1 && n.length >= 4) score = 60 + n.length;
      else if (n.includes(q) && q.length >= 4) score = 50 + q.length;
      if (score && (!best || score > best.score)) best = { f, score };
    }
  }
  return best && best.score >= 55 ? best.f : null;
}

export function gramsFor(measure: string, food: Food): number | null {
  const { qty, unit } = parseMeasure(measure);
  if (unit) return qty * UNITS[unit];
  // "2" with no unit: use the food's first piece-like portion (1 medium, 1 clove, 1 large)
  const piece = food.portions.find((p) => /^(1 |one )/.test(p.label) && !/cup|tbsp|tsp|oz/.test(p.label)) ?? food.portions[0];
  return piece ? qty * piece.grams : null;
}

const KEYS: NutrientKey[] = ["kcal", "protein", "fat", "carbs", "fiber", "sugar", "satFat", "sodium"];

export function estimateRecipe(r: Recipe, foods: Food[], servings = 4): Recipe["nutrition"] {
  const total: Nutrients = {};
  let matched = 0;
  for (const ing of r.ingredients) {
    const f = matchFood(ing.name, foods);
    if (!f) continue;
    const g = gramsFor(ing.measure, f);
    if (g == null || g > 5000) continue;
    matched++;
    for (const k of KEYS) { const v = f.per100g[k]; if (v != null) total[k] = (total[k] ?? 0) + (v * g) / 100; }
  }
  const of = r.ingredients.length;
  if (!of || matched / of < 0.7 || !total.kcal) return null;
  const perServing: Nutrients = {};
  for (const k of KEYS) if (total[k] != null) perServing[k] = Math.round(((total[k] as number) / servings) * 10) / 10;
  return { perServing, servings, matched, of };
}
