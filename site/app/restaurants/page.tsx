import type { Metadata } from "next";
import Link from "next/link";
import { getRestaurants } from "@/lib/api";
import { itemListNode, JsonLd, pageGraph } from "@/lib/seo";
import { ProBand } from "@/components/Blocks";

export const revalidate = 3600;
export const metadata: Metadata = { title: "Restaurant calories: menu nutrition for fast-food chains", description: "Calories, fat, carbs, protein and sodium for every menu item at the chains, per actual serving, from USDA lab analyses and the chains' own nutrition documents.", alternates: { canonical: "/restaurants" } };

export default async function Restaurants() {
  const list = (await getRestaurants())?.data ?? [];
  return (
    <div className="gutter page"><div className="wrap">
      <JsonLd data={pageGraph({ path: "/restaurants", title: "Restaurant calories", description: metadata.description as string, crumbs: [{ name: "Restaurants", path: "/restaurants" }], extra: [itemListNode("/restaurants", "Restaurants", list.map((r) => ({ name: r.name, path: `/restaurants/${r.slug}` })))] })} />
      <nav className="crumbs" aria-label="Breadcrumb"><Link href="/">Home</Link><span>/</span><span>Restaurants</span></nav>
      <div className="shead" style={{ marginTop: 18 }}><div><div className="eyebrow">menu_nutrition</div><h1 style={{ fontSize: "clamp(32px,4.5vw,48px)" }}>Restaurant calories</h1><p>Every item on the menu with calories and macros, taken from each chain&apos;s official nutrition guide and dated.</p></div></div>
      {list.length ? <div className="sectors">{list.map((r) => <Link key={r.slug} className="sector" href={`/restaurants/${r.slug}`}><b>{r.name}</b><p>{r.items} menu items · {r.country}</p><small>Menu →</small></Link>)}</div>
        : <div className="card empty">Restaurant menus are being added chain by chain. In the meantime, scan the meal itself with CalScan Pro.</div>}
      <ProBand product="scan" title="Eating out? Scan the plate." />
    </div></div>
  );
}
