import type { Nutrients, Restaurant, RestaurantItem } from "../lib/types.js";
import { usdaFood, usdaSearch, type UsdaHit } from "./usda.js";

/**
 * Restaurant menus from USDA FoodData Central (SR Legacy "Fast Foods" and
 * "Restaurant Foods"): lab-analysed items for the big US chains, with the
 * item weight, so every number is per actual serving. One search per chain,
 * one detail call per item, weekly. Chains without entries simply get no page.
 */
export interface Chain { slug: string; name: string; query: string; country: string }

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const KEEP = ["kcal", "protein", "fat", "satFat", "transFat", "cholesterol", "carbs", "fiber", "sugar", "sodium", "potassium", "calcium", "iron"] as const;

const CATEGORIES: [string, RegExp][] = [
  ["Breakfast", /\b(breakfast|mcmuffin|biscuit|hotcake|pancake|hash brown|egg|sausage burrito|croissan|bagel|oatmeal|french toast)\b/i],
  ["Burgers", /\b(burger|whopper|big mac|quarter pounder|mcdouble|cheeseburger|hamburger|baconator|jr\.|dave's|stacker|double|triple|patty)\b/i],
  ["Chicken", /\b(chicken|mcnugget|nugget|tender|strip|wing|popcorn|fillet|crispy|grilled)\b/i],
  ["Sandwiches & wraps", /\b(sandwich|sub|wrap|melt|roast beef|gyro|hoagie|footlong|6"|panini|flatbread)\b/i],
  ["Tacos & burritos", /\b(taco|burrito|quesadilla|nacho|chalupa|gordita|enchilada|fajita|crunchwrap|bowl)\b/i],
  ["Pizza", /\b(pizza|crust|slice|cheese pizza|pepperoni)\b/i],
  ["Salads", /\b(salad)\b/i],
  ["Sides", /\b(fries|onion ring|side|coleslaw|mashed|corn|biscuit|breadstick|mozzarella stick|tots|rice|beans)\b/i],
  ["Desserts & shakes", /\b(shake|sundae|mcflurry|cookie|pie|ice cream|cone|blizzard|cheesecake|brownie|cinnamon|dessert|parfait|frosty|donut|doughnut|muffin)\b/i],
  ["Drinks", /\b(coffee|latte|frappuccino|tea|soda|cola|lemonade|smoothie|juice|drink|beverage|coke|sprite|milk)\b/i],
  ["Entrées", /\b(steak|pasta|chicken parm|salmon|shrimp|ribs|entree|entrée|lasagna|fettuccine|alfredo|platter|dinner)\b/i],
];
const categoryOf = (name: string) => CATEGORIES.find(([, re]) => re.test(name))?.[0] ?? "Menu";

/** "McDONALD'S, BIG MAC" -> "Big Mac"; keep brand casing like McNUGGETS readable. */
export function cleanItemName(desc: string, query: string): string {
  let s = desc.replace(new RegExp(`^${query.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\s*,\\s*`, "i"), "").trim();
  s = s.replace(/\s+/g, " ");
  // Title-case shouting words but keep small connectors and mixed-case brand spellings
  s = s.split(" ").map((w) => (w === w.toUpperCase() && w.length > 1 ? w[0] + w.slice(1).toLowerCase() : w)).join(" ");
  s = s.replace(/\b(with|and|or|of|the|a|on|in)\b/gi, (m) => m.toLowerCase()).replace(/^./, (c) => c.toUpperCase());
  return s;
}

export const itemSlug = (name: string) => name.toLowerCase().replace(/&/g, " and ").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 70);

export async function fetchChain(key: string, chain: Chain, pauseMs = 1200, log?: { warn: (o: any, m?: string) => void }): Promise<Restaurant | null> {
  let hits: UsdaHit[];
  try { hits = await usdaSearch(key, chain.query, ["SR Legacy"], 200); } catch (e) { log?.warn({ chain: chain.slug, err: String(e) }, "restaurant search failed"); return null; }
  const prefix = chain.query.toLowerCase().replace(/[^a-z0-9]/g, "");
  const own = hits.filter((h) => h.description.toLowerCase().replace(/[^a-z0-9]/g, "").startsWith(prefix));
  if (!own.length) return null;
  const items: RestaurantItem[] = [];
  const seen = new Set<string>();
  for (const h of own) {
    try {
      const f = await usdaFood(key, h.fdcId);
      const portion = f.portions.find((p) => /\b(item|serving|sandwich|piece|burger|slice|cup|order|each|taco|burrito|salad|small|medium|large|regular)\b/.test(p.label)) ?? f.portions[0];
      if (!portion || !f.per100g.kcal) continue;
      const name = cleanItemName(h.description, chain.query);
      const slug = itemSlug(name);
      if (!slug || seen.has(slug)) continue;
      seen.add(slug);
      const n: Nutrients = {};
      for (const k of KEEP) if (f.per100g[k] != null) n[k] = Math.round(f.per100g[k]! * portion.grams) / 100;
      const label = portion.label.replace(/^(item|serving|sandwich|piece|slice|order|each|taco|burrito|salad)\b/, "1 $1").replace(/\s+\d+(\.\d+)?\s*oz$/, "");
      items.push({ slug, name, category: categoryOf(name), serving: `${label} (${Math.round(portion.grams)} g)`, nutrients: n });
    } catch (e) { log?.warn({ chain: chain.slug, fdcId: h.fdcId, err: String(e) }, "restaurant item failed"); }
    await sleep(pauseMs);
  }
  if (!items.length) return null;
  items.sort((a, b) => a.category.localeCompare(b.category) || a.name.localeCompare(b.name));
  return { slug: chain.slug, name: chain.name, country: chain.country, source: "USDA FoodData Central (SR Legacy)", sourceUrl: "https://fdc.nal.usda.gov/", updatedAt: new Date().toISOString(), items };
}
