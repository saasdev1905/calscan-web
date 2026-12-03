import type { Metadata } from "next";
import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";
import { NutritionPanel } from "@/components/Nutrition";
import { ProBand } from "@/components/Blocks";
import { barcodeOf, getProduct, SITE_URL } from "@/lib/api";
import { productSections } from "@/lib/explain";
import { JsonLd, nutritionNode, pageGraph, Updated } from "@/lib/seo";
import { fmt } from "@/lib/format";

export const revalidate = 3600;
export const dynamicParams = true;
export async function generateStaticParams() { return []; }

async function load(slug: string) {
  const code = barcodeOf(slug);
  if (!code) return null;
  const r = await getProduct(code);
  return r ? { p: r.data, moved: r.data.slug !== slug } : null;
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const r = await load(slug);
  if (!r) return { title: "Product not found", robots: { index: false } };
  const { p } = r, k = p.per100g.kcal ?? 0;
  return {
    title: `${p.brand ? `${p.brand} ` : ""}${p.name} Nutrition Facts: ${Math.round(k)} kcal per 100 g`,
    description: `${p.name}${p.brand ? ` (${p.brand})` : ""}: ${Math.round(k)} calories per 100 g, ${fmt(p.per100g.protein ?? 0, 1)} g protein, ${fmt(p.per100g.fat ?? 0, 1)} g fat, ${fmt(p.per100g.carbs ?? 0, 1)} g carbs, ${fmt(p.per100g.sugar ?? 0, 1)} g sugar.${p.nutriScore ? ` Nutri-Score ${p.nutriScore}.` : ""} Ingredients and barcode ${p.barcode}.`,
    alternates: { canonical: `/nutrition/${p.slug}` },
    openGraph: { title: `${p.name} nutrition facts`, url: `${SITE_URL}/nutrition/${p.slug}`, ...(p.image ? { images: [{ url: p.image }] } : {}) },
  };
}

export default async function ProductPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const r = await load(slug);
  if (!r) notFound();
  if (r.moved) permanentRedirect(`/nutrition/${r.p.slug}`);
  const p = r.p, path = `/nutrition/${p.slug}`;
  const portions = p.serving ? [p.serving] : [];
  const sections = productSections(p);
  const serving = p.serving ?? { label: "100 g", grams: 100 };
  const nServ = Object.fromEntries(Object.entries(p.per100g).map(([k, v]) => [k, (v as number) * serving.grams / 100])) as typeof p.per100g;
  return (
    <div className="gutter page"><div className="wrap">
      <JsonLd data={pageGraph({ path, title: `${p.name} nutrition facts`, description: `Calories and nutrition facts for ${p.name}.`, modified: p.updatedAt, crumbs: [{ name: "Nutrition facts", path: "/nutrition" }, { name: p.name, path }],
        extra: [{ "@type": "Product", "@id": `${SITE_URL}${path}#product`, name: p.name, ...(p.brand ? { brand: { "@type": "Brand", name: p.brand } } : {}), gtin: p.barcode, ...(p.image ? { image: p.image } : {}), additionalProperty: { "@type": "PropertyValue", name: "nutrition", value: nutritionNode(nServ, serving.label) } }] })} />
      <nav className="crumbs" aria-label="Breadcrumb"><Link href="/">Home</Link><span>/</span><Link href="/nutrition">Nutrition facts</Link><span>/</span><span>{p.name}</span></nav>
      <div className="foodhead">
        {p.image ? <img src={p.image} alt="" width={72} height={72} /> : null}
        <div>
          <h1>{p.name}{p.brand ? <span style={{ color: "var(--muted)", fontWeight: 500 }}> by {p.brand}</span> : null}</h1>
          <div className="sub"><span className="chip gold">{Math.round(p.per100g.kcal ?? 0)} kcal / 100 g</span>{p.nutriScore && <span className={`chip ${"AB".includes(p.nutriScore) ? "up" : "DE".includes(p.nutriScore) ? "down" : ""}`}>Nutri-Score {p.nutriScore}</span>}{p.novaGroup && <span className="chip">NOVA {p.novaGroup}</span>}<span>Barcode {p.barcode}{p.quantity ? ` · ${p.quantity}` : ""}</span><Updated iso={p.updatedAt} /></div>
        </div>
      </div>
      <div className="foodgrid">
        <div>
          <NutritionPanel per100g={p.per100g} portions={portions} name={p.name} />
          <div className="explain" style={{ marginTop: 28 }}>{sections.map((s) => <section key={s.h}><h2>{s.h}</h2>{s.p.map((t, i) => <p key={i}>{t}</p>)}</section>)}</div>
          <p className="meta" style={{ marginTop: 16 }}>Data: <a href={`https://world.openfoodfacts.org/product/${p.barcode}`} target="_blank" rel="nofollow noopener" style={{ textDecoration: "underline" }}>Open Food Facts</a> (ODbL), {p.popularity.toLocaleString("en-US")} scans. Values are as printed on the pack and can change with recipe updates.</p>
        </div>
        <aside className="side">
          <div className="card"><h4 className="panel_h panel-h">about_this_product</h4><dl className="statlist">
            {p.brand && <div><dt>Brand</dt><dd>{p.brand}</dd></div>}
            {p.quantity && <div><dt>Pack size</dt><dd>{p.quantity}</dd></div>}
            {p.serving && <div><dt>Serving</dt><dd>{p.serving.label}</dd></div>}
            {p.categories.length > 0 && <div><dt>Category</dt><dd style={{ textTransform: "capitalize" }}>{p.categories.slice(-1)[0].replace(/-/g, " ")}</dd></div>}
            {p.countries.length > 0 && <div><dt>Sold in</dt><dd style={{ textTransform: "capitalize" }}>{p.countries.slice(0, 3).map((c) => c.replace(/-/g, " ")).join(", ")}</dd></div>}
          </dl></div>
          <div className="card"><h4 className="panel-h">quick_links</h4><div className="chips" style={{ padding: "0 16px 16px", marginTop: 0 }}><Link href="/nutrition">Search another product</Link><Link href="/calories">Whole foods</Link><Link href="/diary">Add to my diary</Link></div></div>
        </aside>
      </div>
      <ProBand product="scan" />
    </div></div>
  );
}
