import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { randomBytes } from "node:crypto";
import type { Food, Nutrients, Recipe } from "./types.js";
import { readJson } from "./config.js";
import { parseMeasure } from "./recipeNutrition.js";

/**
 * Meal Planner: a week of meals matched to a calorie and protein target,
 * built from two pools:
 *   - template meals (config/meals.json) made of curated USDA foods, whose
 *     nutrition is computed live from the food database;
 *   - recipes that carry a nutrition estimate (>= 70 % ingredients matched).
 * Deterministic and cheap: no model call. A seed makes a plan reproducible;
 * swapping one meal keeps the rest.
 */

export type Slot = "breakfast" | "lunch" | "dinner" | "snack";
export type Diet = "none" | "vegetarian" | "vegan" | "pescatarian";
export interface Prefs {
  kcal: number; protein: number;             // per day
  diet: Diet; dairyFree: boolean; glutenFree: boolean; lowCarb: boolean;
  exclude: string[];                         // ingredient words to avoid ("peanut", "pork")
  meals: 3 | 4;                              // 3 = no snack
  quick: boolean;                            // prefer <= 30 min meals (templates + recipes tagged)
  leftovers: boolean;                        // dinner cooked for two, next day's lunch
}
export interface PlanMeal {
  slot: Slot; kind: "template" | "recipe"; id: string; name: string; href: string | null; image: string | null;
  servings: number;                          // multiplier on one serving
  nutrition: Nutrients;                      // for the chosen servings
  leftover?: boolean;                        // same dish as yesterday's dinner
  items?: { slug: string | null; name: string; grams: number }[];
  steps?: string[];
}
export interface PlanDay { day: number; meals: PlanMeal[]; totals: Nutrients }
export interface GroceryLine { name: string; qty: string; aisle: string; count: number }
export interface Plan { id: string; createdAt: number; seed: number; prefs: Prefs; days: PlanDay[]; grocery: GroceryLine[]; version: 1 }

interface TemplateMeal { id: string; name: string; slot: "breakfast" | "main" | "snack"; tags: string[]; items: { slug: string; grams: number }[]; steps: string[] }

/** Pool entry: anything that can fill a slot. */
interface Candidate {
  kind: "template" | "recipe"; id: string; name: string; slots: Slot[]; perServing: Nutrients; tags: Set<string>;
  words: string;                              // ingredient text for exclusions
  quick: boolean; href: string | null; image: string | null;
  items?: { slug: string | null; name: string; grams: number }[]; steps?: string[];
  recipe?: Recipe;
}

const MEAT = /\b(beef|pork|lamb|chicken|turkey|bacon|ham|sausage|mince|steak|veal|goat|duck|chorizo|prosciutto|pancetta|jerky|pepperoni|hot dog|salami|gammon|rotisserie)\b/;
const FISH = /\b(salmon|tuna|cod|prawn|prawns|shrimp|fish|anchov\w*|haddock|mackerel|sardine\w*|crab|lobster|squid|mussel\w*|clam\w*|scallop\w*|tilapia|seafood|sushi)\b/;
const DAIRY = /\b(milk|cheese|butter|cream|yogurt|yoghurt|parmesan|cheddar|mozzarella|feta|ghee|paneer|ricotta|mascarpone|custard|whey|ice cream)\b/;
const EGG = /\b(egg|eggs|mayonnaise|mayo)\b/;
const GLUTEN = /\b(flour|bread|pasta|spaghetti|noodle\w*|couscous|bulgur|barley|wheat|breadcrumbs|pastry|tortilla|naan|pita|soy sauce|beer|croissant|biscuit\w*|cake|bagel|pancake\w*|waffle\w*|granola|cornflakes|crackers|pretzels|lasagn\w*|macaroni|bun|buns|seitan|cracker)\b/;
const HONEY = /\bhoney\b/;

const SLOT_SHARE: Record<3 | 4, Record<Slot, number>> = {
  3: { breakfast: 0.27, lunch: 0.36, dinner: 0.37, snack: 0 },
  4: { breakfast: 0.25, lunch: 0.32, dinner: 0.33, snack: 0.10 },
};
const STEPS = [0.5, 0.75, 1, 1.25, 1.5, 2];
const KEYS = ["kcal", "protein", "fat", "carbs", "fiber", "sugar", "sodium"] as const;

