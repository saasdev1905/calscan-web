import type { Food, FoodLite, Nutrients, Product } from "./api";
import { fmt, macroSplit } from "./format";

/**
 * Written sections generated from a food's own numbers. Every sentence states
 * a measured fact about this food, so each page carries information no other
 * page has. Descriptive only: no diet advice, no health claims.
 */
export interface Section { h: string; p: string[] }
export type FAQ = [string, string];

const r0 = (v: number) => fmt(Math.round(v), 0);
const r1 = (v: number) => fmt(v, 1);
const word = (v: number, up: string, down: string) => (v >= 0 ? up : down);

/** Everyday references for "about the same as" comparisons. */
const REF: [string, number][] = [["a slice of white bread", 75], ["a large egg", 78], ["a medium banana", 105], ["a tablespoon of olive oil", 119], ["a can of cola", 140], ["a slice of cheese pizza", 285], ["a cheeseburger", 300], ["a chocolate bar", 230]];
function likeRef(kcal: number): string | null {
  const best = REF.map(([n, k]) => [n, k, Math.abs(k - kcal) / k] as const).sort((a, b) => a[2] - b[2])[0];
  return best[2] <= 0.2 ? `about the same as ${best[0]} (${best[1]} kcal)` : null;
}

export function foodSections(f: Food, all: FoodLite[], sectorName: string): Section[] {
  const n = f.per100g, out: Section[] = [];
  const p = f.portions[0];
  const kcal = n.kcal ?? 0;
  const pk = p ? (kcal * p.grams) / 100 : null;
  const sp = macroSplit(n.protein, n.fat, n.carbs);

  // 1. Calories
  const s1: string[] = [];
  s1.push(`${f.name} has ${r0(kcal)} calories per 100 grams${p && pk != null ? `, which works out to ${r0(pk)} calories for ${p.label} (${fmt(p.grams, 0)} g)` : ""}.`);
  if (pk != null) { const ref = likeRef(pk); if (ref) s1.push(`That portion is ${ref}.`); }
  const dens = kcal < 60 ? "very low in energy density: most of its weight is water" : kcal < 150 ? "a low to moderate energy density" : kcal < 300 ? "a moderate energy density" : kcal < 500 ? "energy dense" : "very energy dense; a small amount carries a lot of calories";
  s1.push(`At ${r0(kcal)} kcal per 100 g it has ${dens}${n.water != null && n.water > 50 ? ` (${r0(n.water)}% water)` : ""}.`);
  out.push({ h: `How many calories are in ${f.name.toLowerCase()}?`, p: s1 });

  // 2. Macros
  const s2: string[] = [];
  if (n.protein != null && n.fat != null && n.carbs != null) {
    const lead = sp.protein >= sp.fat && sp.protein >= sp.carbs ? "protein" : sp.fat >= sp.carbs ? "fat" : "carbohydrates";
    s2.push(`Per 100 g, ${f.name.toLowerCase()} provides ${r1(n.protein)} g of protein, ${r1(n.fat)} g of fat and ${r1(n.carbs)} g of carbohydrates. By calories that is ${sp.protein}% protein, ${sp.fat}% fat and ${sp.carbs}% carbs, so most of its energy comes from ${lead}.`);
    if (n.fiber != null && n.carbs > 0) s2.push(`${r1(n.fiber)} g of the carbohydrates is fiber${n.sugar != null ? ` and ${r1(n.sugar)} g is sugar` : ""}${n.fiber >= 5 ? ", a high-fiber food by the usual 5 g per 100 g threshold" : ""}.`);
    if (n.satFat != null && n.fat > 0) s2.push(`Of the fat, ${r1(n.satFat)} g is saturated${n.monoFat != null ? `, ${r1(n.monoFat)} g monounsaturated` : ""}${n.polyFat != null ? ` and ${r1(n.polyFat)} g polyunsaturated` : ""}.`);
    if (n.protein > 0 && kcal > 0) { const ppk = (n.protein / kcal) * 100; s2.push(`Protein density is ${r1(ppk)} g per 100 kcal${ppk >= 10 ? ", which is high: a lot of protein for the calories" : ppk >= 5 ? ", a moderate amount for the calories" : ", so it is not a significant protein source"}.`); }
  }
  if (s2.length) out.push({ h: `${f.name} macros: protein, fat and carbs`, p: s2 });

  // 3. Notable micronutrients (top by % daily value)
  const DV: [keyof Nutrients, string, number, string][] = [["potassium", "potassium", 4700, "mg"], ["calcium", "calcium", 1300, "mg"], ["iron", "iron", 18, "mg"], ["magnesium", "magnesium", 420, "mg"], ["zinc", "zinc", 11, "mg"], ["vitA", "vitamin A", 900, "µg"], ["vitC", "vitamin C", 90, "mg"], ["vitD", "vitamin D", 20, "µg"], ["vitE", "vitamin E", 15, "mg"], ["vitK", "vitamin K", 120, "µg"], ["vitB6", "vitamin B6", 1.7, "mg"], ["vitB12", "vitamin B12", 2.4, "µg"], ["folate", "folate", 400, "µg"], ["phosphorus", "phosphorus", 1250, "mg"]];
  const tops = DV.map(([k, name, dv, u]) => ({ k, name, dv, u, v: n[k], pct: n[k] != null ? ((n[k] as number) / dv) * 100 : 0 })).filter((x) => x.v != null && x.pct >= 5).sort((a, b) => b.pct - a.pct).slice(0, 4);
  const s3: string[] = [];
  if (tops.length) s3.push(`The standout micronutrients in 100 g of ${f.name.toLowerCase()} are ${tops.map((t) => `${t.name} (${fmt(t.v as number, t.v! >= 10 ? 0 : 1)} ${t.u}, ${r0(t.pct)}% of the daily value)`).join(", ")}.`);
  if (n.sodium != null) s3.push(`Sodium is ${r0(n.sodium)} mg per 100 g${n.sodium >= 600 ? ", which counts as high (over 600 mg per 100 g)" : n.sodium <= 120 ? ", which counts as low" : ""}.`);
  if (n.cholesterol != null && n.cholesterol > 0) s3.push(`It contains ${r0(n.cholesterol)} mg of cholesterol per 100 g.`);
  if (n.caffeine != null && n.caffeine > 0) s3.push(`Caffeine: ${r0(n.caffeine)} mg per 100 g${p ? `, about ${r0((n.caffeine * p.grams) / 100)} mg per ${p.label}` : ""}.`);
  if (s3.length) out.push({ h: `Vitamins and minerals in ${f.name.toLowerCase()}`, p: s3 });

  // 4. Compared with its sector
  const peers = all.filter((x) => x.sector === f.sector && x.slug !== f.slug && x.kcal != null);
  if (peers.length >= 3) {
    const sorted = [...peers].sort((a, b) => (a.kcal ?? 0) - (b.kcal ?? 0));
    const below = sorted.filter((x) => (x.kcal ?? 0) < kcal).length;
    const pos = Math.round((below / sorted.length) * 100);
    const med = sorted[Math.floor(sorted.length / 2)];
    const lighter = sorted.filter((x) => (x.kcal ?? 0) < kcal).slice(-2), heavier = sorted.filter((x) => (x.kcal ?? 0) > kcal).slice(0, 2);
    const s4 = [`Among the ${sorted.length + 1} ${sectorName.toLowerCase()} on CalScan, ${f.name.toLowerCase()} has more calories than ${pos}% of them; the median is ${med.name.toLowerCase()} at ${r0(med.kcal ?? 0)} kcal per 100 g.`];
    if (lighter.length || heavier.length) s4.push(`${lighter.length ? `Lighter options nearby: ${lighter.map((x) => `${x.name.toLowerCase()} (${r0(x.kcal ?? 0)} kcal)`).join(", ")}.` : ""}${heavier.length ? ` Heavier: ${heavier.map((x) => `${x.name.toLowerCase()} (${r0(x.kcal ?? 0)} kcal)`).join(", ")}.` : ""}`.trim());
    const pp = peers.filter((x) => x.protein != null).sort((a, b) => (b.protein ?? 0) - (a.protein ?? 0));
    if (n.protein != null && pp.length) { const rankP = pp.filter((x) => (x.protein ?? 0) > n.protein!).length + 1; s4.push(`For protein it ranks #${rankP} of ${pp.length + 1} in its group with ${r1(n.protein)} g per 100 g.`); }
    out.push({ h: `${f.name} vs other ${sectorName.toLowerCase()}`, p: s4 });
  }

  // 5. Portions
  if (f.portions.length >= 2) {
    out.push({ h: `Calories by portion`, p: [`${f.portions.slice(0, 5).map((q) => `${q.label} (${fmt(q.grams, 0)} g) = ${r0((kcal * q.grams) / 100)} kcal`).join("; ")}.`, `100 calories of ${f.name.toLowerCase()} is about ${kcal > 0 ? r0((100 / kcal) * 100) : "—"} g${p && kcal > 0 ? `, or ${r1((100 / kcal) * 100 / p.grams)} × ${p.label.replace(/^1 /, "")}` : ""}.`] });
  }
  return out;
}

