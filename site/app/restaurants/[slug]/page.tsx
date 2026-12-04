import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getRestaurant, getRestaurants, soft } from "@/lib/api";
import { itemListNode, JsonLd, pageGraph, Updated } from "@/lib/seo";
import { ProBand } from "@/components/Blocks";
import { fmt } from "@/lib/format";

export const revalidate = 3600;
export async function generateStaticParams() { return ((await soft(getRestaurants()))?.data ?? []).map((r) => ({ slug: r.slug })); }
export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const r = await getRestaurant(slug);
  if (!r) return { title: "Not found", robots: { index: false } };
  return { title: `${r.data.name} calories: full menu nutrition (${r.data.items.length} items)`, description: `Calories, fat, carbs, protein and sodium for ${r.data.items.length} ${r.data.name} menu items, from ${r.data.source}.`, alternates: { canonical: `/restaurants/${slug}` } };
}

export default async function RestaurantPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const r = await getRestaurant(slug);
  if (!r) notFound();
  const x = r.data, path = `/restaurants/${x.slug}`;
  const cats = [...new Set(x.items.map((i) => i.category))];
  const light = [...x.items].sort((a, b) => (a.nutrients.kcal ?? 0) - (b.nutrients.kcal ?? 0));
  return (
    <div className="gutter page"><div className="wrap">
      <JsonLd data={pageGraph({ path, title: `${x.name} calories`, description: `Menu nutrition for ${x.name}`, modified: x.updatedAt, crumbs: [{ name: "Restaurants", path: "/restaurants" }, { name: x.name, path }], extra: [itemListNode(path, `${x.name} menu`, x.items.slice(0, 200).map((i) => ({ name: i.name, path: `${path}/${i.slug}` })))] })} />
      <nav className="crumbs" aria-label="Breadcrumb"><Link href="/">Home</Link><span>/</span><Link href="/restaurants">Restaurants</Link><span>/</span><span>{x.name}</span></nav>
      <div className="shead" style={{ marginTop: 18 }}><div><div className="eyebrow">menu_nutrition</div><h1 style={{ fontSize: "clamp(32px,4.5vw,48px)" }}>{x.name} calories &amp; nutrition</h1><p>{x.items.length} menu items from {x.source}{x.sourceUrl ? <> (<a href={x.sourceUrl} target="_blank" rel="nofollow noopener" style={{ textDecoration: "underline" }}>source</a>)</> : null}. Lightest: {light[0]?.name} ({Math.round(light[0]?.nutrients.kcal ?? 0)} kcal). Heaviest: {light.at(-1)?.name} ({Math.round(light.at(-1)?.nutrients.kcal ?? 0)} kcal).</p></div><Updated iso={x.updatedAt} /></div>
      <div className="filters">{cats.map((c) => <a key={c} href={`#${c.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`}>{c}</a>)}</div>
      {cats.map((c) => (
        <section key={c} id={c.toLowerCase().replace(/[^a-z0-9]+/g, "-")} className="blk" style={{ paddingBlock: "22px 0" }}>
          <h2 style={{ fontSize: 24, margin: "0 0 12px" }}>{c}</h2>
          <div className="card tbl"><table className="mini" style={{ minWidth: 640 }}>
            <thead><tr><th>Item</th><th>Serving</th><th>Calories</th><th>Fat</th><th>Carbs</th><th>Protein</th><th>Sodium</th></tr></thead>
            <tbody>{x.items.filter((i) => i.category === c).map((i) => <tr key={i.slug} id={i.slug}><td style={{ fontFamily: "var(--sans)", fontWeight: 600, whiteSpace: "normal" }}><Link href={`/restaurants/${x.slug}/${i.slug}`} style={{ color: "var(--fg)" }}>{i.name}</Link></td><td style={{ color: "var(--muted)" }}>{i.serving}</td><td style={{ color: "var(--gold)" }}>{Math.round(i.nutrients.kcal ?? 0)}</td><td>{i.nutrients.fat != null ? `${fmt(i.nutrients.fat, 0)} g` : "—"}</td><td>{i.nutrients.carbs != null ? `${fmt(i.nutrients.carbs, 0)} g` : "—"}</td><td>{i.nutrients.protein != null ? `${fmt(i.nutrients.protein, 0)} g` : "—"}</td><td>{i.nutrients.sodium != null ? `${fmt(i.nutrients.sodium, 0)} mg` : "—"}</td></tr>)}</tbody>
          </table></div>
        </section>
      ))}
      <ProBand product="scan" title="Ordered something that isn't on the list?" />
    </div></div>
  );
}
