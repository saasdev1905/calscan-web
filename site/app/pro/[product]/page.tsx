import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Faq } from "@/components/Blocks";
import { Icon } from "@/components/Shell";
import { PRODUCTS, productById } from "@/lib/products";
import { faqNode, JsonLd, pageGraph } from "@/lib/seo";
import { SITE_URL } from "@/lib/api";

export const revalidate = 3600;
export function generateStaticParams() { return PRODUCTS.map((p) => ({ product: p.id })); }
export async function generateMetadata({ params }: { params: Promise<{ product: string }> }): Promise<Metadata> {
  const { product } = await params;
  const p = productById(product);
  if (!p) return { title: "Not found", robots: { index: false } };
  return { title: `${p.name} · $5/week or $15/month`, description: p.pitch, alternates: { canonical: `/pro/${p.id}` } };
}

export default async function ProPage({ params }: { params: Promise<{ product: string }> }) {
  const { product } = await params;
  const p = productById(product);
  if (!p) notFound();
  const path = `/pro/${p.id}`;
  return (
    <div className="gutter page"><div className="wrap">
      <JsonLd data={pageGraph({ path, title: p.name, description: p.pitch, crumbs: [{ name: "Pro", path: "/pro" }, { name: p.name, path }], extra: [faqNode(path, p.faq), { "@type": "Product", "@id": `${SITE_URL}${path}#product`, name: `CalScan ${p.name}`, description: p.pitch, brand: { "@type": "Brand", name: "CalScan" }, offers: [{ "@type": "Offer", price: p.weekly.toFixed(2), priceCurrency: "USD", name: "Weekly", url: `${SITE_URL}${path}` }, { "@type": "Offer", price: p.monthly.toFixed(2), priceCurrency: "USD", name: "Monthly", url: `${SITE_URL}${path}` }] }] })} />
      <nav className="crumbs" aria-label="Breadcrumb"><Link href="/">Home</Link><span>/</span><Link href="/pro">Pro</Link><span>/</span><span>{p.name}</span></nav>
      <div className="prohero" style={{ marginTop: 18 }}>
        <div className="hgrid">
          <div>
            <div className="eyebrow" style={{ color: "#E2914D" }}>calscan_pro · {p.name.toLowerCase().replace(/ /g, "_")}</div>
            <h1 style={{ fontSize: "clamp(32px,5vw,56px)" }}>{p.h1}</h1>
            <p className="lead">{p.pitch}</p>
            <ul style={{ margin: "20px 0 0", padding: 0, listStyle: "none", display: "grid", gap: 8 }}>{p.bullets.map((b) => <li key={b} style={{ display: "flex", gap: 10, alignItems: "center", color: "var(--fg-2)" }}><span style={{ color: "var(--gold)" }}><Icon n="target" size={14} /></span>{b}</li>)}</ul>
          </div>
          <div>
            {p.available ? <div className="plans">
              <div className="plan"><small>Weekly</small><span className="num">${p.weekly}</span><span className="per">per week, cancel any time</span><Link className="btn pit" href={`/checkout?product=${p.id}&plan=weekly`}>Start weekly</Link></div>
              <div className="plan hl"><small>Monthly · best value</small><span className="num">${p.monthly}</span><span className="per">per month, cancel any time</span><Link className="btn gold" href={`/checkout?product=${p.id}&plan=monthly`}>Start monthly</Link></div>
            </div> : <div className="card" style={{ padding: 24 }}><div className="eyebrow" style={{ color: "#E2914D" }}>coming_soon</div><h3 style={{ margin: "8px 0 6px" }}>Launching soon · ${p.weekly}/week or ${p.monthly}/month</h3><p style={{ margin: 0, color: "var(--muted)" }}>{p.name} is in final testing and not on sale yet. Photo Scan and Recipe Pro are live today.</p><div className="chips" style={{ marginTop: 14 }}><Link href="/pro/scan">Photo Scan →</Link><Link href="/pro/recipes">Recipe Pro →</Link></div></div>}
            {p.available && p.app && <p className="fine" style={{ marginTop: 10 }}>Already subscribed? <Link href={p.app} style={{ textDecoration: "underline" }}>Open {p.name} →</Link></p>}
            {p.available && <p className="fine">No free trial. Billed by card through Stripe in USD; prices exclude any tax your country adds. Cancel from your account page; access runs to the end of the paid period.{p.credits ? <> Prefer one-off? <a href="#credits" style={{ textDecoration: "underline" }}>Credits</a> from ${p.credits[0].price}.</> : null}</p>}
          </div>
        </div>
      </div>
      {p.available && p.credits && (
        <section className="blk" id="credits" style={{ paddingBottom: 0 }}>
          <div className="shead"><div><div className="eyebrow">one_off_credits</div><h2>Or buy credits</h2><p>No subscription. Credits never expire and work on the site and in the apps.</p></div></div>
          <div className="chips" style={{ marginTop: 0 }}>{p.credits.map((c) => <Link key={c.n} href={`/checkout?product=${p.id}&credits=${c.n}`}>{c.label} · ${c.price}</Link>)}</div>
        </section>
      )}
      <section className="blk" style={{ paddingBottom: 0 }}><div className="shead"><div><div className="eyebrow">faq</div><h2>Questions</h2></div></div><Faq qa={p.faq} /></section>
      <section className="blk" style={{ paddingBottom: 0 }}><div className="shead"><div><div className="eyebrow">other_pro_products</div><h2>Each sold on its own</h2></div></div>
        <div className="sectors">{PRODUCTS.filter((x) => x.id !== p.id).map((x) => <Link key={x.id} className="sector" href={`/pro/${x.id}`}><b>{x.name}</b><p>{x.pitch.split(". ")[0]}.</p><small>{x.available ? `$${x.weekly}/week · $${x.monthly}/month →` : "Coming soon →"}</small></Link>)}</div>
      </section>
    </div></div>
  );
}
