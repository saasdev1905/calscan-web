import { getFood } from "@/lib/api";
import { ogCard, OG_SIZE } from "@/lib/og";
export const runtime = "nodejs";
export const alt = "Calories and nutrition facts";
export const size = OG_SIZE;
export const contentType = "image/png";
export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const f = (await getFood(slug))?.data;
  if (!f) return ogCard({ eyebrow: "calories", title: "Calories and nutrition facts" });
  const kcal = Math.round(f.per100g.kcal ?? 0), p = f.portions[0];
  return ogCard({ eyebrow: `calories_in_${f.slug.replace(/-/g, "_")}`, title: `${f.name} calories & nutrition`, big: String(kcal), unit: "kcal per 100 g", sub: p ? `${Math.round((kcal * p.grams) / 100)} kcal in ${p.label} (${Math.round(p.grams)} g) · ${Math.round((f.per100g.protein ?? 0) * 10) / 10} g protein` : undefined });
}
