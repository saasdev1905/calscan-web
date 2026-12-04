import { test } from "node:test";
import assert from "node:assert/strict";
import { estimateRecipe, gramsFor, matchFood, parseMeasure } from "./lib/recipeNutrition.js";
import type { Food, Recipe } from "./lib/types.js";

const food = (slug: string, name: string, kcal: number, aliases: string[] = [], portions = [{ label: "1 medium", grams: 100 }]): Food =>
  ({ slug, name, sector: "fruits", aliases, fdcId: 1, source: "t", per100g: { kcal, protein: 1, fat: 1, carbs: 1 }, portions, quality: 100, rank: 1, updatedAt: "" });
const foods = [food("chicken-breast", "Chicken breast", 165, ["chicken breasts"]), food("white-rice", "White rice (cooked)", 130, ["rice", "cooked rice"]), food("olive-oil", "Olive oil", 884, [], [{ label: "1 tbsp", grams: 13.5 }]), food("onion", "Onion", 40, ["onions"], [{ label: "1 medium", grams: 110 }]), food("shrimp", "Shrimp", 99, ["prawns"]), food("ground-beef", "Ground beef", 250, []), food("white-bread", "White bread", 265, [], [{ label: "1 slice", grams: 28 }])];

test("measures: fractions, units, bare counts", () => {
  assert.deepEqual(parseMeasure("1/2 cup"), { qty: 0.5, unit: "cup" });
  assert.deepEqual(parseMeasure("200g"), { qty: 200, unit: "g" });
  assert.deepEqual(parseMeasure("2 tbs"), { qty: 2, unit: "tbs" });
  assert.deepEqual(parseMeasure("3"), { qty: 3, unit: null });
  assert.equal(gramsFor("2", foods[3]), 220);
  assert.equal(gramsFor("1 tbsp", foods[2]), 15);
});

test("matching: exact, plural and contains; nothing for unknown", () => {
  assert.equal(matchFood("Chicken Breasts", foods)?.slug, "chicken-breast");
  assert.equal(matchFood("onions", foods)?.slug, "onion");
  assert.equal(matchFood("saffron", foods), null);
});

test("estimate: published only when 70% of ingredients match", () => {
  const r = (ing: [string, string][]): Recipe => ({ id: "1", slug: "r", name: "r", category: "c", area: "a", tags: [], ingredients: ing.map(([name, measure]) => ({ name, measure })), steps: [], source: "t", nutrition: null, updatedAt: "" });
  const ok = estimateRecipe(r([["chicken breast", "400 g"], ["rice", "1 cup"], ["olive oil", "1 tbsp"], ["saffron", "pinch"]]), foods, 2);
  assert.ok(ok);
  assert.equal(ok!.matched, 4, "saffron counts as matched at ~0 kcal");
  assert.equal(ok!.of, 4);
  assert.equal(ok!.perServing.kcal, Math.round(((165 * 4 + 130 * 2.4 + 884 * 0.15) / 2) * 10) / 10);
  // unknown real ingredients still sink it
  assert.equal(estimateRecipe(r([["chicken breast", "400 g"], ["dragon fruit jam", "100 g"], ["moon cheese", "50 g"], ["star dust", "1 tsp"]]), foods), null);
  // UK names map to our foods
  const uk = estimateRecipe(r([["King Prawns", "200 g"], ["Minced Beef", "500 g"], ["Plain Flour", "2 tbsp"], ["Salt", "pinch"]]), foods, 2);
  assert.ok(uk && uk.matched >= 3);
});
