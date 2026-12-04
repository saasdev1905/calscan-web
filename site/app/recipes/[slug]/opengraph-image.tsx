import { getRecipe } from "@/lib/api";
import { ogCard, OG_SIZE } from "@/lib/og";
export const runtime = "nodejs";
export const alt = "Recipe with nutrition per serving";
export const size = OG_SIZE;
export const contentType = "image/png";
export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const r = (await getRecipe(slug))?.data;
  if (!r) return ogCard({ eyebrow: "recipes", title: "Recipes with nutrition per serving" });
  const k = r.nutrition?.perServing.kcal;
  return ogCard({ eyebrow: `${r.category.toLowerCase()}_recipe`, title: r.name, big: k != null ? String(Math.round(k)) : undefined, unit: k != null ? "kcal per serving" : undefined, sub: `${r.ingredients.length} ingredients · ${r.steps.length} steps${r.area !== "Unknown" ? ` · ${r.area}` : ""}` });
}
