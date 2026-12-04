import type { Metadata } from "next";
import Link from "next/link";
import { JsonLd, pageGraph } from "@/lib/seo";

export const metadata: Metadata = { title: "Methodology and data sources", description: "Where CalScan's numbers come from, how often they update, the quality rules a page must pass, and the known limits of nutrition data and photo estimates.", alternates: { canonical: "/methodology" } };

export default function Methodology() {
  return (
    <div className="gutter page"><div className="wrap legal">
      <JsonLd data={pageGraph({ path: "/methodology", title: "Methodology", description: metadata.description as string, crumbs: [{ name: "Methodology", path: "/methodology" }] })} />
      <nav className="crumbs" aria-label="Breadcrumb"><Link href="/">Home</Link><span>/</span><span>Methodology</span></nav>
      <div className="prose">
        <h1 style={{ color: "var(--fg)", fontSize: 44, letterSpacing: "-.04em", margin: "18px 0 10px" }}>Methodology &amp; sources</h1>
        <h2>Whole foods</h2>
        <p>Whole-food pages use USDA FoodData Central, specifically the Foundation Foods and SR Legacy datasets, which are laboratory-analysed and documented. Each food is matched once to a specific FDC record (named on the page), stored per 100 g and refreshed weekly. Portion weights come from USDA where available, plus common household measures.</p>
        <h2>Packaged products</h2>
        <p>Product pages use Open Food Facts, an open database built from product labels (ODbL licence). A product only gets a page if the record has a front photo, at least eight nutrient values including calories, edits within the last two years and a minimum number of scans. Values are as printed on the pack; manufacturers change recipes, so the page shows the record date.</p>
        <h2>Restaurants</h2>
        <p>Restaurant tables are built from each chain&apos;s own published nutrition guide. Every table names the document and the date we read it.</p>
        <h2>Recipes</h2>
        <p>Recipe nutrition is an estimate: each ingredient line is matched to a USDA food and its amount converted to grams. We only publish the estimate when at least 70% of ingredients matched, and the page says how many did.</p>
        <h2>Written explanations</h2>
        <p>The sections on a food page are generated from that food&apos;s numbers and from comparisons with the other foods in its group. The short “CalScan Brief” is written by an AI model from the same numbers, under instructions to add no claims. Neither is medical advice.</p>
        <h2>Photo Scan</h2>
        <p>Photo Scan uses a vision model to recognise foods and estimate portions, then takes the nutrition of each recognised food from the database above. Typical error on simple plates is 15–25%; mixed dishes, hidden oils and sauces are harder. Every line can be corrected before saving.</p>
        <h2>Known limits</h2>
        <p>Nutrient content varies with variety, ripeness, season, cooking and brand. A page shows typical values, not the item in your hand. Daily values follow the US FDA reference for a 2,000 kcal diet.</p>
      </div>
    </div></div>
  );
}
