import { test } from "node:test";
import assert from "node:assert/strict";
import { parseScan, priceItems, totals } from "./lib/scan.js";
import type { Food } from "./lib/types.js";

const food = (slug: string, name: string, n: Food["per100g"], aliases: string[] = []): Food => ({ slug, name, sector: "poultry", aliases, fdcId: 1, source: "t", per100g: n, portions: [], quality: 100, rank: 1, updatedAt: "" });
const foods = [food("chicken-breast", "Chicken breast", { kcal: 165, protein: 31, fat: 3.6, carbs: 0 }, ["grilled chicken breast"]), food("white-rice", "White rice (cooked)", { kcal: 130, protein: 2.7, fat: 0.3, carbs: 28, fiber: 0.4 }, ["rice", "white rice"])];

test("parse: tolerates fences, clamps values, drops junk items", () => {
  const r = parseScan('Here you go:\n```json\n{"items":[{"name":"Grilled Chicken Breast","grams":"150","kcal_per_100g":165,"protein_per_100g":31,"fat_per_100g":3.6,"carbs_per_100g":0,"confidence":0.9},{"name":"","grams":10,"kcal_per_100g":1},{"name":"olive oil","grams":12,"kcal_per_100g":5000}],"note":"Oil amount is a guess."}\n```')!;
  assert.equal(r.items.length, 2);
  assert.equal(r.items[0].name, "grilled chicken breast");
  assert.equal(r.items[0].grams, 150);
  assert.equal(r.items[1].per100g.kcal, 950);
  assert.equal(r.note, "Oil amount is a guess.");
  assert.equal(parseScan("no json here"), null);
});

test("pricing: matched items take USDA numbers and a page link, others keep the model's", () => {
  const items = priceItems([{ name: "grilled chicken breast", grams: 150, confidence: 0.9, per100g: { kcal: 190, protein: 25, fat: 8, carbs: 0 } }, { name: "white rice", grams: 180, confidence: 0.7, per100g: { kcal: 120, protein: 2, fat: 0, carbs: 26 } }, { name: "tzatziki", grams: 40, confidence: 0.5, per100g: { kcal: 95, protein: 4, fat: 7, carbs: 4 } }], foods);
  assert.equal(items[0].slug, "chicken-breast"); assert.equal(items[0].per100g.kcal, 165); assert.equal(items[0].source, "usda");
  assert.equal(items[1].slug, "white-rice"); assert.equal(items[1].per100g.fiber, 0.4);
  assert.equal(items[2].slug, null); assert.equal(items[2].source, "model");
  const t = totals(items);
  assert.equal(t.kcal, Math.round((165 * 1.5 + 130 * 1.8 + 95 * 0.4) * 10) / 10);
  assert.equal(t.protein, Math.round((31 * 1.5 + 2.7 * 1.8 + 4 * 0.4) * 10) / 10);
});
