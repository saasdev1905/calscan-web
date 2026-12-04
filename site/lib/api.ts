/**
 * Server-side data access. The site never calls USDA, Open Food Facts or any
 * other source itself; it only reads the CalScan API, exactly like the apps do.
 */
export const INTERNAL_API = process.env.INTERNAL_API ?? "http://127.0.0.1:8788";
export const SITE_URL = process.env.SITE_URL ?? "https://calscanai.app";
export const APP_STORE_URL = "https://apps.apple.com/app/calscan-calorie-counter/id6798120841";
export const PLAY_STORE_URL = "https://play.google.com/store/apps/details?id=com.calscanai.app";

export type NutrientKey =
  | "kcal" | "protein" | "fat" | "satFat" | "monoFat" | "polyFat" | "transFat" | "cholesterol"
  | "carbs" | "fiber" | "sugar" | "addedSugar" | "sodium" | "potassium" | "calcium" | "iron"
  | "magnesium" | "phosphorus" | "zinc" | "vitA" | "vitC" | "vitD" | "vitE" | "vitK" | "vitB6" | "vitB12" | "folate" | "water" | "caffeine" | "alcohol";
export type Nutrients = Partial<Record<NutrientKey, number>>;
export interface NutrientDef { key: NutrientKey; name: string; unit: "kcal" | "g" | "mg" | "µg"; dv?: number; group: "energy" | "macro" | "fat" | "carb" | "mineral" | "vitamin" | "other" }
export interface Portion { label: string; grams: number }
export interface Sector { id: string; name: string; blurb: string; count?: number }
export interface Food { slug: string; name: string; sector: string; aliases: string[]; fdcId: number | null; source: string; sourceName?: string; per100g: Nutrients; portions: Portion[]; quality: number; rank: number; image?: string; updatedAt: string }
export interface FoodLite { slug: string; name: string; sector: string; kcal: number | null; protein: number | null; fat: number | null; carbs: number | null; fiber: number | null; sugar: number | null; rank: number; image?: string }
export interface Product { barcode: string; slug: string; name: string; brand: string | null; quantity: string | null; per100g: Nutrients; serving: Portion | null; ingredients: string | null; nutriScore: string | null; novaGroup: number | null; image?: string; categories: string[]; countries: string[]; quality: number; source: string; updatedAt: string; popularity: number }
export interface RecipeLite { id: string; slug: string; name: string; category: string; area: string; image?: string; tags: string[]; source: string; sourceUrl?: string; nutrition?: { perServing: Nutrients; servings: number; matched: number; of: number } | null; updatedAt: string; ingredientCount?: number }
export interface Recipe extends RecipeLite { ingredients: { name: string; measure: string }[]; steps: string[]; videoUrl?: string }
export interface RestaurantItem { slug: string; name: string; category: string; serving: string; nutrients: Nutrients }
export interface Restaurant { slug: string; name: string; country: string; source: string; sourceUrl?: string; updatedAt: string; items: RestaurantItem[] }
export interface SearchHit { kind: "food" | "product" | "recipe" | "restaurant"; id: string; name: string; sub: string; href: string; kcal: number | null; image?: string }
export interface Meta { updatedAt: string | null; source: string; stale: boolean }

/**
 * null only means "does not exist" (404). Network errors and 5xx throw, so
 * Next.js keeps serving the last good cached page instead of caching an
 * empty page or a false 404 while the API restarts.
 */
async function get<T>(path: string, revalidate = 600): Promise<T | null> {
  const r = await fetch(`${INTERNAL_API}${path}`, { next: { revalidate } });
  if (r.status === 404) return null;
  if (!r.ok) throw new Error(`API ${r.status} for ${path}`);
  return (await r.json()) as T;
}

/** For page chrome (menu blocks): never take a page down over it. */
export async function soft<T>(p: Promise<T>): Promise<T | null> {
  try { return await p; } catch { return null; }
}

/** JSON-LD inside <script>: escape "<" so data can never close the tag. */
export const ldJson = (o: unknown) => JSON.stringify(o).replace(/</g, "\\u003c");

export const getNutrientDefs = () => get<{ data: NutrientDef[] }>("/v1/nutrients", 86400);
export const getFoods = (sector?: string) => get<{ data: FoodLite[]; meta: Meta; total: number }>(`/v1/foods?limit=1000${sector ? `&sector=${encodeURIComponent(sector)}` : ""}`, 600);
export const getFood = (slug: string) => get<{ data: Food; brief: string | null; related: FoodLite[]; sector: Sector | null; meta: Meta }>(`/v1/foods/${encodeURIComponent(slug)}`, 600);
export const getCompare = (a: string, b: string) => get<{ data: { a: Food; b: Food } }>(`/v1/compare/${encodeURIComponent(a)}/${encodeURIComponent(b)}`, 600);
export const getSectors = () => get<{ data: Sector[] }>("/v1/sectors", 600);
export const getSector = (id: string) => get<{ data: { sector: Sector; foods: Food[] } }>(`/v1/sectors/${encodeURIComponent(id)}`, 600);
export const getTrending = () => get<{ data: FoodLite[] }>("/v1/trending", 300);
export const getProduct = (barcode: string) => get<{ data: Product }>(`/v1/products/${encodeURIComponent(barcode)}`, 3600);
export const getProductSearch = (q: string) => get<{ data: Product[] }>(`/v1/products?q=${encodeURIComponent(q)}`, 3600);
export const getPopularProducts = () => get<{ data: Product[] }>("/v1/products/popular", 1800);
export const getProductIndex = () => get<{ data: string[] }>("/v1/products-index", 3600);
export const getRecipes = (q = "") => get<{ data: RecipeLite[]; total: number }>(`/v1/recipes${q}`, 600);
export const getRecipe = (slug: string) => get<{ data: Recipe; related: RecipeLite[] }>(`/v1/recipes/${encodeURIComponent(slug)}`, 600);
export const getRestaurants = () => get<{ data: (Omit<Restaurant, "items"> & { items: number })[] }>("/v1/restaurants", 3600);
export const getRestaurant = (slug: string) => get<{ data: Restaurant }>(`/v1/restaurants/${encodeURIComponent(slug)}`, 3600);

/** Barcode is the last run of digits in a product slug. */
export const barcodeOf = (slug: string) => /(\d{6,14})$/.exec(slug)?.[1] ?? null;
