import type { Metadata } from "next";
import { foodEmoji } from "@/lib/emoji";
import Link from "next/link";
import { notFound } from "next/navigation";
import { NutritionPanel } from "@/components/Nutrition";
import { Faq, FoodRows, ProBand } from "@/components/Blocks";
import { getFood, getFoods, SITE_URL, soft } from "@/lib/api";
import { foodFaq, foodSections } from "@/lib/explain";
import { faqNode, JsonLd, nutritionNode, pageGraph, Updated } from "@/lib/seo";
import { fmt, scale } from "@/lib/format";

export const revalidate = 600;
export const dynamicParams = true;

/** Pre-build the most searched foods; the rest render on first visit and are cached. */
export async function generateStaticParams() {
  const m = await soft(getFoods());
  return (m?.data ?? []).slice(0, 150).map((f) => ({ slug: f.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const r = await getFood(slug);
  if (!r) return { title: "Food not found", robots: { index: false } };
  const f = r.data, p = f.portions[0], k = f.per100g.kcal ?? 0;
  return {
    title: `${f.name} Calories: ${Math.round(k)} kcal per 100 g${p ? `, ${Math.round((k * p.grams) / 100)} per ${p.label}` : ""}`,
    description: `${f.name} has ${Math.round(k)} calories per 100 g with ${fmt(f.per100g.protein ?? 0, 1)} g protein, ${fmt(f.per100g.fat ?? 0, 1)} g fat and ${fmt(f.per100g.carbs ?? 0, 1)} g carbs. Full nutrition facts, portions, vitamins and minerals from USDA data.`,
    alternates: { canonical: `/calories/${f.slug}` },
    openGraph: { title: `${f.name}: ${Math.round(k)} calories per 100 g`, url: `${SITE_URL}/calories/${f.slug}`, ...(f.image ? { images: [{ url: f.image }] } : {}) },
  };
}

export default async function FoodPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const [r, all] = await Promise.all([getFood(slug), soft(getFoods())]);
  if (!r) notFound();
  const f = r.data, sectorName = r.sector?.name ?? "foods";
  const p = f.portions[0];
  const sections = foodSections(f, all?.data ?? [], sectorName);
  const faq = foodFaq(f, sectorName);
  const serving = p ? { label: `${p.label} (${fmt(p.grams, 0)} g)`, g: p.grams } : { label: "100 g", g: 100 };
  const nPortion = Object.fromEntries(Object.entries(f.per100g).map(([k, v]) => [k, scale(v, serving.g)])) as typeof f.per100g;
  const url = `/calories/${f.slug}`;
  const cmp = (all?.data ?? []).filter((x) => x.sector === f.sector && x.slug !== f.slug).slice(0, 6);
  return (
    <div className="gutter page"><div className="wrap">
      <JsonLd data={pageGraph({ path: url, title: `${f.name} calories and nutrition facts`, description: `Calories, macros, vitamins and minerals in ${f.name.toLowerCase()}.`, modified: f.updatedAt,
        crumbs: [{ name: "Calories", path: "/calories" }, { name: sectorName, path: `/sectors/${f.sector}` }, { name: f.name, path: url }],
        extra: [faqNode(url, faq), { "@type": "Thing", "@id": `${SITE_URL}${url}#food`, name: f.name, description: `${f.name}: ${Math.round(f.per100g.kcal ?? 0)} kcal per 100 g`, subjectOf: { "@id": `${SITE_URL}${url}#webpage` }, additionalProperty: { "@type": "PropertyValue", name: "nutrition", value: nutritionNode(nPortion, serving.label) } }] })} />
      <nav className="crumbs" aria-label="Breadcrumb"><Link href="/">Home</Link><span>/</span><Link href="/calories">Calories</Link><span>/</span><Link href={`/sectors/${f.sector}`}>{sectorName}</Link><span>/</span><span>{f.name}</span></nav>
      <div className="foodhead">
        {f.image ? <img src={f.image} alt="" width={72} height={72} /> : null}
        <div>
          <h1>{f.name} calories &amp; nutrition facts</h1>
          <div className="sub"><span className="chip gold">{Math.round(f.per100g.kcal ?? 0)} kcal / 100 g</span><span>{f.source}{f.sourceName ? ` · “${f.sourceName}”` : ""}</span><Updated iso={f.updatedAt} /></div>
        </div>
      </div>
      <div className="foodgrid">
        <div>
          <NutritionPanel per100g={f.per100g} portions={f.portions} name={f.name.toLowerCase()} />
          {r.brief && <div className="brief"><div className="eyebrow">calscan_brief</div><p>{r.brief}</p></div>}
          <div className="explain" style={{ marginTop: 28 }}>
            {sections.map((s) => <section key={s.h}><h2>{s.h}</h2>{s.p.map((t, i) => <p key={i}>{t}</p>)}</section>)}
          </div>
        </div>
        <aside className="side">
          <div className="card"><h4 className="panel-h">similar_{sectorName.toLowerCase().replace(/[^a-z]+/g, "_")}</h4><div style={{ padding: "0 0 6px" }}>{r.related.map((x) => (
            <Link key={x.slug} className="foodrow" href={`/calories/${x.slug}`}>{x.image ? <img src={x.image} alt="" width={40} height={40} /> : <span className="glyph emo">{foodEmoji(x.slug, x.sector)}</span>}<span><b>{x.name}</b><small>per 100 g</small></span><span className="k">{x.kcal != null ? `${Math.round(x.kcal)} kcal` : "—"}</span><span className="p">{x.protein != null ? `${x.protein.toFixed(1)} g P` : ""}</span></Link>
          ))}</div></div>
          {cmp.length > 0 && <div className="card"><h4 className="panel-h">compare_{f.slug.replace(/-/g, "_")}_with</h4><div className="chips" style={{ padding: "0 16px 16px", marginTop: 0 }}>{cmp.map((x) => <Link key={x.slug} href={`/compare/${f.slug}-vs-${x.slug}`}>{f.name} vs {x.name}</Link>)}</div></div>}
          <div className="card"><h4 className="panel-h">quick_links</h4><div className="chips" style={{ padding: "0 16px 16px", marginTop: 0 }}>
            <Link href={`/sectors/${f.sector}`}>All {sectorName.toLowerCase()}</Link><Link href="/calculators/calorie-calculator">How many calories do I need?</Link><Link href="/calculators/protein-calculator">Protein target</Link><Link href="/diary">Add to my diary</Link>
          </div></div>
        </aside>
      </div>
      <ProBand product="scan" title={`Eating ${f.name.toLowerCase()} in a mixed meal?`} />
      <section className="blk" style={{ paddingBottom: 0 }}>
        <div className="shead"><div><div className="eyebrow">faq</div><h2>{f.name}: common questions</h2></div></div>
        <Faq qa={faq} />
      </section>
      {r.related.length > 0 && <section className="blk" style={{ paddingBottom: 0 }}><div className="shead"><div><div className="eyebrow">keep_exploring</div><h2>More {sectorName.toLowerCase()}</h2></div><Link className="meta" href={`/sectors/${f.sector}`}>All {sectorName.toLowerCase()} →</Link></div><FoodRows foods={r.related} /></section>}
    </div></div>
  );
}
