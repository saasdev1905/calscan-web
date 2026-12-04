import { fetchJson, sleep } from "../lib/http.js";
import type { Recipe, RecipeIngredient } from "../lib/types.js";

/**
 * TheMealDB: free recipe database (name, category, area, ingredients, steps,
 * photo). Small (a few hundred meals) but good quality, and free forever at
 * the public endpoint. Replaceable by Spoonacular in layers.json.
 */
/** TheMealDB mixes countries and demonyms ("Argentina", "Dutch"); pages use one style: the cuisine. */
const CUISINE: Record<string, string> = { Argentina: "Argentinian", Netherlands: "Dutch", Norway: "Norwegian", "Saudi Arabian": "Saudi", Slovakia: "Slovak", Uruguay: "Uruguayan", Venezuela: "Venezuelan", Ukrainian: "Ukrainian", India: "Indian", France: "French", Canada: "Canadian", Spain: "Spanish", Portugal: "Portuguese", Poland: "Polish", Croatia: "Croatian", Egypt: "Egyptian", Kenya: "Kenyan", Malaysia: "Malaysian", Morocco: "Moroccan", Philippines: "Filipino", Russia: "Russian", Syria: "Syrian", Tunisia: "Tunisian", Algeria: "Algerian", Jamaica: "Jamaican", Thailand: "Thai", Vietnam: "Vietnamese", Japan: "Japanese", China: "Chinese", Greece: "Greek", Italy: "Italian", Mexico: "Mexican", Ireland: "Irish", Turkey: "Turkish", Australia: "Australian", Britain: "British", Unknown: "Unknown" };
export const cuisineName = (a?: string) => { const s = (a ?? "Unknown").trim(); return CUISINE[s] ?? s; };
export const decodeEntities = (s: string) => s.replace(/&amp;/g, "&").replace(/&#39;|&apos;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&nbsp;/g, " ");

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
    id: m.idMeal, slug: recipeSlug(m.strMeal, m.idMeal), name: decodeEntities(m.strMeal.trim()), category: m.strCategory ?? "Other", area: cuisineName(m.strArea),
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
