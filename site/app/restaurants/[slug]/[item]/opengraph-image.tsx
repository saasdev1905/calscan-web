import { getRestaurant } from "@/lib/api";
import { ogCard, OG_SIZE } from "@/lib/og";
export const runtime = "nodejs";
export const alt = "Menu item calories";
export const size = OG_SIZE;
export const contentType = "image/png";
export default async function Image({ params }: { params: Promise<{ slug: string; item: string }> }) {
  const { slug, item } = await params;
  const r = (await getRestaurant(slug))?.data;
  const i = r?.items.find((x) => x.slug === item);
  if (!r || !i) return ogCard({ eyebrow: "restaurant_calories", title: "Menu nutrition" });
  return ogCard({ eyebrow: r.slug.replace(/-/g, "_"), title: `${r.name} ${i.name}`, big: String(Math.round(i.nutrients.kcal ?? 0)), unit: `kcal per ${i.serving}`, sub: `${Math.round(i.nutrients.protein ?? 0)} g protein · ${Math.round(i.nutrients.fat ?? 0)} g fat · ${Math.round(i.nutrients.carbs ?? 0)} g carbs` });
}
