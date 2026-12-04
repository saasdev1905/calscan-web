import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getRestaurant, getRestaurants, soft } from "@/lib/api";
import { JsonLd, nutritionNode, pageGraph, Updated, faqNode } from "@/lib/seo";
import { NutritionPanel } from "@/components/Nutrition";
import { Faq, ProBand } from "@/components/Blocks";
import { fmt } from "@/lib/format";

export const revalidate = 3600;
export const dynamicParams = true;
export async function generateStaticParams() {
  // top chains' items are pre-built; the rest render on first visit
  const list = ((await soft(getRestaurants()))?.data ?? []).slice(0, 6);
  const out: { slug: string; item: string }[] = [];
  for (const r of list) { const full = await soft(getRestaurant(r.slug)); for (const i of full?.data.items ?? []) out.push({ slug: r.slug, item: i.slug }); }
  return out;
}

const grams = (serving: string) => Number(serving.match(/\((\d+(?:\.\d+)?) g\)/)?.[1] ?? 0);

export async function generateMetadata({ params }: { params: Promise<{ slug: string; item: string }> }): Promise<Metadata> {
  const { slug, item } = await params;
  const r = await getRestaurant(slug);
  const i = r?.data.items.find((x) => x.slug === item);
  if (!r || !i) return { title: "Not found", robots: { index: false } };
  const n = i.nutrients;
  return { title: `${r.data.name} ${i.name} calories: ${Math.round(n.kcal ?? 0)} kcal, ${fmt(n.protein ?? 0, 0)} g protein`, description: `A ${r.data.name} ${i.name} (${i.serving}) has ${Math.round(n.kcal ?? 0)} calories, ${fmt(n.fat ?? 0, 0)} g fat, ${fmt(n.carbs ?? 0, 0)} g carbs, ${fmt(n.protein ?? 0, 0)} g protein and ${fmt(n.sodium ?? 0, 0)} mg sodium. Full nutrition facts and lighter swaps.`, alternates: { canonical: `/restaurants/${slug}/${item}` } };
}

