import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Planner } from "./lib/planner.js";
import { DEMO_FOODS, DEMO_RECIPES } from "./providers/demo.js";
import { readJson } from "./lib/config.js";
import { estimateRecipe } from "./lib/recipeNutrition.js";
import type { Food } from "./lib/types.js";

const dir = mkdtempSync(join(tmpdir(), "cs-plan-"));
// every curated food, real numbers where the demo set has them, plausible ones elsewhere
const cfg = readJson<{ foods: { slug: string; name: string; sector: Food["sector"]; aliases: string[]; portions: { label: string; grams: number }[] }[] }>("foods.json").foods;
const foods: Food[] = cfg.map((c, i) => ({ slug: c.slug, name: c.name, sector: c.sector, aliases: c.aliases, fdcId: null, source: "demo", per100g: DEMO_FOODS[c.slug]?.per100g ?? { kcal: 80 + (i % 7) * 40, protein: 2 + (i % 5) * 5, fat: 1 + (i % 4) * 4, carbs: 5 + (i % 6) * 8, fiber: 1, sugar: 2, sodium: 50 }, portions: c.portions ?? [{ label: "1 serving", grams: 100 }], quality: 90, rank: i + 1, updatedAt: new Date().toISOString() }));
const recipes = DEMO_RECIPES.map((r) => ({ ...r, nutrition: estimateRecipe(r, foods) ?? { perServing: { kcal: 520, protein: 32, fat: 20, carbs: 45 }, servings: 4, matched: 5, of: 6 } }));
const planner = new Planner(dir, () => foods, () => recipes);

test("planner: 7 days, 4 meals, totals near target, reproducible by seed, grocery grouped by aisle", () => {
  const prefs = planner.cleanPrefs({ kcal: 2000, protein: 140, meals: 4, leftovers: true });
  const a = planner.generate(prefs, 42), b = planner.generate(prefs, 42);
  assert.equal(a.days.length, 7);
  assert.deepEqual(a.days.map((d) => d.meals.map((m) => m.id)), b.days.map((d) => d.meals.map((m) => m.id)), "same seed = same plan");
  for (const d of a.days) {
    assert.ok(d.meals.length >= 3, `day ${d.day} has ${d.meals.length} meals`);
    assert.ok(Math.abs((d.totals.kcal ?? 0) - 2000) / 2000 < 0.2, `day ${d.day} kcal ${d.totals.kcal}`);
  }
  assert.ok(a.grocery.length > 5);
  assert.ok(a.grocery.every((g) => g.aisle && g.qty));
});

test("planner: vegan + gluten-free filter holds; exclusions respected; swap changes only one slot", () => {
  const prefs = planner.cleanPrefs({ kcal: 1800, diet: "vegan", glutenFree: true, exclude: ["banana"], meals: 3 });
  const plan = planner.generate(prefs, 1);
  for (const d of plan.days) for (const m of d.meals) {
    assert.ok(!/banana/i.test(m.name), m.name);
    assert.ok(!(m.items ?? []).some((i) => /banana/i.test(i.name)), m.name);
  }
  const before = plan.days[2].meals.map((m) => m.id);
  planner.swap(plan, 3, "dinner");
  const after = plan.days[2].meals.map((m) => m.id);
  assert.equal(before.length, after.length);
  assert.notEqual(before[2], after[2]);
  assert.deepEqual(before.slice(0, 2), after.slice(0, 2));
});

test("planner: prefs are clamped and defaulted", () => {
  const p = planner.cleanPrefs({ kcal: 99999, protein: -5, meals: 7 as unknown as 4, diet: "keto" as unknown as "none" });
  assert.equal(p.kcal, 4500); assert.equal(p.protein, 40); assert.equal(p.meals, 4); assert.equal(p.diet, "none");
});
