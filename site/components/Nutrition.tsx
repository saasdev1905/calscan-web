"use client";
import { useMemo, useState } from "react";
import type { Nutrients, NutrientDef, Portion } from "@/lib/api";
import { amt, fmt, macroSplit, scale } from "@/lib/format";

/** Default nutrient definitions (mirrors the API's /v1/nutrients; kept here so the label renders with no extra fetch). */
export const DEFS: NutrientDef[] = [
  { key: "kcal", name: "Calories", unit: "kcal", dv: 2000, group: "energy" },
  { key: "fat", name: "Total fat", unit: "g", dv: 78, group: "macro" },
  { key: "satFat", name: "Saturated fat", unit: "g", dv: 20, group: "fat" },
  { key: "transFat", name: "Trans fat", unit: "g", group: "fat" },
  { key: "monoFat", name: "Monounsaturated fat", unit: "g", group: "fat" },
  { key: "polyFat", name: "Polyunsaturated fat", unit: "g", group: "fat" },
  { key: "cholesterol", name: "Cholesterol", unit: "mg", dv: 300, group: "fat" },
  { key: "sodium", name: "Sodium", unit: "mg", dv: 2300, group: "mineral" },
  { key: "carbs", name: "Total carbohydrate", unit: "g", dv: 275, group: "macro" },
  { key: "fiber", name: "Dietary fiber", unit: "g", dv: 28, group: "carb" },
  { key: "sugar", name: "Total sugars", unit: "g", group: "carb" },
  { key: "addedSugar", name: "Added sugars", unit: "g", dv: 50, group: "carb" },
  { key: "protein", name: "Protein", unit: "g", dv: 50, group: "macro" },
  { key: "vitD", name: "Vitamin D", unit: "µg", dv: 20, group: "vitamin" },
  { key: "calcium", name: "Calcium", unit: "mg", dv: 1300, group: "mineral" },
  { key: "iron", name: "Iron", unit: "mg", dv: 18, group: "mineral" },
  { key: "potassium", name: "Potassium", unit: "mg", dv: 4700, group: "mineral" },
  { key: "vitA", name: "Vitamin A", unit: "µg", dv: 900, group: "vitamin" },
  { key: "vitC", name: "Vitamin C", unit: "mg", dv: 90, group: "vitamin" },
  { key: "vitE", name: "Vitamin E", unit: "mg", dv: 15, group: "vitamin" },
  { key: "vitK", name: "Vitamin K", unit: "µg", dv: 120, group: "vitamin" },
  { key: "vitB6", name: "Vitamin B6", unit: "mg", dv: 1.7, group: "vitamin" },
  { key: "vitB12", name: "Vitamin B12", unit: "µg", dv: 2.4, group: "vitamin" },
  { key: "folate", name: "Folate", unit: "µg", dv: 400, group: "vitamin" },
  { key: "magnesium", name: "Magnesium", unit: "mg", dv: 420, group: "mineral" },
  { key: "phosphorus", name: "Phosphorus", unit: "mg", dv: 1250, group: "mineral" },
  { key: "zinc", name: "Zinc", unit: "mg", dv: 11, group: "mineral" },
  { key: "caffeine", name: "Caffeine", unit: "mg", group: "other" },
  { key: "alcohol", name: "Alcohol", unit: "g", group: "other" },
  { key: "water", name: "Water", unit: "g", group: "other" },
];

export function MacroRing({ n, size = 132 }: { n: Nutrients; size?: number }) {
  const s = macroSplit(n.protein, n.fat, n.carbs);
  const r = 44, c = 2 * Math.PI * r;
  const segs = [["mac-p", s.protein, "#D0DF43"], ["mac-f", s.fat, "#E2914D"], ["mac-c", s.carbs, "#6FC3DF"]] as const;
  let off = 0;
  return (
    <svg className="ring" viewBox="0 0 120 120" width={size} height={size} aria-label={`Protein ${s.protein}%, fat ${s.fat}%, carbs ${s.carbs}% of calories`}>
      <circle cx="60" cy="60" r={r} fill="none" stroke="var(--raise-2)" strokeWidth="14" />
      {segs.map(([k, v, col]) => { const el = <circle key={k} cx="60" cy="60" r={r} fill="none" stroke={col} strokeWidth="14" strokeDasharray={`${(v / 100) * c} ${c}`} strokeDashoffset={-off} transform="rotate(-90 60 60)" />; off += (v / 100) * c; return el; })}
      <text x="60" y="56" textAnchor="middle" fill="var(--fg)" style={{ font: "600 20px var(--mono)" }}>{n.kcal != null ? Math.round(n.kcal) : "—"}</text>
      <text x="60" y="74" textAnchor="middle" fill="var(--muted)" style={{ font: "500 10px var(--mono)" }}>kcal</text>
    </svg>
  );
}

