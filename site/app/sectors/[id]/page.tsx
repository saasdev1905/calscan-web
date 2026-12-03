import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ProBand } from "@/components/Blocks";
import { getSector, getSectors, soft } from "@/lib/api";
import { itemListNode, JsonLd, pageGraph } from "@/lib/seo";
import { fmt } from "@/lib/format";

export const revalidate = 600;
export async function generateStaticParams() { return ((await soft(getSectors()))?.data ?? []).map((s) => ({ id: s.id })); }

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const r = await getSector(id);
  if (!r) return { title: "Not found", robots: { index: false } };
  const { sector, foods } = r.data;
  return { title: `${sector.name}: calories and nutrition for ${foods.length} foods`, description: `Calories, protein, fat and carbs per 100 g for every ${sector.name.toLowerCase()} food on CalScan, sortable and compared.`, alternates: { canonical: `/sectors/${sector.id}` } };
}

export default async function SectorPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const r = await getSector(id);
  if (!r) notFound();
  const { sector, foods } = r.data;
  const sorted = [...foods].sort((a, b) => (a.per100g.kcal ?? 0) - (b.per100g.kcal ?? 0));
  const avg = (k: "kcal" | "protein" | "fat" | "carbs") => foods.length ? foods.reduce((s, f) => s + (f.per100g[k] ?? 0), 0) / foods.length : 0;
  const path = `/sectors/${sector.id}`;
  return (
    <div className="gutter page"><div className="wrap">
      <JsonLd data={pageGraph({ path, title: `${sector.name} calories`, description: sector.blurb, crumbs: [{ name: "Food groups", path: "/sectors" }, { name: sector.name, path }], extra: [itemListNode(path, sector.name, foods.map((f) => ({ name: f.name, path: `/calories/${f.slug}` })))] })} />
      <nav className="crumbs" aria-label="Breadcrumb"><Link href="/">Home</Link><span>/</span><Link href="/sectors">Food groups</Link><span>/</span><span>{sector.name}</span></nav>
      <div className="shead" style={{ marginTop: 18 }}><div><div className="eyebrow">food_group</div><h1 style={{ fontSize: "clamp(32px,4.5vw,48px)" }}>{sector.name}: calories &amp; nutrition</h1><p>{sector.blurb}</p></div></div>
      <div className="tiles">
        <div className="tile"><span className="lbl">Foods</span><span className="big">{foods.length}</span></div>
        <div className="tile"><span className="lbl">Average calories</span><span className="big">{fmt(avg("kcal"), 0)}</span><span className="sub" style={{ color: "var(--muted)" }}>per 100 g</span></div>
        <div className="tile"><span className="lbl">Lightest</span><span className="big" style={{ fontSize: 20 }}>{sorted[0]?.name ?? "—"}</span><span className="sub" style={{ color: "var(--up)" }}>{sorted[0] ? `${Math.round(sorted[0].per100g.kcal ?? 0)} kcal` : ""}</span></div>
        <div className="tile"><span className="lbl">Heaviest</span><span className="big" style={{ fontSize: 20 }}>{sorted.at(-1)?.name ?? "—"}</span><span className="sub" style={{ color: "var(--down)" }}>{sorted.at(-1) ? `${Math.round(sorted.at(-1)!.per100g.kcal ?? 0)} kcal` : ""}</span></div>
      </div>
      <div className="card tbl"><table className="mini" style={{ minWidth: 640 }}>
        <thead><tr><th>Food</th><th>Calories</th><th>Protein</th><th>Fat</th><th>Carbs</th><th>Fiber</th><th>Sugar</th></tr></thead>
        <tbody>{sorted.map((f) => <tr key={f.slug}><td><Link href={`/calories/${f.slug}`} style={{ color: "var(--fg)", fontFamily: "var(--sans)", fontWeight: 600 }}>{f.name}</Link></td><td style={{ color: "var(--gold)" }}>{Math.round(f.per100g.kcal ?? 0)}</td><td>{fmt(f.per100g.protein ?? 0, 1)} g</td><td>{fmt(f.per100g.fat ?? 0, 1)} g</td><td>{fmt(f.per100g.carbs ?? 0, 1)} g</td><td>{f.per100g.fiber != null ? `${fmt(f.per100g.fiber, 1)} g` : "—"}</td><td>{f.per100g.sugar != null ? `${fmt(f.per100g.sugar, 1)} g` : "—"}</td></tr>)}</tbody>
      </table></div>
      <p className="meta" style={{ marginTop: 10 }}>All values per 100 g, sorted by calories. Source: USDA FoodData Central.</p>
      <div className="explain" style={{ marginTop: 28 }}>
        <h2>About {sector.name.toLowerCase()} and calories</h2>
        <p>The {foods.length} {sector.name.toLowerCase()} foods on CalScan range from {sorted[0]?.name.toLowerCase()} at {Math.round(sorted[0]?.per100g.kcal ?? 0)} kcal per 100 g to {sorted.at(-1)?.name.toLowerCase()} at {Math.round(sorted.at(-1)?.per100g.kcal ?? 0)} kcal. The group averages {fmt(avg("kcal"), 0)} kcal, {fmt(avg("protein"), 1)} g protein, {fmt(avg("fat"), 1)} g fat and {fmt(avg("carbs"), 1)} g carbohydrates per 100 g.</p>
        <p>Click any food for calories by portion, the full nutrition label and a comparison with the rest of the group.</p>
      </div>
      <ProBand product="scan" />
    </div></div>
  );
}