function scale(n: Nutrients, k: number): Nutrients { const o: Nutrients = {}; for (const key of KEYS) if (n[key] != null) o[key] = Math.round(n[key]! * k * 10) / 10; return o; }
/** Change a planned meal to `s` servings, keeping its per-serving values. */
function rescale(m: PlanMeal, s: number) {
  const k = s / m.servings;
  m.nutrition = scale(m.nutrition, k);
  if (m.items) m.items = m.items.map((i) => ({ ...i, grams: Math.round(i.grams * k) }));
  m.servings = s;
}
function add(a: Nutrients, b: Nutrients): Nutrients { const o: Nutrients = { ...a }; for (const key of KEYS) if (b[key] != null) o[key] = Math.round(((o[key] ?? 0) + b[key]!) * 10) / 10; return o; }

/** Small seeded PRNG (mulberry32) so a plan can be regenerated exactly. */
function rng(seed: number) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

const AISLES: [string, RegExp][] = [
  // order matters: specific aisles first, produce last so "black beans" or "corn flakes" do not land in produce
  ["Meat & fish", /\b(chicken|beef|pork|lamb|turkey|bacon|ham|sausage|mince|steak|salmon|tuna|cod|prawn\w*|shrimp|fish|sardine\w*|haddock|mackerel|crab|jerky|tenderloin|chop|chops)\b/],
  ["Dairy & eggs", /\b(milk|cheese|butter|cream|yogurt|yoghurt|parmesan|cheddar|mozzarella|feta|egg|eggs|whey|cottage)\b/],
  ["Bakery & grains", /\b(bread|sourdough|bagel|tortilla\w*|pita|naan|rice|pasta|spaghetti|noodle\w*|couscous|quinoa|oats|oatmeal|flour|granola|flakes|rice cake\w*|crackers|pancake\w*|bun|buns)\b/],
  ["Pantry", /\b(oil|vinegar|salt|sugar|honey|syrup|stock|broth|sauce|soy|paste|spice\w*|cumin|paprika|turmeric|curry|powder|chickpeas|lentils|black beans|kidney beans|pinto beans|baked beans|tinned|canned|coconut milk|peanut butter|almond butter|nuts|almonds|walnuts|cashews|seeds|chia|chocolate|protein bar|trail mix|hummus|mayonnaise|salsa|guacamole|dressing|tofu|tempeh|ketchup)\b/],
  ["Frozen", /\bfrozen\b/],
  ["Produce", /\b(apple|banana|berry|berries|lemon|lime|orange|mango|pineapple|avocado|tomato\w*|onion\w*|garlic|pepper\w*|lettuce|romaine|spinach|kale|broccoli|carrot\w*|cucumber|potato\w*|zucchini|courgette|asparagus|beans|peas|corn|celery|cabbage|aubergine|eggplant|sprouts|squash|mushroom\w*|herb\w*|parsley|coriander|cilantro|basil|ginger|chilli|chili|leek\w*|shallot\w*|spring onion\w*|scallion\w*|fruit|salad|arugula|rocket|beet\w*|radish|grapes|strawberr\w*|blueberr\w*|raspberr\w*|edamame|olives|dates|pumpkin)\b/],
];

const aisleOf = (name: string) => AISLES.find(([, re]) => re.test(name.toLowerCase()))?.[0] ?? "Other";

export class Planner {
  private dir: string;
  private templates: TemplateMeal[];
  constructor(dataDir: string, private foodsFn: () => Food[], private recipesFn: () => Recipe[]) {
    this.dir = join(dataDir, "plans");
    mkdirSync(this.dir, { recursive: true });
    this.templates = readJson<{ meals: TemplateMeal[] }>("meals.json").meals;
  }