/**
 * Calories headline + portion picker + macro ring + full nutrition label,
 * all scaled on the client from per-100 g values. The server renders the
 * first portion, so the numbers are in the HTML for search engines.
 */
export function NutritionPanel({ per100g, portions, name, defaultIndex = 0 }: { per100g: Nutrients; portions: Portion[]; name: string; defaultIndex?: number }) {
  const list = useMemo(() => [...portions, { label: "100 g", grams: 100 }], [portions]);
  const [idx, setIdx] = useState(Math.min(defaultIndex, list.length - 1));
  const [custom, setCustom] = useState<string>("");
  const g = custom && Number(custom) > 0 ? Number(custom) : list[idx].grams;
  const n = useMemo(() => { const o: Nutrients = {}; for (const [k, v] of Object.entries(per100g)) o[k as keyof Nutrients] = scale(v, g); return o; }, [per100g, g]);
  const s = macroSplit(n.protein, n.fat, n.carbs);
  const label = custom && Number(custom) > 0 ? `${custom} g` : `${list[idx].label}${list[idx].grams !== 100 ? ` (${fmt(list[idx].grams, 0)} g)` : ""}`;
  const dvPct = (k: NutrientDef) => (k.dv && n[k.key] != null ? `${Math.round(((n[k.key] as number) / k.dv) * 100)}%` : "");
  const row = (k: NutrientDef, sub = false) => (n[k.key] == null ? null : (
    <tr key={k.key} className={sub ? "sub" : undefined}><td>{k.name}</td><td className="v">{amt(n[k.key], k.unit)}</td><td className="dv">{dvPct(k)}</td></tr>
  ));
  const by = (key: string) => DEFS.find((d) => d.key === key)!;
  return (
    <div className="card">
      <div className="hero-kcal"><span className="num">{n.kcal != null ? fmt(Math.round(n.kcal), 0) : "—"}</span><span className="unit">kcal in {label} of {name}</span></div>
      <div className="portion" role="group" aria-label="Portion">
        {list.map((p, i) => <button key={p.label + p.grams} type="button" aria-pressed={!custom && i === idx} onClick={() => { setIdx(i); setCustom(""); }}>{p.label}</button>)}
        <label className="custom"><input inputMode="decimal" value={custom} placeholder="any" onChange={(e) => setCustom(e.target.value.replace(/[^0-9.]/g, ""))} aria-label="Custom grams" /> g</label>
      </div>
      <div className="macros">
        <MacroRing n={n} />
        <div className="mlist">
          <div><i className="mac-p" /><span>Protein</span><small>{amt(n.protein, "g")}</small><span className="pct">{s.protein}%</span></div>
          <div><i className="mac-f" /><span>Fat</span><small>{amt(n.fat, "g")}</small><span className="pct">{s.fat}%</span></div>
          <div><i className="mac-c" /><span>Carbs</span><small>{amt(n.carbs, "g")}</small><span className="pct">{s.carbs}%</span></div>
          {n.fiber != null && <div><i style={{ background: "var(--raise-2)" }} /><span>Fiber</span><small>{amt(n.fiber, "g")}</small><span className="pct" /></div>}
        </div>
      </div>
      <div className="label">
        <h3>Nutrition Facts</h3>
        <div className="lsub">Serving size {label} · {n.kcal != null ? `${Math.round(n.kcal)} calories` : ""}</div>
        <table>
          <tbody>
            <tr className="grp"><td colSpan={2}>Amount per serving</td><td className="dv">% DV*</td></tr>
            {row(by("fat"))}{row(by("satFat"), true)}{row(by("transFat"), true)}{row(by("monoFat"), true)}{row(by("polyFat"), true)}
            {row(by("cholesterol"))}{row(by("sodium"))}
            {row(by("carbs"))}{row(by("fiber"), true)}{row(by("sugar"), true)}{row(by("addedSugar"), true)}
            <tr className="thick"><td>Protein</td><td className="v">{amt(n.protein, "g")}</td><td className="dv">{dvPct(by("protein"))}</td></tr>
            {DEFS.filter((d) => d.group === "vitamin" || d.group === "mineral").filter((d) => d.key !== "sodium").map((d) => row(d))}
            {DEFS.filter((d) => d.group === "other").map((d) => row(d))}
          </tbody>
        </table>
        <p className="lfoot">* Percent Daily Values are based on a 2,000 calorie diet. Values per {label}, scaled from laboratory figures per 100 g.</p>
      </div>
    </div>
  );
}
