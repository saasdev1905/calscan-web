import type { MetadataRoute } from "next";
import { getFoods, getProductIndex, getRecipes, getRestaurant, getRestaurants, getSectors, soft, SITE_URL } from "@/lib/api";
import { CALCS } from "@/lib/calculators";
import { PRODUCTS } from "@/lib/products";
// If the API is down this throws, and Next keeps serving the last good sitemap.

export const revalidate = 3600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const foods = (await getFoods())?.data ?? [];
  const sectors = (await soft(getSectors()))?.data ?? [];
  const recipes = (await soft(getRecipes()))?.data ?? [];
  const products = (await soft(getProductIndex()))?.data ?? [];
  const restaurants = (await soft(getRestaurants()))?.data ?? [];
  const menuItems: { r: string; i: string; at: string }[] = [];
  for (const r of restaurants) { const full = await soft(getRestaurant(r.slug)); for (const i of full?.data.items ?? []) menuItems.push({ r: r.slug, i: i.slug, at: r.updatedAt }); }
  const now = new Date();
  const u = (path: string, o: Partial<MetadataRoute.Sitemap[number]> = {}) => ({ url: `${SITE_URL}${path}`, lastModified: now, ...o });
  // Popular pairs: the first 40 foods against their nearest sector neighbours, one canonical order each
  const pairs = new Set<string>();
  for (const f of foods.slice(0, 40)) for (const g of foods.filter((x) => x.sector === f.sector && x.slug !== f.slug).slice(0, 3)) pairs.add([f.slug, g.slug].sort().join("-vs-"));
  return [
    u("/", { changeFrequency: "daily", priority: 1 }),
    u("/calories", { changeFrequency: "weekly", priority: 0.9 }),
    ...["high-protein", "low-calorie", "high-fiber", "low-carb", "low-fat", "low-sugar"].map((g) => u(`/calories?goal=${g}`, { changeFrequency: "weekly", priority: 0.7 })),
    // Tier 1 foods: the most searched get crawled most
    ...foods.map((f) => u(`/calories/${f.slug}`, { changeFrequency: (f.rank <= 100 ? "weekly" : "monthly") as "weekly" | "monthly", priority: f.rank <= 50 ? 0.9 : f.rank <= 150 ? 0.8 : 0.7 })),
    u("/sectors", { changeFrequency: "weekly", priority: 0.7 }),
    ...sectors.map((s) => u(`/sectors/${s.id}`, { changeFrequency: "weekly", priority: 0.7 })),
    u("/compare", { changeFrequency: "monthly", priority: 0.6 }),
    ...[...pairs].map((p) => u(`/compare/${p}`, { changeFrequency: "monthly", priority: 0.5 })),
    u("/nutrition", { changeFrequency: "weekly", priority: 0.7 }),
    // Tier 3 products: only the ones we have already made pages for (pulled by a visitor or a seed), low priority
    ...products.slice(-5000).map((s) => u(`/nutrition/${s}`, { changeFrequency: "monthly", priority: 0.4 })),
    u("/recipes", { changeFrequency: "weekly", priority: 0.7 }),
    ...recipes.map((r) => u(`/recipes/${r.slug}`, { lastModified: new Date(r.updatedAt), changeFrequency: "monthly", priority: r.nutrition ? 0.6 : 0.4 })),
    u("/restaurants", { changeFrequency: "weekly", priority: 0.7 }),
    ...restaurants.map((r) => u(`/restaurants/${r.slug}`, { lastModified: new Date(r.updatedAt), changeFrequency: "monthly", priority: 0.7 })),
    ...menuItems.map((m) => u(`/restaurants/${m.r}/${m.i}`, { lastModified: new Date(m.at), changeFrequency: "monthly", priority: 0.6 })),
    u("/calculators", { changeFrequency: "monthly", priority: 0.8 }),
    ...CALCS.map((c) => u(`/calculators/${c.slug}`, { changeFrequency: "monthly", priority: 0.8 })),
    u("/diary", { changeFrequency: "monthly", priority: 0.5 }),
    u("/scan", { changeFrequency: "monthly", priority: 0.8 }),
    u("/pro", { changeFrequency: "monthly", priority: 0.7 }),
    ...PRODUCTS.map((p) => u(`/pro/${p.id}`, { changeFrequency: "monthly", priority: 0.7 })),
    u("/about", { changeFrequency: "yearly", priority: 0.3 }),
    u("/methodology", { changeFrequency: "yearly", priority: 0.3 }),
    u("/contact", { changeFrequency: "yearly", priority: 0.2 }),
    u("/terms", { changeFrequency: "yearly", priority: 0.1 }),
    u("/privacy", { changeFrequency: "yearly", priority: 0.1 }),
  ];
}
