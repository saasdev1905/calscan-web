import type { Metadata } from "next";
import Link from "next/link";
import { Faq } from "@/components/Blocks";
import { Scanner } from "@/components/Scanner";
import { productById } from "@/lib/products";
import { faqNode, JsonLd, pageGraph } from "@/lib/seo";

export const metadata: Metadata = { title: "Scan a meal: calories from a photo", description: "Upload a photo of your plate and get the foods, portions, calories and macros. Part of CalScan Pro Photo Scan, $5 a week or $15 a month, or scan credits.", alternates: { canonical: "/scan" } };

export default function Scan() {
  const p = productById("scan")!;
  return (
    <div className="gutter page"><div className="wrap">
      <JsonLd data={pageGraph({ path: "/scan", title: "Scan a meal", description: metadata.description as string, crumbs: [{ name: "Scan", path: "/scan" }], extra: [faqNode("/scan", p.faq)] })} />
      <nav className="crumbs" aria-label="Breadcrumb"><Link href="/">Home</Link><span>/</span><span>Scan a meal</span></nav>
      <div className="prohero" style={{ marginTop: 18 }}><div className="hgrid">
        <div><div className="eyebrow" style={{ color: "#E2914D" }}>photo_scan</div><h1 style={{ fontSize: "clamp(32px,5vw,56px)" }}>Point. Shoot. <em>Know.</em></h1><p className="lead">Drop a photo of your meal here. Photo Scan names each food, judges the portion and gives calories, protein, fat and carbs, priced from the same USDA database behind every page on this site.</p>
          <div className="plans"><div className="plan"><small>Weekly</small><span className="num">$5</span><span className="per">unlimited scans</span><Link className="btn pit" href="/checkout?product=scan&plan=weekly">Start weekly</Link></div><div className="plan hl"><small>Monthly</small><span className="num">$15</span><span className="per">unlimited scans</span><Link className="btn gold" href="/checkout?product=scan&plan=monthly">Start monthly</Link></div></div>
          <p className="fine">No free trial. Or <Link href="/pro/scan#credits" style={{ textDecoration: "underline" }}>buy 50 scans for $9.99</Link>, never expiring.</p></div>
        <div className="card" style={{ padding: 28, textAlign: "center", background: "var(--ink)" }}><img src="/mascot.png" alt="" width={120} height={120} style={{ borderRadius: 30 }} /><h3 style={{ margin: "14px 0 6px" }}>Priced with USDA data</h3><p style={{ margin: 0, color: "var(--muted)" }}>Every recognised food links to its own page, so you can see exactly where the number comes from and correct the portion.</p></div>
      </div></div>
      <section className="blk" id="scanner" style={{ paddingBottom: 0 }}><div className="shead"><div><div className="eyebrow">scanner</div><h2>Scan your plate</h2></div></div><Scanner /></section>
      <section className="blk" style={{ paddingBottom: 0 }}><div className="shead"><div><div className="eyebrow">faq</div><h2>Questions</h2></div></div><Faq qa={p.faq} /></section>
    </div></div>
  );
}
