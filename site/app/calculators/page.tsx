import type { Metadata } from "next";
import Link from "next/link";
import { CALCS } from "@/lib/calculators";
import { itemListNode, JsonLd, pageGraph } from "@/lib/seo";

export const metadata: Metadata = { title: "Free nutrition calculators: calories, macros, BMI, protein, recipes", description: "Five free calculators built on the same formulas dietitians use: daily calories (TDEE), macro split, BMI with healthy range, protein needs and recipe nutrition per serving.", alternates: { canonical: "/calculators" } };

export default function Calculators() {
  return (
    <div className="gutter page"><div className="wrap">
      <JsonLd data={pageGraph({ path: "/calculators", title: "Calculators", description: metadata.description as string, crumbs: [{ name: "Calculators", path: "/calculators" }], extra: [itemListNode("/calculators", "Calculators", CALCS.map((c) => ({ name: c.name, path: `/calculators/${c.slug}` })))] })} />
      <nav className="crumbs" aria-label="Breadcrumb"><Link href="/">Home</Link><span>/</span><span>Calculators</span></nav>
      <div className="shead" style={{ marginTop: 18 }}><div><div className="eyebrow">free_tools</div><h1 style={{ fontSize: "clamp(32px,4.5vw,48px)" }}>Nutrition calculators</h1><p>No account, no limits except the recipe analyser (3 a day free). Every result names its formula.</p></div></div>
      <div className="sectors">{CALCS.map((c) => <Link key={c.slug} className="sector" href={`/calculators/${c.slug}`}><b>{c.name}</b><p>{c.short}</p><small>Open →</small></Link>)}</div>
    </div></div>
  );
}
