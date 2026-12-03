import type { Metadata } from "next";
import Link from "next/link";
import { PRODUCTS } from "@/lib/products";
import { itemListNode, JsonLd, pageGraph } from "@/lib/seo";

export const metadata: Metadata = { title: "CalScan Pro: five tools, each $5 a week or $15 a month", description: "Photo Scan, Meal Planner, Adaptive Coach, Recipe Pro and Weekly Report. Buy only what you use. No free trial, cancel any time, one account for the site and the apps.", alternates: { canonical: "/pro" } };

export default function Pro() {
  return (
    <div className="gutter page"><div className="wrap">
      <JsonLd data={pageGraph({ path: "/pro", title: "CalScan Pro", description: metadata.description as string, crumbs: [{ name: "Pro", path: "/pro" }], extra: [itemListNode("/pro", "Pro products", PRODUCTS.map((p) => ({ name: p.name, path: `/pro/${p.id}` })))] })} />
      <nav className="crumbs" aria-label="Breadcrumb"><Link href="/">Home</Link><span>/</span><span>Pro</span></nav>
      <div className="shead" style={{ marginTop: 18 }}><div><div className="eyebrow" style={{ color: "#E2914D" }}>calscan_pro</div><h1 style={{ fontSize: "clamp(32px,4.5vw,48px)" }}>Pay for the tool you use. Nothing else.</h1><p>Five products, each on its own subscription: $5 a week or $15 a month. Reading the site stays free.</p></div></div>
      <div className="sectors">{PRODUCTS.map((x) => <Link key={x.id} className="sector" href={`/pro/${x.id}`} style={{ minHeight: 150 }}><b>{x.name}</b><p>{x.pitch.split(". ")[0]}.</p><small>${x.weekly}/week · ${x.monthly}/month{x.credits ? ` · credits from $${x.credits[0].price}` : ""} →</small></Link>)}</div>
    </div></div>
  );
}