  // ---------- candidate pool ----------
  pool(): Candidate[] {
    const foods = new Map(this.foodsFn().map((f) => [f.slug, f]));
    const out: Candidate[] = [];
    for (const t of this.templates) {
      let n: Nutrients = {}; const items: Candidate["items"] = []; let ok = true;
      for (const it of t.items) {
        const f = foods.get(it.slug);
        if (!f) { ok = false; break; }
        n = add(n, scale(f.per100g, it.grams / 100));
        items.push({ slug: f.slug, name: f.name, grams: it.grams });
      }
      if (!ok || !n.kcal) continue;
      const words = items.map((i) => i.name.toLowerCase()).join(" ");
      out.push({ kind: "template", id: t.id, name: t.name, slots: t.slot === "main" ? ["lunch", "dinner"] : [t.slot], perServing: n, tags: new Set(t.tags), words, quick: t.tags.includes("quick") || t.slot !== "main", href: null, image: null, items, steps: t.steps });
    }
    for (const r of this.recipesFn()) {
      if (!r.nutrition || !r.nutrition.perServing.kcal || r.category === "Dessert" || r.category === "Side" || r.category === "Starter") continue;
      const words = r.ingredients.map((i) => i.name.toLowerCase()).join(" ");
      const tags = new Set<string>();
      if (!MEAT.test(words) && !FISH.test(words)) { tags.add("vegetarian"); if (!DAIRY.test(words) && !EGG.test(words) && !HONEY.test(words)) tags.add("vegan"); }
      if (!MEAT.test(words)) tags.add("pescatarian");
      if (!DAIRY.test(words)) tags.add("dairy-free");
      if (!GLUTEN.test(words)) tags.add("gluten-free");
      const slots: Slot[] = r.category === "Breakfast" ? ["breakfast"] : ["lunch", "dinner"];
      out.push({ kind: "recipe", id: r.slug, name: r.name, slots, perServing: r.nutrition.perServing, tags, words, quick: r.steps.length <= 4 && r.ingredients.length <= 9, href: `/recipes/${r.slug}`, image: r.image ?? null, recipe: r });
    }
    return out;
  }

  private fits(c: Candidate, p: Prefs): boolean {
    if (p.diet === "vegetarian" && !c.tags.has("vegetarian")) return false;
    if (p.diet === "vegan" && !c.tags.has("vegan")) return false;
    if (p.diet === "pescatarian" && !(c.tags.has("pescatarian") || c.tags.has("vegetarian"))) return false;
    if (p.dairyFree && !c.tags.has("dairy-free") && !c.tags.has("vegan")) return false;
    if (p.glutenFree && !c.tags.has("gluten-free")) return false;
    if (p.lowCarb && (c.perServing.carbs ?? 0) > 30) return false;
    for (const x of p.exclude) { const w = x.trim().toLowerCase(); if (w.length >= 3 && (c.words.includes(w) || c.name.toLowerCase().includes(w))) return false; }
    return true;
  }

  /** Pick the best (servings, candidate) for a slot target, with randomness among the top few. */
  private pick(cands: Candidate[], slot: Slot, kcalT: number, protT: number, used: Map<string, number>, rand: () => number, quick: boolean): PlanMeal | null {
    const scored: { c: Candidate; s: number; score: number }[] = [];
    for (const c of cands) {
      if (!c.slots.includes(slot)) continue;
      let best: { s: number; score: number } | null = null;
      for (const s of STEPS) {
        const k = (c.perServing.kcal ?? 0) * s, pr = (c.perServing.protein ?? 0) * s;
        let score = Math.abs(k - kcalT) / kcalT + 0.6 * Math.max(0, (protT - pr) / Math.max(protT, 1));
        if (s !== 1) score += 0.04 * Math.abs(Math.log2(s));
        if (!best || score < best.score) best = { s, score };
      }
      if (!best) continue;
      let score = best.score + 0.5 * (used.get(c.id) ?? 0);
      if (quick && !c.quick) score += 0.35;
      scored.push({ c, s: best.s, score });
    }
    if (!scored.length) return null;
    scored.sort((a, b) => a.score - b.score);
    const top = scored.slice(0, Math.min(5, scored.length));
    const w = top.map((_, i) => 1 / (i + 1)); const total = w.reduce((a, b) => a + b, 0);
    let r = rand() * total, idx = 0;
    for (; idx < top.length - 1; idx++) { r -= w[idx]; if (r <= 0) break; }
    const { c, s } = top[idx];
    return this.meal(c, slot, s);
  }

  private meal(c: Candidate, slot: Slot, servings: number): PlanMeal {
    const m: PlanMeal = { slot, kind: c.kind, id: c.id, name: c.name, href: c.href, image: c.image, servings, nutrition: scale(c.perServing, servings) };
    if (c.items) m.items = c.items.map((i) => ({ ...i, grams: Math.round(i.grams * servings) }));
    if (c.steps?.length) m.steps = c.steps;
    return m;
  }

