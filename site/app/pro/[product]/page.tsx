import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Faq } from "@/components/Blocks";
import { PRODUCTS, productById } from "@/lib/products";
import { ProTour } from "@/components/ProTour";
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
      <ProTour product={p.id} app={p.app} credits={p.credits ? { n: p.credits[0].n, price: p.credits[0].price, label: p.credits[0].label } : null} />
      <h1 className="srh">{p.h1}</h1>
      <section className="blk" style={{ paddingBottom: 0 }}><div className="shead"><div><div className="eyebrow">faq</div><h2>Questions</h2></div></div><Faq qa={p.faq} /></section>
      <section className="blk" style={{ paddingBottom: 0 }}><div className="shead"><div><div className="eyebrow">other_pro_products</div><h2>Each sold on its own</h2></div></div>
        <div className="sectors">{PRODUCTS.filter((x) => x.id !== p.id).map((x) => <Link key={x.id} className="sector" href={`/pro/${x.id}`}><b>{x.name}</b><p>{x.pitch.split(". ")[0]}.</p><small>{x.available ? `$${x.weekly}/week · $${x.monthly}/month →` : "Coming soon →"}</small></Link>)}</div>
      </section>
    </div></div>
  );
}
