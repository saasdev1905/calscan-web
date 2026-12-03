import type { Metadata } from "next";
import Link from "next/link";
import { getFoods } from "@/lib/api";
import { JsonLd, pageGraph } from "@/lib/seo";
import { ComparePicker } from "@/components/ComparePicker";

export const revalidate = 600;
export const metadata: Metadata = { title: "Compare two foods: calories, protein, carbs and fat side by side", description: "Pick any two foods and compare calories, macros, fiber, sugar, sodium, vitamins and minerals per 100 g.", alternates: { canonical: "/compare" } };

const POPULAR: [string, string][] = [["white-rice", "brown-rice"], ["chicken-breast", "chicken-thigh"], ["banana", "apple"], ["oats", "white-rice"], ["sweet-potato", "potato"], ["greek-yogurt", "yogurt"], ["almonds", "walnuts"], ["salmon", "tuna"], ["butter", "olive-oil"], ["whole-wheat-bread", "white-bread"], ["egg", "egg-white"], ["ground-beef", "ground-turkey"]];

export default async function CompareIndex() {
  const foods = (await getFoods())?.data ?? [];
  const name = (s: string) => foods.find((f) => f.slug === s)?.name ?? s;
  const pairs = POPULAR.filter(([a, b]) => foods.some((f) => f.slug === a) && foods.some((f) => f.slug === b));
  return (
    <div className="gutter page"><div className="wrap">
      <JsonLd data={pageGraph({ path: "/compare", title: "Compare foods", description: metadata.description as string, crumbs: [{ name: "Compare", path: "/compare" }] })} />
      <nav className="crumbs" aria-label="Breadcrumb"><Link href="/">Home</Link><span>/</span><span>Compare</span></nav>
      <div className="shead" style={{ marginTop: 18 }}><div><div className="eyebrow">food_vs_food</div><h1 style={{ fontSize: "clamp(32px,4.5vw,48px)" }}>Compare two foods</h1><p>Pick two foods. Calories, protein, carbs, fat, fiber, sugar, sodium and key vitamins per 100 g, with the better value highlighted.</p></div></div>
      <ComparePicker foods={foods.map((f) => ({ slug: f.slug, name: f.name }))} />
      <div className="shead" style={{ marginTop: 36 }}><div><div className="eyebrow">popular_comparisons</div><h2>Popular comparisons</h2></div></div>
      <div className="chips">{pairs.map(([a, b]) => <Link key={a + b} href={`/compare/${[a, b].sort().join("-vs-")}`}>{name(a)} vs {name(b)}</Link>)}</div>
    </div></div>
  );
}
