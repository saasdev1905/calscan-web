import type { Metadata } from "next";
import Link from "next/link";
import { Coach } from "@/components/Coach";
import { JsonLd, pageGraph } from "@/lib/seo";

export const metadata: Metadata = { title: "Adaptive Coach: calorie targets that follow your real progress", description: "Reads your diary and weight trend, measures what your body actually burns, and moves your target in small safe steps. CalScan Pro Adaptive Coach.", alternates: { canonical: "/coach" }, robots: { index: false } };

export default function CoachPage() {
  return (
    <div className="gutter page"><div className="wrap">
      <JsonLd data={pageGraph({ path: "/coach", title: "Adaptive Coach", description: metadata.description as string, crumbs: [{ name: "Adaptive Coach", path: "/coach" }] })} />
      <nav className="crumbs" aria-label="Breadcrumb"><Link href="/">Home</Link><span>/</span><Link href="/pro/coach">Adaptive Coach</Link><span>/</span><span>Coach</span></nav>
      <div className="shead" style={{ marginTop: 18 }}><div><div className="eyebrow" style={{ color: "#E2914D" }}>adaptive_coach · premium</div><h1 style={{ fontSize: "clamp(32px,4.5vw,48px)" }}>Targets measured on you</h1><p>Every week the coach compares what you ate with how your weight moved, works out your real expenditure, and nudges your target toward your goal, never more than 150 kcal at a time, never below the floor.</p></div></div>
      <Coach />
    </div></div>
  );
}
