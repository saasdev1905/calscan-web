import type { Metadata } from "next";
import Link from "next/link";
import { Planner } from "@/components/Planner";
import { JsonLd, pageGraph } from "@/lib/seo";

export const metadata: Metadata = { title: "Meal Planner: a week of meals built around your targets", description: "Set your calories, protein and diet; get seven days of real meals with a nutrition label per meal, a grocery list by aisle and one-click swaps. CalScan Pro Meal Planner.", alternates: { canonical: "/planner" }, robots: { index: false } };

export default function PlannerPage() {
  return (
    <div className="gutter page"><div className="wrap">
      <JsonLd data={pageGraph({ path: "/planner", title: "Meal Planner", description: metadata.description as string, crumbs: [{ name: "Meal Planner", path: "/planner" }] })} />
      <nav className="crumbs" aria-label="Breadcrumb"><Link href="/">Home</Link><span>/</span><Link href="/pro/planner">Meal Planner</Link><span>/</span><span>Plan</span></nav>
      <div className="shead" style={{ marginTop: 18 }}><div><div className="eyebrow" style={{ color: "#E2914D" }}>meal_planner · premium</div><h1 style={{ fontSize: "clamp(32px,4.5vw,48px)" }}>Your week, planned</h1><p>Seven days matched to your calories and protein, built from whole-food meals and recipes with a nutrition label. Swap anything; the day re-balances.</p></div></div>
      <Planner />
    </div></div>
  );
}
