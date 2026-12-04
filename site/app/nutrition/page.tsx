import type { Metadata } from "next";
import Link from "next/link";
import { getPopularProducts, getProductSearch, soft } from "@/lib/api";
import { JsonLd, pageGraph } from "@/lib/seo";
import { ProBand } from "@/components/Blocks";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Nutrition facts for packaged products, by name or barcode", description: "Search any packaged food or drink by brand name or barcode for calories, macros, Nutri-Score, NOVA group and the full ingredient list, from Open Food Facts.", alternates: { canonical: "/nutrition" } };

const POPULAR = ["coca cola", "nutella", "oreo", "red bull", "doritos", "kit kat", "cheerios", "greek yogurt", "protein bar", "oat milk"];

export default async function Nutrition({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { q = "" } = await searchParams;
  const term = q.trim().slice(0, 60);
  const code = term.replace(/\D/g, "");
  const results = term.length >= 2 ? (await soft(getProductSearch(term)))?.data ?? [] : [];
  const popular = term ? [] : (await soft(getPopularProducts()))?.data ?? [];
  return (
    <div className="gutter page"><div className="wrap">
      <JsonLd data={pageGraph({ path: "/nutrition", title: "Product nutrition facts", description: metadata.description as string, crumbs: [{ name: "Nutrition facts", path: "/nutrition" }] })} />
      <nav className="crumbs" aria-label="Breadcrumb"><Link href="/">Home</Link><span>/</span><span>Nutrition facts</span></nav>
      <div className="shead" style={{ marginTop: 18 }}><div><div className="eyebrow">packaged_products</div><h1 style={{ fontSize: "clamp(32px,4.5vw,48px)" }}>Nutrition facts for packaged products</h1><p>Type a brand or product name, or the barcode from the pack. Only complete records (photo, full nutrition table, recent edits) get a page.</p></div></div>
      <form className="card cform" action="/nutrition" method="get" role="search" style={{ maxWidth: 720 }}>
        <label className="cf">Product name or barcode<input type="search" name="q" defaultValue={term} placeholder="e.g. Nutella, Cheerios, 5449000000996" autoComplete="off" /></label>
        <button type="submit" className="btn gold" style={{ justifyContent: "center" }}>Search products →</button>
      </form>
      {!term && <div className="chips">{POPULAR.map((p) => <Link key={p} href={`/nutrition?q=${encodeURIComponent(p)}`} rel="nofollow">{p}</Link>)}</div>}
      {term && (
        <section className="blk" style={{ paddingBottom: 0 }}>
          <div className="shead"><div><div className="eyebrow">results</div><h2>“{term}”</h2></div><span className="meta">{results.length} products</span></div>
          {results.length ? <div className="card">{results.map((p) => (
            <Link key={p.barcode} className="foodrow" href={`/nutrition/${p.slug}`}>{p.image ? <img src={p.image} alt="" width={40} height={40} /> : <span className="glyph">{p.name[0]}</span>}<span><b>{p.name}</b><small>{[p.brand, p.quantity].filter(Boolean).join(" · ")}</small></span><span className="k">{p.per100g.kcal != null ? `${Math.round(p.per100g.kcal)} kcal` : "—"}</span><span className="p">{p.nutriScore ? `Nutri-Score ${p.nutriScore}` : ""}</span></Link>
          ))}</div> : <div className="card empty">No complete product record matches “{term}”.{/^\d{6,14}$/.test(code) ? <> Try the <Link href={`/nutrition/p-${code}`} style={{ color: "var(--gold)" }}>barcode page</Link> directly.</> : " Try the brand name, or scan the barcode in the CalScan app."}</div>}
        </section>
      )}
      {!term && popular.length > 0 && (
        <section className="blk" style={{ paddingBottom: 0 }}>
          <div className="shead"><div><div className="eyebrow">most_scanned</div><h2>Popular products</h2></div><span className="meta">{popular.length} shown</span></div>
          <div className="card">{popular.map((p) => (
            <Link key={p.barcode} className="foodrow" href={`/nutrition/${p.slug}`}>{p.image ? <img src={p.image} alt="" width={40} height={40} loading="lazy" /> : <span className="glyph">{p.name[0]}</span>}<span><b>{p.name}</b><small>{[p.brand, p.quantity].filter(Boolean).join(" · ")}</small></span><span className="k">{p.per100g.kcal != null ? `${Math.round(p.per100g.kcal)} kcal` : "—"}</span><span className="p">{p.nutriScore ? `Nutri-Score ${p.nutriScore.toUpperCase()}` : ""}</span></Link>
          ))}</div>
        </section>
      )}
      <ProBand product="scan" title="No barcode? Scan the food itself." />
    </div></div>
  );
}
