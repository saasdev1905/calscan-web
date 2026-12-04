import type { Metadata } from "next";
import Link from "next/link";
import { Faq } from "@/components/Blocks";
import { Scanner } from "@/components/Scanner";
import { ScanGate } from "@/components/ScanGate";
import { productById } from "@/lib/products";
import { faqNode, JsonLd, pageGraph } from "@/lib/seo";

export const metadata: Metadata = { title: "AI meal scanner: calories and macros from one photo", description: "Photograph your plate. CalScan's AI identifies every food, estimates each portion and writes the calories, protein, fat and carbs, then checks every line against USDA. $5 a week or $15 a month.", alternates: { canonical: "/scan" } };

const STEPS: [string, string][] = [
  ["Sees the plate", "A vision model looks at the whole photo, not a barcode. It names each food it can see: the grilled chicken, the rice, the sauce on the side."],
  ["Judges the portion", "It estimates grams for each item from the plate, the cutlery and what it knows about how food is served, and says how confident it is."],
  ["Writes the macros", "Calories, protein, fat and carbs per item and for the whole meal, in seconds, with a note on what might be hiding (oil, dressing, depth of the bowl)."],
  ["Checks against USDA", "Where a food matches our database the AI's numbers are replaced by the lab-measured USDA values, so the total is as good as a label."],
];

export default function Scan() {
  const p = productById("scan")!;
  return (
    <div className="gutter page"><div className="wrap">
      <JsonLd data={pageGraph({ path: "/scan", title: "AI meal scanner", description: metadata.description as string, crumbs: [{ name: "Scan", path: "/scan" }], extra: [faqNode("/scan", p.faq)] })} />
      <ScanGate>
      <nav className="crumbs" aria-label="Breadcrumb"><Link href="/">Home</Link><span>/</span><span>Scan a meal</span></nav>
      <div className="prohero" style={{ marginTop: 18 }}><div className="hgrid">
        <div><div className="eyebrow" style={{ color: "#E2914D" }}>photo_scan · ai_vision</div><h1 style={{ fontSize: "clamp(32px,5vw,56px)" }}>Point. Shoot. <em>Know.</em></h1><p className="lead">No barcode, no typing, no guessing portions. Take one photo of your plate and CalScan&apos;s AI reads it like a dietitian would: what is on it, how much, and what that adds up to in calories, protein, fat and carbs.</p>
          <div className="plans"><div className="plan"><small>Weekly</small><span className="num">$5</span><span className="per">up to 100 scans a week</span><Link className="btn pit" href="/checkout?product=scan&plan=weekly">Start weekly</Link></div><div className="plan hl"><small>Monthly</small><span className="num">$15</span><span className="per">up to 400 scans a month</span><Link className="btn gold" href="/checkout?product=scan&plan=monthly">Start monthly</Link></div></div>
          <p className="fine">No free trial. Or <Link href="/pro/scan#credits" style={{ textDecoration: "underline" }}>buy 50 scans for $9.99</Link>, never expiring. Scan allowances are fair-use limits; editing a result never uses a scan.</p></div>
        <div className="card" style={{ padding: 28, textAlign: "center", background: "var(--ink)" }}><img src="/mascot.png" alt="" width={120} height={120} style={{ borderRadius: 30 }} /><h3 style={{ margin: "14px 0 6px" }}>AI that shows its work</h3><p style={{ margin: 0, color: "var(--muted)" }}>Every scan lists each food it found, the grams it assumed and its confidence. Tap any line to correct it and the total updates. Nothing is a black box.</p></div>
      </div></div>
      <section className="blk" style={{ paddingBottom: 0 }}><div className="shead"><div><div className="eyebrow">how_it_works</div><h2>What happens in the four seconds after you upload</h2></div></div>
        <div className="vgrid" style={{ marginTop: 0 }}>{STEPS.map(([h, t], i) => <div className="card" key={h} style={{ padding: 20 }}><div className="eyebrow">step_{i + 1}</div><h3 style={{ margin: "6px 0 8px" }}>{h}</h3><p style={{ margin: 0, color: "var(--muted)" }}>{t}</p></div>)}</div></section>
      <section className="blk" id="scanner" style={{ paddingBottom: 0 }}><div className="shead"><div><div className="eyebrow">scanner</div><h2>Scan your plate</h2></div></div><Scanner /></section>
      <section className="blk" style={{ paddingBottom: 0 }}><div className="shead"><div><div className="eyebrow">faq</div><h2>Questions</h2></div></div><Faq qa={p.faq} /></section>
      </ScanGate>
    </div></div>
  );
}
