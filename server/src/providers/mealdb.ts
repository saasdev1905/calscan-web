import { fetchJson, sleep } from "../lib/http.js";
import type { Recipe, RecipeIngredient } from "../lib/types.js";

/**
 * TheMealDB: free recipe database (name, category, area, ingredients, steps,
 * photo). Small (a few hundred meals) but good quality, and free forever at
 * the public endpoint. Replaceable by Spoonacular in layers.json.
 */
const BASE = "https://www.themealdb.com/api/json/v1/1";

interface Meal { idMeal: string; strMeal: string; strCategory?: string; strArea?: string; strInstructions?: string; strMealThumb?: string; strTags?: string; strYoutube?: string; strSource?: string; [k: string]: string | undefined }

export const recipeSlug = (name: string, id: string) =>
  `${name.toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 70).replace(/-+$/, "") || "recipe"}-${id}`;

export function toRecipe(m: Meal, now = Date.now()): Recipe {
  const ingredients: RecipeIngredient[] = [];
  for (let i = 1; i <= 20; i++) {
    const name = (m[`strIngredient${i}`] ?? "").trim(), measure = (m[`strMeasure${i}`] ?? "").trim();
    if (name) ingredients.push({ name, measure });
  }
  const steps = (m.strInstructions ?? "").split(/\r?\n+/).map((s) => s.replace(/^\s*(step\s*\d+[:.)]?|\d+[.)])\s*/i, "").trim()).filter((s) => s.length > 3);
  return {
    id: m.idMeal, slug: recipeSlug(m.strMeal, m.idMeal), name: m.strMeal.trim(), category: m.strCategory ?? "Other", area: m.strArea ?? "Unknown",
    image: m.strMealThumb, tags: (m.strTags ?? "").split(",").map((t) => t.trim()).filter(Boolean),
    ingredients, steps, source: "TheMealDB", sourceUrl: m.strSource || undefined, videoUrl: m.strYoutube || undefined,
    nutrition: null, updatedAt: new Date(now).toISOString(),
  };
}

/** The whole catalogue: one call per first letter (26 calls), paced. */
export async function mealdbAll(pauseMs = 400): Promise<Recipe[]> {
  const out = new Map<string, Recipe>();
  for (const ch of "abcdefghijklmnopqrstuvwxyz") {
    const r = await fetchJson<{ meals: Meal[] | null }>(`${BASE}/search.php?f=${ch}`);
    for (const m of r.meals ?? []) out.set(m.idMeal, toRecipe(m));
    await sleep(pauseMs);
  }
  return [...out.values()];
}