  // ---------- plans ----------
  generate(prefs: Prefs, seed = Math.floor(Math.random() * 1e9)): Plan {
    const p = this.cleanPrefs(prefs);
    const rand = rng(seed);
    const cands = this.pool().filter((c) => this.fits(c, p));
    const used = new Map<string, number>();
    const slots: Slot[] = p.meals === 4 ? ["breakfast", "lunch", "dinner", "snack"] : ["breakfast", "lunch", "dinner"];
    const days: PlanDay[] = [];
    let prevDinner: PlanMeal | null = null;
    for (let d = 0; d < 7; d++) {
      const meals: PlanMeal[] = [];
      for (const slot of slots) {
        const share = SLOT_SHARE[p.meals][slot];
        if (slot === "lunch" && p.leftovers && prevDinner && prevDinner.kind === "recipe" && d % 2 === 1) {
          meals.push({ ...prevDinner, slot: "lunch", leftover: true }); continue;
        }
        const m = this.pick(cands, slot, p.kcal * share, p.protein * share, used, rand, p.quick);
        if (!m) continue;
        used.set(m.id, (used.get(m.id) ?? 0) + 1);
        meals.push(m);
      }
      // rebalance: nudge the largest meal so the day lands within 5 % of target
      const tot = () => meals.reduce((a, m) => a + (m.nutrition.kcal ?? 0), 0);
      const big = meals.filter((m) => !m.leftover).sort((a, b) => (b.nutrition.kcal ?? 0) - (a.nutrition.kcal ?? 0))[0];
      if (big && Math.abs(tot() - p.kcal) / p.kcal > 0.05) {
        const per = (big.nutrition.kcal ?? 0) / big.servings;
        const want = big.servings + (p.kcal - tot()) / per;
        const s = STEPS.reduce((a, b) => (Math.abs(b - want) < Math.abs(a - want) ? b : a));
        if (s !== big.servings) rescale(big, s);
      }
      const totals = meals.reduce((a, m) => add(a, m.nutrition), {} as Nutrients);
      days.push({ day: d + 1, meals, totals });
      prevDinner = meals.find((m) => m.slot === "dinner") ?? null;
    }
    const plan: Plan = { id: randomBytes(8).toString("hex"), createdAt: Date.now(), seed, prefs: p, days, grocery: [], version: 1 };
    plan.grocery = this.grocery(plan);
    return plan;
  }

  /** Replace one meal; everything else stays. */
  swap(plan: Plan, day: number, slot: Slot): Plan {
    const p = plan.prefs;
    const dd = plan.days.find((x) => x.day === day);
    if (!dd) return plan;
    const idx = dd.meals.findIndex((m) => m.slot === slot);
    if (idx < 0) return plan;
    const cur = dd.meals[idx];
    const used = new Map<string, number>();
    for (const d of plan.days) for (const m of d.meals) used.set(m.id, (used.get(m.id) ?? 0) + 1);
    const cands = this.pool().filter((c) => c.id !== cur.id && this.fits(c, p)); // never the same dish
    const share = SLOT_SHARE[p.meals][slot];
    const m = this.pick(cands, slot, p.kcal * share, p.protein * share, used, rng(Date.now() % 1e9), p.quick);
    if (!m) return plan;
    dd.meals[idx] = m;
    dd.totals = dd.meals.reduce((a, x) => add(a, x.nutrition), {} as Nutrients);
    plan.grocery = this.grocery(plan);
    return plan;
  }