export default async function RestaurantItemPage({ params }: { params: Promise<{ slug: string; item: string }> }) {
  const { slug, item } = await params;
  const r = await getRestaurant(slug);
  const i = r?.data.items.find((x) => x.slug === item);
  if (!r || !i) notFound();
  const x = r.data, path = `/restaurants/${x.slug}/${i.slug}`, g = grams(i.serving) || 100;
  const per100g = Object.fromEntries(Object.entries(i.nutrients).map(([k, v]) => [k, (v as number) * 100 / g]));
  const same = x.items.filter((y) => y.category === i.category && y.slug !== i.slug).sort((a, b) => (a.nutrients.kcal ?? 0) - (b.nutrients.kcal ?? 0));
  const lighter = same.filter((y) => (y.nutrients.kcal ?? 0) < (i.nutrients.kcal ?? 0)).slice(-4).reverse();
  const kcal = Math.round(i.nutrients.kcal ?? 0), pro = fmt(i.nutrients.protein ?? 0, 0);
  const faq: [string, string][] = [
    [`How many calories are in a ${x.name} ${i.name}?`, `${kcal} calories per ${i.serving}, with ${fmt(i.nutrients.fat ?? 0, 0)} g fat, ${fmt(i.nutrients.carbs ?? 0, 0)} g carbs and ${pro} g protein, according to ${x.source}.`],
    [`How much sodium is in a ${i.name}?`, i.nutrients.sodium != null ? `${fmt(i.nutrients.sodium, 0)} mg, which is ${Math.round((i.nutrients.sodium / 2300) * 100)}% of the 2,300 mg daily limit.` : "Sodium is not reported for this item."],
    [`Is there a lighter option at ${x.name}?`, lighter.length ? `${lighter.map((y) => `${y.name} (${Math.round(y.nutrients.kcal ?? 0)} kcal)`).join(", ")} are lower-calorie choices in the same category.` : `This is already among the lightest items in its category at ${x.name}.`],
  ];
  return (
    <div className="gutter page"><div className="wrap">
      <JsonLd data={pageGraph({ path, title: `${x.name} ${i.name} calories`, description: `${kcal} calories per ${i.serving}`, modified: x.updatedAt, crumbs: [{ name: "Restaurants", path: "/restaurants" }, { name: x.name, path: `/restaurants/${x.slug}` }, { name: i.name, path }], extra: [faqNode(path, faq), { "@type": "MenuItem", "@id": `https://calscanai.app${path}#item`, name: i.name, nutrition: nutritionNode(i.nutrients, i.serving), offers: { "@type": "Offer", availability: "https://schema.org/InStock" } }] })} />
      <nav className="crumbs" aria-label="Breadcrumb"><Link href="/">Home</Link><span>/</span><Link href="/restaurants">Restaurants</Link><span>/</span><Link href={`/restaurants/${x.slug}`}>{x.name}</Link><span>/</span><span>{i.name}</span></nav>
      <div className="shead" style={{ marginTop: 18 }}><div><div className="eyebrow">{x.name.toLowerCase().replace(/[^a-z0-9]+/g, "_")} · {i.category.toLowerCase().replace(/[^a-z0-9]+/g, "_")}</div><h1 style={{ fontSize: "clamp(30px,4.5vw,48px)" }}>{x.name} {i.name} calories &amp; nutrition</h1><p>A {i.name} at {x.name} is <b style={{ color: "var(--gold)" }}>{kcal} calories</b> per {i.serving}, with {fmt(i.nutrients.fat ?? 0, 0)} g fat, {fmt(i.nutrients.carbs ?? 0, 0)} g carbs and {pro} g protein. Values from {x.source}.</p></div><Updated iso={x.updatedAt} /></div>
      <div className="foodgrid">
        <NutritionPanel per100g={per100g} portions={[{ label: i.serving.replace(/\s*\(\d+(?:\.\d+)? g\)$/, ""), grams: g }]} name={`${x.name} ${i.name}`} />
        <div style={{ display: "grid", gap: 16, alignContent: "start" }}>
          {lighter.length > 0 && <div className="card"><h4 className="panel-h">lighter_in_{i.category.toLowerCase().replace(/[^a-z0-9]+/g, "_")}</h4><div style={{ padding: "0 0 6px" }}>{lighter.map((y) => <Link key={y.slug} className="foodrow" href={`/restaurants/${x.slug}/${y.slug}`}><span className="glyph">{y.name[0]}</span><span><b>{y.name}</b><small>{y.serving}</small></span><span className="k">{Math.round(y.nutrients.kcal ?? 0)} kcal</span><span className="p">{fmt(y.nutrients.protein ?? 0, 0)} g P</span></Link>)}</div></div>}
          <div className="card"><h4 className="panel-h">more_{i.category.toLowerCase().replace(/[^a-z0-9]+/g, "_")}</h4><div style={{ padding: "0 0 6px" }}>{same.slice(0, 8).map((y) => <Link key={y.slug} className="foodrow" href={`/restaurants/${x.slug}/${y.slug}`}><span className="glyph">{y.name[0]}</span><span><b>{y.name}</b><small>{y.serving}</small></span><span className="k">{Math.round(y.nutrients.kcal ?? 0)} kcal</span><span className="p">{fmt(y.nutrients.protein ?? 0, 0)} g P</span></Link>)}</div><div style={{ padding: "6px 20px 14px" }}><Link className="meta" href={`/restaurants/${x.slug}`}>Full {x.name} menu →</Link></div></div>
        </div>
      </div>
      <section className="blk" style={{ paddingBottom: 0 }}><div className="shead"><div><div className="eyebrow">faq</div><h2>Questions</h2></div></div><Faq qa={faq} /></section>
      <ProBand product="scan" title={`Ate something at ${x.name} that isn't listed?`} />
    </div></div>
  );
}
