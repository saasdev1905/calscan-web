import type { Metadata } from "next";
import Link from "next/link";
import { Diary } from "@/components/Diary";
import { getFoods, soft } from "@/lib/api";
import { JsonLd, pageGraph } from "@/lib/seo";

export const revalidate = 600;
export const metadata: Metadata = { title: "Food diary: log meals and track calories, free", description: "A free food diary that lives in your browser: search foods, pick a portion, see your day's calories and macros against your target. No account needed.", alternates: { canonical: "/diary" } };

export default async function DiaryPage() {
  const foods = (await soft(getFoods()))?.data ?? [];
  return (
    <div className="gutter page"><div className="wrap">
      <JsonLd data={pageGraph({ path: "/diary", title: "Food diary", description: metadata.description as string, crumbs: [{ name: "Diary", path: "/diary" }] })} />
      <nav className="crumbs" aria-label="Breadcrumb"><Link href="/">Home</Link><span>/</span><span>My food diary</span></nav>
      <div className="shead" style={{ marginTop: 18 }}><div><div className="eyebrow">free_diary</div><h1 style={{ fontSize: "clamp(32px,4.5vw,48px)" }}>My food diary</h1><p>Stored in this browser only. Sign in to a Pro product to sync with the apps and keep history.</p></div></div>
      <Diary foods={foods} />
    </div></div>
  );
}
