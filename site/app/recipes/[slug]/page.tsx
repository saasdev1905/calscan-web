import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getFoods, getRecipe, getRecipes, SITE_URL, soft } from "@/lib/api";
import { JsonLd, nutritionNode, pageGraph, Updated } from "@/lib/seo";
import { MacroRing } from "@/components/Nutrition";
import { ProBand } from "@/components/Blocks";
import { amt, fmt } from "@/lib/format";

export const revalidate = 600;
export const dynamicParams = true;
export async function generateStaticParams() { return ((await soft(getRecipes()))?.data ?? []).slice(0, 100).map((r) => ({ slug: r.slug })); }

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const r = await getRecipe(slug);
  if (!r) return { title: "Recipe not found", robots: { index: false } };
  const x = r.data, k = x.nutrition?.perServing.kcal;
  return { title: `${x.name} recipe${k != null ? `: ${Math.round(k)} calories per serving` : ""}`, description: `${x.name} (${x.area !== "Unknown" ? `${x.area}, ` : ""}${x.category}): ${x.ingredients.length} ingredients, ${x.steps.length} steps${k != null ? `, about ${Math.round(k)} kcal, ${fmt(x.nutrition!.perServing.protein ?? 0, 0)} g protein per serving` : ""}.`, alternates: { canonical: `/recipes/${x.slug}` }, openGraph: { title: x.name, url: `${SITE_URL}/recipes/${x.slug}`, ...(x.image ? { images: [{ url: x.image }] } : {}) } };
}

const norm = (s: string) => s.toLowerCase().replace(/[^a-z ]/g, " ").replace(/\s+/g, " ").trim();

export default async function RecipePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const [r, all] = await Promise.all([getRecipe(slug), soft(getFoods())]);
  if (!r) notFound();
  const x = r.data, n = x.nutrition, path = `/recipes/${x.slug}`;
  const foods = all?.data ?? [];
  const link = (ing: string) => { const q = norm(ing); return foods.find((f) => norm(f.name) === q || q === norm(f.name) + "s") ?? foods.find((f) => q.includes(norm(f.name)) && norm(f.name).length >= 4) ?? null; };
  return (
    <div className="gutter page"><div className="wrap">
      <JsonLd data={pageGraph({ path, title: x.name, description: `${x.name} recipe with nutrition`, modified: x.updatedAt, crumbs: [{ name: "Recipes", path: "/recipes" }, { name: x.name, path }],
        extra: [{ "@type": "Recipe", "@id": `${SITE_URL}${path}#recipe`, name: x.name, ...(x.image ? { image: x.image } : {}), recipeCategory: x.category, ...(x.area !== "Unknown" ? { recipeCuisine: x.area } : {}), keywords: x.tags.join(", "), recipeIngredient: x.ingredients.map((i) => `${i.measure} ${i.name}`.trim()), recipeInstructions: x.steps.map((s) => ({ "@type": "HowToStep", text: s })), ...(n ? { recipeYield: `${n.servings} servings`, nutrition: nutritionNode(n.perServing, "1 serving") } : {}), author: { "@type": "Organization", name: x.source } }] })} />
      <nav className="crumbs" aria-label="Breadcrumb"><Link href="/">Home</Link><span>/</span><Link href="/recipes">Recipes</Link><span>/</span><Link href={`/recipes?category=${encodeURIComponent(x.category)}`}>{x.category}</Link><span>/</span><span>{x.name}</span></nav>
      <div className="foodhead">
        {x.image ? <img src={x.image} alt="" width={72} height={72} /> : null}
        <div><h1>{x.name}</h1><div className="sub">{n && <span className="chip gold">{Math.round(n.perServing.kcal ?? 0)} kcal / serving</span>}<span>{[x.area !== "Unknown" ? x.area : null, x.category, `${x.ingredients.length} ingredients`].filter(Boolean).join(" · ")}</span><Updated iso={x.updatedAt} /></div></div>
      </div>
      <div className="foodgrid">
        <div>
          <div className="card"><h4 className="panel-h">ingredients</h4><ul className="ingr">{x.ingredients.map((i, k) => { const f = link(i.name); return <li key={k}>{f ? <Link href={`/calories/${f.slug}`}>{i.name}</Link> : i.name}<span>{i.measure}</span></li>; })}</ul></div>
          <div className="card" style={{ marginTop: 16 }}><h4 className="panel-h">method</h4><ol className="steps">{x.steps.map((s, k) => <li key={k}>{s}</li>)}</ol></div>
          {x.sourceUrl && <p className="meta" style={{ marginTop: 12 }}>Recipe via {x.source}{x.sourceUrl ? <> · <a href={x.sourceUrl} target="_blank" rel="nofollow noopener" style={{ textDecoration: "underline" }}>original source</a></> : null}</p>}
        </div>
        <aside className="side">
          {n ? (
            <div className="card">
              <h4 className="panel-h">nutrition_per_serving</h4>
              <div className="macros" style={{ borderTop: 0, paddingTop: 4 }}><MacroRing n={n.perServing} /><div className="mlist">
                <div><i className="mac-p" /><span>Protein</span><small>{amt(n.perServing.protein)}</small><span className="pct" /></div>
                <div><i className="mac-f" /><span>Fat</span><small>{amt(n.perServing.fat)}</small><span className="pct" /></div>
                <div><i className="mac-c" /><span>Carbs</span><small>{amt(n.perServing.carbs)}</small><span className="pct" /></div>
                {n.perServing.fiber != null && <div><i style={{ background: "var(--raise-2)" }} /><span>Fiber</span><small>{amt(n.perServing.fiber)}</small><span className="pct" /></div>}
                {n.perServing.sodium != null && <div><i style={{ background: "var(--raise-2)" }} /><span>Sodium</span><small>{amt(n.perServing.sodium, "mg")}</small><span className="pct" /></div>}
              </div></div>
              <p className="lfoot" style={{ padding: "0 20px 16px", margin: 0 }}>Estimate assuming {n.servings} servings (the source does not state a yield); {n.matched} of {n.of} ingredients matched to USDA foods, seasonings counted as zero. Unmatched minor ingredients are not counted; a recipe with an unmatched calorie-dense ingredient gets no label.</p>
            </div>
          ) : (
            <div className="card" style={{ padding: 20 }}><div className="eyebrow">nutrition</div><p style={{ margin: "8px 0 0", color: "var(--fg-2)" }}>We could not match enough of this recipe&apos;s ingredients to publish an honest estimate. Recipe Pro lets you set each ingredient by hand and get a full label.</p><Link className="btn pit" href="/pro/recipes" style={{ marginTop: 12 }}>Analyse with Recipe Pro</Link></div>
          )}
          {r.related.length > 0 && <div className="card"><h4 className="panel-h">more_{x.category.toLowerCase()}</h4><div style={{ padding: "0 0 6px" }}>{r.related.map((y) => <Link key={y.slug} className="foodrow" href={`/recipes/${y.slug}`}>{y.image ? <img src={y.image} alt="" width={40} height={40} /> : <span className="glyph">{y.name[0]}</span>}<span><b>{y.name}</b><small>{y.area !== "Unknown" ? y.area : y.category}</small></span><span className="k">{y.nutrition ? `${Math.round(y.nutrition.perServing.kcal ?? 0)} kcal` : ""}</span><span className="p" /></Link>)}</div></div>}
        </aside>
      </div>
      <ProBand product="recipes" />
    </div></div>
  );
}
