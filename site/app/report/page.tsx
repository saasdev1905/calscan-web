import type { Metadata } from "next";
import Link from "next/link";
import { Report } from "@/components/Report";
import { JsonLd, pageGraph } from "@/lib/seo";

export const metadata: Metadata = { title: "Weekly Report: your week of eating on one page", description: "Averages, adherence, trend weight, biggest calorie sources and what changed since last week. CalScan Pro Weekly Report.", alternates: { canonical: "/report" }, robots: { index: false } };

export default async function ReportPage({ searchParams }: { searchParams: Promise<{ week?: string }> }) {
  const { week } = await searchParams;
  return (
    <div className="gutter page"><div className="wrap">
      <JsonLd data={pageGraph({ path: "/report", title: "Weekly Report", description: metadata.description as string, crumbs: [{ name: "Weekly Report", path: "/report" }] })} />
      <nav className="crumbs" aria-label="Breadcrumb"><Link href="/">Home</Link><span>/</span><Link href="/pro/report">Weekly Report</Link><span>/</span><span>Reports</span></nav>
      <div className="shead" style={{ marginTop: 18 }}><div><div className="eyebrow" style={{ color: "#E2914D" }}>weekly_report · premium</div><h1 style={{ fontSize: "clamp(32px,4.5vw,48px)" }}>Your week, on one page</h1><p>Generated from your diary and weigh-ins. Subscribers get every Monday&apos;s report by email, with a copy to a coach if you add one.</p></div></div>
      <Report initialWeek={week} />
    </div></div>
  );
}
