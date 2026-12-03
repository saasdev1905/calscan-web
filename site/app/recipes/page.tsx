import type { Metadata } from "next";
import Link from "next/link";
import { getRecipes } from "@/lib/api";
import { itemListNode, JsonLd, pageGraph } from "@/lib/seo";
import { ProBand } from "@/components/Blocks";

export const revalidate = 600;
export async function generateMetadata({ searchParams }: { searchParams: Promise<{ category?: string; area?: string }> }): Promise<Metadata> {
  const { category, area } = await searchParams;
  const f = category ?? area;
  return { title: f ? `${f} recipes with calories per serving` : "Recipes with calories and nutrition per serving", description: "Home-cooking recipes with ingredients, steps and an estimated nutrition label per serving, built from USDA food data.", alternates: { canonical: f ? `/recipes?${category ? "category" : "area"}=${encodeURIComponent(f)}` : "/recipes" } };
}

export default async function Recipes({ searchParams }: { searchParams: Promise<{ category?: string; area?: string }> }) {
  const { category, area } = await searchParams;
  const all = (await getRecipes())?.data ?? [];
  const cats = [...new Set(all.map((r) => r.category))].sort(), areas = [...new Set(all.map((r) => r.area))].filter((a) => a !== "Unknown").sort();
  const list = all.filter((r) => (!category || r.category.toLowerCase() === category.toLowerCase()) && (!area || r.area.toLowerCase() === area.toLowerCase()));
  const path = category ? `/recipes?category=${encodeURIComponent(category)}` : area ? `/recipes?area=${encodeURIComponent(area)}` : "/recipes";
  return (
    <div className="gutter page"><div className="wrap">
      <JsonLd data={pageGraph({ path, title: "Recipes", description: "Recipes with nutrition", crumbs: [{ name: "Recipes", path: "/recipes" }], extra: [itemListNode(path, "Recipes", list.slice(0, 100).map((r) => ({ name: r.name, path: `/recipes/${r.slug}` })))] })} />
      <nav className="crumbs" aria-label="Breadcrumb"><Link href="/">Home</Link><span>/</span><span>Recipes</span></nav>
      <div className="shead" style={{ marginTop: 18 }}><div><div className="eyebrow">recipes_with_nutrition</div><h1 style={{ fontSize: "clamp(32px,4.5vw,48px)" }}>{category ?? area ?? "Recipes"}{category || area ? " recipes" : ""}</h1><p>{list.length} recipes. Where we can match at least 70% of the ingredients to our food database, the page shows an estimated nutrition label per serving.</p></div></div>
      <div className="filters"><Link href="/recipes" aria-current={!category && !area ? "page" : undefined}>All</Link>{cats.map((c) => <Link key={c} href={`/recipes?category=${encodeURIComponent(c)}`} aria-current={category === c ? "page" : undefined}>{c}</Link>)}</div>
      <div className="filters">{areas.map((a) => <Link key={a} href={`/recipes?area=${encodeURIComponent(a)}`} aria-current={area === a ? "page" : undefined}>{a}</Link>)}</div>
      <div className="rgrid">{list.map((x) => (
        <Link key={x.slug} className="rcard" href={`/recipes/${x.slug}`}>{x.image ? <img src={x.image} alt="" loading="lazy" /> : <div className="ph">{x.name[0]}</div>}<div><b>{x.name}</b><small>{x.area !== "Unknown" ? `${x.area} · ` : ""}{x.category}{x.nutrition ? ` · ${Math.round(x.nutrition.perServing.kcal ?? 0)} kcal/serving` : ""}</small></div></Link>
      ))}</div>
      <ProBand product="recipes" />
    </div></div>
  );
}
