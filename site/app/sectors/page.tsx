import type { Metadata } from "next";
import Link from "next/link";
import { getSectors } from "@/lib/api";
import { itemListNode, JsonLd, pageGraph } from "@/lib/seo";

export const revalidate = 600;
export const metadata: Metadata = { title: "Food groups: calories by category", description: "Browse calories and nutrition facts by food group: fruits, vegetables, meat, poultry, seafood, dairy, grains, legumes, nuts, sweets, drinks and fast food.", alternates: { canonical: "/sectors" } };

export default async function Sectors() {
  const sectors = (await getSectors())?.data ?? [];
  return (
    <div className="gutter page"><div className="wrap">
      <JsonLd data={pageGraph({ path: "/sectors", title: "Food groups", description: metadata.description as string, crumbs: [{ name: "Food groups", path: "/sectors" }], extra: [itemListNode("/sectors", "Food groups", sectors.map((s) => ({ name: s.name, path: `/sectors/${s.id}` })))] })} />
      <nav className="crumbs" aria-label="Breadcrumb"><Link href="/">Home</Link><span>/</span><span>Food groups</span></nav>
      <div className="shead" style={{ marginTop: 18 }}><div><div className="eyebrow">food_groups</div><h1 style={{ fontSize: "clamp(32px,4.5vw,48px)" }}>Food groups</h1><p>Every whole food on CalScan belongs to one group. Open a group to compare its foods side by side.</p></div></div>
      <div className="sectors">{sectors.filter((x) => (x.count ?? 0) > 0).map((x) => <Link key={x.id} className="sector" href={`/sectors/${x.id}`}><b>{x.name}</b><p>{x.blurb}</p><small>{x.count ?? 0} foods →</small></Link>)}</div>
    </div></div>
  );
}