export function foodFaq(f: Food, sectorName: string): FAQ[] {
  const n = f.per100g, p = f.portions[0], kcal = n.kcal ?? 0;
  const out: FAQ[] = [];
  out.push([`How many calories are in ${f.name.toLowerCase()}?`, `${f.name} has ${r0(kcal)} calories per 100 g${p ? `, or ${r0((kcal * p.grams) / 100)} calories per ${p.label} (${fmt(p.grams, 0)} g)` : ""}, according to USDA FoodData Central.`]);
  if (n.protein != null) out.push([`How much protein is in ${f.name.toLowerCase()}?`, `100 g of ${f.name.toLowerCase()} contains ${r1(n.protein)} g of protein${p ? `; ${p.label} has about ${r1((n.protein * p.grams) / 100)} g` : ""}.`]);
  if (n.carbs != null) out.push([`How many carbs are in ${f.name.toLowerCase()}?`, `${f.name} has ${r1(n.carbs)} g of carbohydrates per 100 g${n.fiber != null ? `, of which ${r1(n.fiber)} g is fiber (${r1(Math.max(0, n.carbs - n.fiber))} g net carbs)` : ""}${n.sugar != null ? ` and ${r1(n.sugar)} g is sugar` : ""}.`]);
  if (n.fat != null) out.push([`Is ${f.name.toLowerCase()} high in fat?`, `${f.name} has ${r1(n.fat)} g of fat per 100 g${n.satFat != null ? `, including ${r1(n.satFat)} g saturated fat` : ""}. ${n.fat >= 17.5 ? "That is high by the usual 17.5 g per 100 g threshold." : n.fat <= 3 ? "That counts as low fat (3 g or less per 100 g)." : "That is a moderate amount."}`]);
  out.push([`What food group is ${f.name.toLowerCase()} in?`, `On CalScan, ${f.name.toLowerCase()} is listed under ${sectorName}. The figures come from ${f.source}${f.sourceName ? ` (“${f.sourceName}”)` : ""}.`]);
  return out;
}

