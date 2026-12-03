import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BmiCalc, CalorieCalc, MacroCalc, ProteinCalc, RecipeCalc } from "@/components/Calculators";
import { Faq } from "@/components/Blocks";
import { CALCS, calcBySlug } from "@/lib/calculators";
import { getFoods, soft } from "@/lib/api";
import { faqNode, JsonLd, pageGraph } from "@/lib/seo";

export const revalidate = 3600;
export function generateStaticParams() { return CALCS.map((c) => ({ tool: c.slug })); }
export async function generateMetadata({ params }: { params: Promise<{ tool: string }> }): Promise<Metadata> {
  const { tool } = await params;
  const c = calcBySlug(tool);
  if (!c) return { title: "Not found", robots: { index: false } };
  return { title: c.h1, description: c.short + " " + c.intro.split(". ")[0] + ".", alternates: { canonical: `/calculators/${c.slug}` } };
}

export default async function CalcPage({ params }: { params: Promise<{ tool: string }> }) {
  const { tool } = await params;
  const c = calcBySlug(tool);
  if (!c) notFound();
  const foods = (await soft(getFoods()))?.data ?? [];
  const path = `/calculators/${c.slug}`;
  const Tool = { "calorie-calculator": <CalorieCalc />, "macro-calculator": <MacroCalc />, "bmi-calculator": <BmiCalc />, "protein-calculator": <ProteinCalc foods={foods} />, "recipe-calorie-calculator": <RecipeCalc foods={foods} /> }[c.slug];
  return (
    <div className="gutter page"><div className="wrap">
      <JsonLd data={pageGraph({ path, title: c.name, description: c.short, crumbs: [{ name: "Calculators", path: "/calculators" }, { name: c.name, path }], extra: [faqNode(path, c.faq), { "@type": "WebApplication", name: c.name, applicationCategory: "HealthApplication", operatingSystem: "Web", offers: { "@type": "Offer", price: "0", priceCurrency: "USD" } }] })} />
      <nav className="crumbs" aria-label="Breadcrumb"><Link href="/">Home</Link><span>/</span><Link href="/calculators">Calculators</Link><span>/</span><span>{c.name}</span></nav>
      <div className="shead" style={{ marginTop: 18 }}><div><div className="eyebrow">free_tool</div><h1 style={{ fontSize: "clamp(30px,4.5vw,44px)" }}>{c.h1}</h1><p>{c.intro}</p></div></div>
      {Tool}
      <div className="explain" style={{ marginTop: 28 }}><h2>How it is calculated</h2><p>{c.formula}</p></div>
      <div className="filters" style={{ marginTop: 22 }}>{CALCS.filter((x) => x.slug !== c.slug).map((x) => <Link key={x.slug} href={`/calculators/${x.slug}`}>{x.name}</Link>)}</div>
      <section className="blk" style={{ paddingBottom: 0 }}><div className="shead"><div><div className="eyebrow">faq</div><h2>Questions</h2></div></div><Faq qa={c.faq} /></section>
    </div></div>
  );
}
