import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ProBand } from "@/components/Blocks";
import { getCompare, type Food } from "@/lib/api";
import { faqNode, JsonLd, pageGraph } from "@/lib/seo";
import { amt, fmt } from "@/lib/format";

export const revalidate = 600;
const split = (pair: string) => { const m = /^([a-z0-9-]+)-vs-([a-z0-9-]+)$/.exec(pair); return m ? [m[1], m[2]] : null; };

export async function generateMetadata({ params }: { params: Promise<{ pair: string }> }): Promise<Metadata> {
  const { pair } = await params;
  const ab = split(pair);
  const r = ab ? await getCompare(ab[0], ab[1]) : null;
  if (!r) return { title: "Not found", robots: { index: false } };
  const { a, b } = r.data;
  // one canonical order per pair
  const canon = [a.slug, b.slug].sort().join("-vs-");
  return { title: `${a.name} vs ${b.name}: calories, protein, carbs and fat compared`, description: `${a.name} has ${Math.round(a.per100g.kcal ?? 0)} kcal per 100 g, ${b.name} has ${Math.round(b.per100g.kcal ?? 0)}. Side-by-side macros, fiber, sugar, vitamins and minerals.`, alternates: { canonical: `/compare/${canon}` }, robots: canon === pair ? undefined : { index: false, follow: true } };
}

const ROWS: [keyof Food["per100g"], string, "kcal" | "g" | "mg" | "µg", "low" | "high"][] = [["kcal", "Calories", "kcal", "low"], ["protein", "Protein", "g", "high"], ["fat", "Fat", "g", "low"], ["satFat", "Saturated fat", "g", "low"], ["carbs", "Carbs", "g", "low"], ["fiber", "Fiber", "g", "high"], ["sugar", "Sugar", "g", "low"], ["sodium", "Sodium", "mg", "low"], ["potassium", "Potassium", "mg", "high"], ["calcium", "Calcium", "mg", "high"], ["iron", "Iron", "mg", "high"], ["magnesium", "Magnesium", "mg", "high"], ["vitC", "Vitamin C", "mg", "high"], ["vitA", "Vitamin A", "µg", "high"]];

export default async function Compare({ params }: { params: Promise<{ pair: string }> }) {
  const { pair } = await params;
  const ab = split(pair);
  const r = ab ? await getCompare(ab[0], ab[1]) : null;
  if (!r) notFound();
  const { a, b } = r.data;
  const path = `/compare/${pair}`;
  const ka = a.per100g.kcal ?? 0, kb = b.per100g.kcal ?? 0;
  const diff = ka && kb ? Math.round((Math.abs(ka - kb) / Math.min(ka, kb)) * 100) : 0;
  const faq: [string, string][] = [
    [`Which has fewer calories, ${a.name.toLowerCase()} or ${b.name.toLowerCase()}?`, ka === kb ? `They are equal at ${Math.round(ka)} kcal per 100 g.` : `${ka < kb ? a.name : b.name} has fewer calories: ${Math.round(Math.min(ka, kb))} vs ${Math.round(Math.max(ka, kb))} kcal per 100 g, ${diff}% less.`],
    [`Which has more protein?`, `${(a.per100g.protein ?? 0) >= (b.per100g.protein ?? 0) ? a.name : b.name}: ${fmt(Math.max(a.per100g.protein ?? 0, b.per100g.protein ?? 0), 1)} g per 100 g versus ${fmt(Math.min(a.per100g.protein ?? 0, b.per100g.protein ?? 0), 1)} g.`],
  ];
  return (
    <div className="gutter page"><div className="wrap">
      <JsonLd data={pageGraph({ path, title: `${a.name} vs ${b.name}`, description: `Nutrition comparison`, crumbs: [{ name: "Compare", path: "/compare" }, { name: `${a.name} vs ${b.name}`, path }], extra: [faqNode(path, faq)] })} />
      <nav className="crumbs" aria-label="Breadcrumb"><Link href="/">Home</Link><span>/</span><Link href="/compare">Compare</Link><span>/</span><span>{a.name} vs {b.name}</span></nav>
      <div className="shead" style={{ marginTop: 18 }}><div><div className="eyebrow">side_by_side</div><h1 style={{ fontSize: "clamp(30px,4.5vw,46px)" }}>{a.name} vs {b.name}</h1><p>Per 100 g. The better value for each row (lower calories, sugar, sodium and fat; higher protein, fiber, vitamins and minerals) is highlighted.</p></div></div>
      <div className="card">
        <div className="cmp"><Link className="cmph" href={`/calories/${a.slug}`}>{a.name}</Link><span className="vs">VS</span><Link className="cmph" href={`/calories/${b.slug}`}>{b.name}</Link></div>
        {ROWS.map(([k, label, unit, better]) => { const va = a.per100g[k], vb = b.per100g[k]; if (va == null && vb == null) return null; const wa = va != null && vb != null && va !== vb ? (better === "low" ? va < vb : va > vb) : false; const wb = va != null && vb != null && va !== vb ? !wa : false; return (
          <div key={k} className="cmprow"><span className={wa ? "win" : undefined}>{amt(va, unit)}</span><span className="lbl">{label}</span><span className={wb ? "win" : undefined}>{amt(vb, unit)}</span></div>
        ); })}
      </div>
      <div className="explain" style={{ marginTop: 28 }}>
        <h2>{a.name} or {b.name}: the short version</h2>
        <p>{faq[0][1]} {faq[1][1]}{a.per100g.fiber != null && b.per100g.fiber != null ? ` For fiber, ${a.per100g.fiber >= b.per100g.fiber ? a.name : b.name} leads with ${fmt(Math.max(a.per100g.fiber, b.per100g.fiber), 1)} g per 100 g.` : ""}{a.per100g.sugar != null && b.per100g.sugar != null ? ` ${a.per100g.sugar <= b.per100g.sugar ? a.name : b.name} has less sugar (${fmt(Math.min(a.per100g.sugar, b.per100g.sugar), 1)} g vs ${fmt(Math.max(a.per100g.sugar, b.per100g.sugar), 1)} g).` : ""}</p>
        <p>Both figures come from USDA FoodData Central and describe the plain food; cooking method, brand and added ingredients change the numbers.</p>
      </div>
      <ProBand product="scan" title="Can't tell which one is on your plate?" />
    </div></div>
  );
}