export function productSections(p: Product): Section[] {
  const n = p.per100g, out: Section[] = [];
  const kcal = n.kcal ?? 0, s = p.serving;
  const sp = macroSplit(n.protein, n.fat, n.carbs);
  const s1 = [`${p.name}${p.brand ? ` by ${p.brand}` : ""} has ${r0(kcal)} calories per 100 g${s ? `, or ${r0((kcal * s.grams) / 100)} calories per ${s.label}` : ""}.`];
  if (n.protein != null && n.fat != null && n.carbs != null) s1.push(`Per 100 g it has ${r1(n.protein)} g protein, ${r1(n.fat)} g fat and ${r1(n.carbs)} g carbohydrates (${sp.protein}% / ${sp.fat}% / ${sp.carbs}% of calories).`);
  if (n.sugar != null) s1.push(`Sugar is ${r1(n.sugar)} g per 100 g${n.sugar >= 22.5 ? ", which is high (over 22.5 g per 100 g)" : n.sugar <= 5 ? ", which is low" : ""}.`);
  if (n.sodium != null) s1.push(`Sodium is ${r0(n.sodium)} mg per 100 g (about ${r1(n.sodium / 400)} g of salt).`);
  out.push({ h: `${p.name} nutrition facts`, p: s1 });
  const s2: string[] = [];
  if (p.nutriScore) s2.push(`Its Nutri-Score is ${p.nutriScore} (A is the best grade, E the worst), a front-of-pack score computed from calories, sugar, saturated fat, sodium, fiber, protein and fruit or vegetable content.`);
  if (p.novaGroup) s2.push(`Its NOVA group is ${p.novaGroup} of 4: ${["unprocessed or minimally processed", "processed culinary ingredient", "processed food", "ultra-processed food"][p.novaGroup - 1]}.`);
  if (s2.length) out.push({ h: "Nutri-Score and processing", p: s2 });
  if (p.ingredients) out.push({ h: "Ingredients", p: [p.ingredients] });
  return out;
}
