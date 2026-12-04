import type { Metadata } from "next";
import Link from "next/link";
import { FoodRows, ProBand } from "@/components/Blocks";
import { getFoods, getSectors, soft } from "@/lib/api";
import { itemListNode, JsonLd, pageGraph, Updated } from "@/lib/seo";

export const revalidate = 600;
/** Each goal needs a real threshold, not just a sort: a 1-kcal tea has a great protein-per-calorie ratio and no protein. */
const GOALS: Record<string, { h1: string; desc: string; sort: (a: any, b: any) => number; filter?: (f: any) => boolean }> = {
  "high-protein": { h1: "High-protein foods", desc: "Foods with at least 10 g protein per 100 g, ranked by protein per 100 calories, from USDA data.", sort: (a, b) => (b.protein / b.kcal) - (a.protein / a.kcal), filter: (f) => f.protein != null && f.protein >= 10 && f.kcal > 0 },
  "low-calorie": { h1: "Low-calorie foods", desc: "Whole foods under 60 kcal per 100 g, lightest first.", sort: (a, b) => a.kcal - b.kcal || a.rank - b.rank, filter: (f) => f.kcal != null && f.kcal <= 60 && f.sector !== "drinks" },
  "high-fiber": { h1: "High-fiber foods", desc: "Foods with at least 3 g fiber per 100 g, ranked by fiber.", sort: (a, b) => (b.fiber ?? 0) - (a.fiber ?? 0), filter: (f) => (f.fiber ?? 0) >= 3 },
  "low-carb": { h1: "Low-carb foods", desc: "Foods with 10 g carbohydrate or less per 100 g (oils and drinks excluded), ranked by carbs then protein.", sort: (a, b) => (a.carbs ?? 0) - (b.carbs ?? 0) || (b.protein ?? 0) - (a.protein ?? 0), filter: (f) => f.carbs != null && f.carbs <= 10 && f.kcal >= 30 && f.sector !== "fats-oils" && f.sector !== "drinks" },
  "low-fat": { h1: "Low-fat foods", desc: "Foods with 3 g fat or less per 100 g (drinks excluded), ranked by fat then protein.", sort: (a, b) => (a.fat ?? 0) - (b.fat ?? 0) || (b.protein ?? 0) - (a.protein ?? 0), filter: (f) => f.fat != null && f.fat <= 3 && f.kcal >= 30 && f.sector !== "drinks" },
  "low-sugar": { h1: "Low-sugar foods", desc: "Foods with 2 g sugar or less per 100 g (drinks excluded), ranked by sugar then protein.", sort: (a, b) => (a.sugar ?? 0) - (b.sugar ?? 0) || (b.protein ?? 0) - (a.protein ?? 0), filter: (f) => f.sugar != null && f.sugar <= 2 && f.kcal >= 30 && f.sector !== "drinks" },
};

export async function generateMetadata({ searchParams }: { searchParams: Promise<{ goal?: string }> }): Promise<Metadata> {
  const { goal } = await searchParams;
  const g = goal && GOALS[goal];
  return g ? { title: `${g.h1}: ranked by USDA data`, description: g.desc, alternates: { canonical: `/calories?goal=${goal}` } }
    : { title: "Calories in foods: every whole food, A to Z", description: "Calories and nutrition facts per 100 g and per portion for hundreds of whole foods, from USDA FoodData Central.", alternates: { canonical: "/calories" } };
}

export default async function Calories({ searchParams }: { searchParams: Promise<{ goal?: string }> }) {
  const { goal } = await searchParams;
  const [r, s] = await Promise.all([getFoods(), soft(getSectors())]);
  const foods = r?.data ?? [], sectors = s?.data ?? [];
  const g = goal && GOALS[goal];
  let list = foods;
  if (g) {
    list = [...foods].filter(g.filter ?? (() => true)).sort(g.sort as any).slice(0, 60);
  }
  const bySector = sectors.map((x) => ({ s: x, foods: foods.filter((f) => f.sector === x.id) })).filter((x) => x.foods.length);
  const path = g ? `/calories?goal=${goal}` : "/calories";
  return (
    <div className="gutter page"><div className="wrap">
      <JsonLd data={pageGraph({ path, title: g ? g.h1 : "Calories in foods", description: g ? g.desc : "All foods on CalScan", crumbs: [{ name: "Calories", path: "/calories" }], extra: [itemListNode(path, g ? g.h1 : "Foods", list.slice(0, 100).map((f) => ({ name: f.name, path: `/calories/${f.slug}` })))] })} />
      <nav className="crumbs" aria-label="Breadcrumb"><Link href="/">Home</Link><span>/</span><span>Calories</span>{g && <><span>/</span><span>{g.h1}</span></>}</nav>
      <div className="shead" style={{ marginTop: 18 }}><div><div className="eyebrow">{g ? "ranked_list" : "all_foods"}</div><h1 style={{ fontSize: "clamp(32px,4.5vw,48px)" }}>{g ? g.h1 : "Calories in foods"}</h1><p>{g ? g.desc : `${foods.length} whole foods with laboratory-measured nutrition data. Pick a food for calories per portion, macros and the full label.`}</p></div><Updated iso={r?.meta.updatedAt} /></div>
      <div className="filters">{Object.entries(GOALS).map(([k, v]) => <Link key={k} href={`/calories?goal=${k}`} aria-current={goal === k ? "page" : undefined}>{v.h1}</Link>)}</div>
      {g ? <FoodRows foods={list} /> : bySector.map(({ s, foods }) => (
        <section key={s.id} className="blk" style={{ paddingBlock: "22px 0" }}>
          <div className="shead" style={{ marginBottom: 12 }}><div><h2 style={{ fontSize: 24 }}><Link href={`/sectors/${s.id}`}>{s.name}</Link></h2><p>{s.blurb}</p></div><Link className="meta" href={`/sectors/${s.id}`}>{foods.length} foods →</Link></div>
          <FoodRows foods={foods.slice(0, 8)} />
        </section>
      ))}
      <ProBand product="scan" />
    </div></div>
  );
}