  /** Aggregate ingredients across the week, grouped by aisle. Leftover lunches add nothing (cooked with the dinner). */
  grocery(plan: Plan): GroceryLine[] {
    const acc = new Map<string, { name: string; grams: number; qty: number; unit: string | null; free: string[]; count: number }>();
    const put = (name: string, grams: number | null, qty: number | null, unit: string | null, free: string | null) => {
      const key = name.toLowerCase().replace(/[^a-z ]/g, "").trim();
      if (!key) return;
      const e = acc.get(key) ?? { name, grams: 0, qty: 0, unit: null, free: [], count: 0 };
      if (grams != null) e.grams += grams;
      else if (qty != null) { e.qty += qty; e.unit = unit; }
      else if (free) e.free.push(free);
      e.count += 1; acc.set(key, e);
    };
    for (const d of plan.days) for (const m of d.meals) {
      if (m.leftover) continue;
      const mult = m.leftover === undefined && plan.prefs.leftovers && m.slot === "dinner" && m.kind === "recipe" ? 2 : 1;
      if (m.items) { for (const it of m.items) put(it.name, it.grams * mult, null, null, null); continue; }
      const r = this.recipesFn().find((x) => x.slug === m.id);
      if (!r?.nutrition) continue;
      const per = (m.servings * mult) / r.nutrition.servings;
      for (const ing of r.ingredients) {
        const { qty, unit } = parseMeasure(ing.measure || "");
        const hasNum = /\d|½|¼|¾|⅓|⅔/.test(ing.measure || "");
        if (unit === "g" || unit === "gram" || unit === "grams" || unit === "kg") put(ing.name, qty * (unit === "kg" ? 1000 : 1) * per, null, null, null);
        else if (unit) put(ing.name, null, qty * per, unit, null);
        else if (hasNum) put(ing.name, null, qty * per, null, null);
        else put(ing.name, null, null, null, ing.measure || "to taste");
      }
    }
    const fmt = (e: { grams: number; qty: number; unit: string | null; free: string[] }) => {
      const parts: string[] = [];
      if (e.grams) parts.push(e.grams >= 1000 ? `${(e.grams / 1000).toFixed(1)} kg` : `${Math.round(e.grams)} g`);
      if (e.qty) parts.push(`${Math.round(e.qty * 4) / 4}${e.unit ? ` ${e.unit}` : ""}`);
      if (!parts.length && e.free.length) parts.push(e.free[0]);
      return parts.join(" + ");
    };
    const order = ["Produce", "Meat & fish", "Dairy & eggs", "Bakery & grains", "Pantry", "Frozen", "Other"];
    return [...acc.values()].map((e) => ({ name: e.name, qty: fmt(e), aisle: aisleOf(e.name), count: e.count }))
      .sort((a, b) => order.indexOf(a.aisle) - order.indexOf(b.aisle) || a.name.localeCompare(b.name));
  }

  cleanPrefs(raw: Partial<Prefs>): Prefs {
    const num = (v: unknown, lo: number, hi: number, d: number) => { const n = Number(v); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, Math.round(n))) : d; };
    const kcal = num(raw.kcal, 1200, 4500, 2000);
    return {
      kcal, protein: num(raw.protein, 40, 300, Math.round(kcal * 0.25 / 4)),
      diet: (["none", "vegetarian", "vegan", "pescatarian"] as Diet[]).includes(raw.diet as Diet) ? (raw.diet as Diet) : "none",
      dairyFree: !!raw.dairyFree, glutenFree: !!raw.glutenFree, lowCarb: !!raw.lowCarb,
      exclude: Array.isArray(raw.exclude) ? raw.exclude.map((x) => String(x).slice(0, 30)).filter(Boolean).slice(0, 20) : [],
      meals: raw.meals === 3 ? 3 : 4, quick: !!raw.quick, leftovers: raw.leftovers !== false,
    };
  }

  // ---------- storage ----------
  private file(userId: string) { return join(this.dir, `${userId}.json`); }
  list(userId: string): Plan[] { const p = this.file(userId); try { return existsSync(p) ? (JSON.parse(readFileSync(p, "utf8")) as Plan[]) : []; } catch { return []; } }
  get(userId: string, id: string): Plan | null { return this.list(userId).find((x) => x.id === id) ?? null; }
  save(userId: string, plan: Plan) {
    const list = this.list(userId).filter((x) => x.id !== plan.id);
    list.unshift(plan);
    const p = this.file(userId);
    writeFileSync(p + ".tmp", JSON.stringify(list.slice(0, 30))); renameSync(p + ".tmp", p);
  }
  remove(userId: string, id: string) {
    const list = this.list(userId).filter((x) => x.id !== id);
    const p = this.file(userId);
    writeFileSync(p + ".tmp", JSON.stringify(list)); renameSync(p + ".tmp", p);
  }
}
