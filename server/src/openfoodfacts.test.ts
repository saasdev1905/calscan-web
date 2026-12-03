import { test } from "node:test";
import assert from "node:assert/strict";
import { offNutrients, productSlug, toProduct } from "./providers/openfoodfacts.js";

const rules = { minNutrients: 8, minScans: 50, maxAgeDays: 730 };
const good = { code: "5449000000996", product_name: "Coca-Cola", brands: "Coca-Cola, The Coca-Cola Company", quantity: "330 ml", serving_size: "330 ml", serving_quantity: 330, image_front_url: "https://images.openfoodfacts.org/x.jpg",
  nutriments: { "energy-kcal_100g": 42, fat_100g: 0, "saturated-fat_100g": 0, carbohydrates_100g: 10.6, sugars_100g: 10.6, proteins_100g: 0, salt_100g: 0, fiber_100g: 0, sodium_100g: 0 }, nutriscore_grade: "e", nova_group: 4, unique_scans_n: 12000, last_modified_t: Math.floor(Date.now() / 1000) - 86400, categories_tags: ["en:beverages", "en:colas"], countries_tags: ["en:united-kingdom"] };

test("quality rules: complete product passes, missing photo / few nutrients / stale / unscanned fail", () => {
  const p = toProduct(good as any, rules)!;
  assert.ok(p);
  assert.equal(p.slug, "coca-cola-coca-cola-5449000000996");
  assert.equal(p.brand, "Coca-Cola");
  assert.equal(p.nutriScore, "E");
  assert.equal(p.serving?.grams, 330);
  assert.equal(toProduct({ ...good, image_front_url: undefined } as any, rules), null);
  assert.equal(toProduct({ ...good, nutriments: { "energy-kcal_100g": 42, fat_100g: 0 } } as any, rules), null);
  assert.equal(toProduct({ ...good, unique_scans_n: 3 } as any, rules), null);
  assert.equal(toProduct({ ...good, last_modified_t: 1_500_000_000 } as any, rules), null);
});

test("nutrient mapping: kJ fallback, salt -> sodium mg, grams -> mg for minerals", () => {
  const n = offNutrients({ energy_100g: 418, salt_100g: 1.25, calcium_100g: 0.12, proteins_100g: "3.1" });
  assert.equal(n.kcal, 100);
  assert.equal(n.sodium, 500);
  assert.equal(n.calcium, 120);
  assert.equal(n.protein, 3.1);
  assert.equal(productSlug("Crème Brûlée!!", "Ñandú", "123456"), "nandu-creme-brulee-123456");
});
