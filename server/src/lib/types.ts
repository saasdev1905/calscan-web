/**
 * Shapes every client reads (site and apps). Nutrient values are per 100 g
 * unless a portion is applied on the client.
 */

/** Nutrients we show. Keys are our own; providers map into them. */
export type NutrientKey =
  | "kcal" | "protein" | "fat" | "satFat" | "monoFat" | "polyFat" | "transFat" | "cholesterol"
  | "carbs" | "fiber" | "sugar" | "addedSugar" | "sodium" | "potassium" | "calcium" | "iron"
  | "magnesium" | "phosphorus" | "zinc" | "vitA" | "vitC" | "vitD" | "vitE" | "vitK" | "vitB6" | "vitB12" | "folate" | "water" | "caffeine" | "alcohol";

export interface NutrientDef { key: NutrientKey; name: string; unit: "kcal" | "g" | "mg" | "µg"; dv?: number; group: "energy" | "macro" | "fat" | "carb" | "mineral" | "vitamin" | "other" }

export const NUTRIENTS: NutrientDef[] = [
  { key: "kcal", name: "Calories", unit: "kcal", dv: 2000, group: "energy" },
  { key: "protein", name: "Protein", unit: "g", dv: 50, group: "macro" },
  { key: "fat", name: "Total fat", unit: "g", dv: 78, group: "macro" },
  { key: "carbs", name: "Carbohydrates", unit: "g", dv: 275, group: "macro" },
  { key: "fiber", name: "Fiber", unit: "g", dv: 28, group: "carb" },
  { key: "sugar", name: "Sugars", unit: "g", group: "carb" },
  { key: "addedSugar", name: "Added sugars", unit: "g", dv: 50, group: "carb" },
  { key: "satFat", name: "Saturated fat", unit: "g", dv: 20, group: "fat" },
  { key: "monoFat", name: "Monounsaturated fat", unit: "g", group: "fat" },
  { key: "polyFat", name: "Polyunsaturated fat", unit: "g", group: "fat" },
  { key: "transFat", name: "Trans fat", unit: "g", group: "fat" },
  { key: "cholesterol", name: "Cholesterol", unit: "mg", dv: 300, group: "fat" },
  { key: "sodium", name: "Sodium", unit: "mg", dv: 2300, group: "mineral" },
  { key: "potassium", name: "Potassium", unit: "mg", dv: 4700, group: "mineral" },
  { key: "calcium", name: "Calcium", unit: "mg", dv: 1300, group: "mineral" },
  { key: "iron", name: "Iron", unit: "mg", dv: 18, group: "mineral" },
  { key: "magnesium", name: "Magnesium", unit: "mg", dv: 420, group: "mineral" },
  { key: "phosphorus", name: "Phosphorus", unit: "mg", dv: 1250, group: "mineral" },
  { key: "zinc", name: "Zinc", unit: "mg", dv: 11, group: "mineral" },
  { key: "vitA", name: "Vitamin A", unit: "µg", dv: 900, group: "vitamin" },
  { key: "vitC", name: "Vitamin C", unit: "mg", dv: 90, group: "vitamin" },
  { key: "vitD", name: "Vitamin D", unit: "µg", dv: 20, group: "vitamin" },
  { key: "vitE", name: "Vitamin E", unit: "mg", dv: 15, group: "vitamin" },
  { key: "vitK", name: "Vitamin K", unit: "µg", dv: 120, group: "vitamin" },
  { key: "vitB6", name: "Vitamin B6", unit: "mg", dv: 1.7, group: "vitamin" },
  { key: "vitB12", name: "Vitamin B12", unit: "µg", dv: 2.4, group: "vitamin" },
  { key: "folate", name: "Folate", unit: "µg", dv: 400, group: "vitamin" },
  { key: "water", name: "Water", unit: "g", group: "other" },
  { key: "caffeine", name: "Caffeine", unit: "mg", group: "other" },
  { key: "alcohol", name: "Alcohol", unit: "g", group: "other" },
];

export type Nutrients = Partial<Record<NutrientKey, number>>;

/** A serving option: "1 medium (118 g)". */
export interface Portion { label: string; grams: number }

export type SectorId = "fruits" | "vegetables" | "meat" | "poultry" | "seafood" | "dairy" | "eggs" | "grains" | "legumes" | "nuts-seeds" | "fats-oils" | "sweets" | "drinks" | "fast-food" | "snacks" | "prepared";

export interface Sector { id: SectorId; name: string; blurb: string; count?: number }

/** A whole food (tier 1): one page each, curated list in config/foods.json. */
export interface Food {
  slug: string; name: string; sector: SectorId; aliases: string[];
  /** USDA FoodData Central id and description the numbers came from */
  fdcId: number | null; source: string; sourceName?: string;
  per100g: Nutrients; portions: Portion[];
  /** Data quality score 0-100 (how many nutrients are present). Pages need >= 60. */
  quality: number;
  /** Popularity hint for ordering and sitemap tiers (1 = most searched). */
  rank: number;
  image?: string;
  updatedAt: string;
}

export interface FoodLite { slug: string; name: string; sector: SectorId; kcal: number | null; protein: number | null; fat: number | null; carbs: number | null; fiber: number | null; sugar: number | null; rank: number; image?: string }

/** A packaged product (tier 3): Open Food Facts, only when complete. */
export interface Product {
  barcode: string; slug: string; name: string; brand: string | null; quantity: string | null;
  per100g: Nutrients; serving: Portion | null; ingredients: string | null; nutriScore: string | null; novaGroup: number | null;
  image?: string; categories: string[]; countries: string[]; quality: number; source: "openfoodfacts"; updatedAt: string; popularity: number;
}

export interface RecipeIngredient { name: string; measure: string }
export interface Recipe {
  id: string; slug: string; name: string; category: string; area: string; image?: string; tags: string[];
  ingredients: RecipeIngredient[]; steps: string[]; source: string; sourceUrl?: string; videoUrl?: string;
  /** Estimated per serving from matched ingredients, when we could match enough of them. */
  nutrition?: { perServing: Nutrients; servings: number; matched: number; of: number } | null;
  updatedAt: string;
}

export interface RestaurantItem { slug: string; name: string; category: string; serving: string; nutrients: Nutrients }
export interface Restaurant { slug: string; name: string; country: string; source: string; sourceUrl?: string; updatedAt: string; items: RestaurantItem[] }

export interface SearchHit { kind: "food" | "product" | "recipe" | "restaurant"; id: string; name: string; sub: string; href: string; kcal: number | null; image?: string }
