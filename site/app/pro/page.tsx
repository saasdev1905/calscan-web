import type { Metadata } from "next";
import { PRODUCTS } from "@/lib/products";
import { ProHub } from "@/components/ProHub";
import { itemListNode, JsonLd, pageGraph } from "@/lib/seo";

export const metadata: Metadata = { title: "CalScan Premium: Photo Scan, Meal Planner, Coach, Report, Recipe Pro", description: "Five Premium tools, each $5 a week or $15 a month. Buy only what you use. No free trial, cancel any time, one account for the site and the apps.", alternates: { canonical: "/pro" } };

export default function Pro() {
  return (
    <div className="gutter page"><div className="wrap">
      <JsonLd data={pageGraph({ path: "/pro", title: "CalScan Premium", description: metadata.description as string, crumbs: [{ name: "Premium", path: "/pro" }], extra: [itemListNode("/pro", "Premium products", PRODUCTS.map((p) => ({ name: p.name, path: `/pro/${p.id}` })))] })} />
      <ProHub />
    </div></div>
  );
}
