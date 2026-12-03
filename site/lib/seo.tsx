import { ldJson, SITE_URL } from "./api";

/** schema.org NutritionInformation for a food or product, per the given portion. */
export const nutritionNode = (n: { kcal?: number; protein?: number; fat?: number; satFat?: number; carbs?: number; fiber?: number; sugar?: number; sodium?: number; cholesterol?: number }, servingSize: string) => ({
  "@type": "NutritionInformation", servingSize,
  ...(n.kcal != null ? { calories: `${Math.round(n.kcal)} calories` } : {}),
  ...(n.protein != null ? { proteinContent: `${n.protein.toFixed(1)} g` } : {}),
  ...(n.fat != null ? { fatContent: `${n.fat.toFixed(1)} g` } : {}),
  ...(n.satFat != null ? { saturatedFatContent: `${n.satFat.toFixed(1)} g` } : {}),
  ...(n.carbs != null ? { carbohydrateContent: `${n.carbs.toFixed(1)} g` } : {}),
  ...(n.fiber != null ? { fiberContent: `${n.fiber.toFixed(1)} g` } : {}),
  ...(n.sugar != null ? { sugarContent: `${n.sugar.toFixed(1)} g` } : {}),
  ...(n.sodium != null ? { sodiumContent: `${Math.round(n.sodium)} mg` } : {}),
  ...(n.cholesterol != null ? { cholesterolContent: `${Math.round(n.cholesterol)} mg` } : {}),
});

/**
 * Structured data for Google. Every page emits one @graph that links:
 * Organization -> WebSite -> WebPage (+ BreadcrumbList, + page-specific nodes).
 */
export const ORG_ID = `${SITE_URL}/#organization`;
export const SITE_ID = `${SITE_URL}/#website`;

const organization = {
  "@type": "Organization", "@id": ORG_ID, name: "CalScan", url: SITE_URL,
  logo: { "@type": "ImageObject", url: `${SITE_URL}/mascot.png`, width: 512, height: 512 },
  description: "CalScan: calories and nutrition facts for foods, packaged products, recipes and restaurant meals, plus AI photo meal scanning on the web, iPhone and Android.",
};
const website = {
  "@type": "WebSite", "@id": SITE_ID, name: "CalScan", url: SITE_URL, publisher: { "@id": ORG_ID }, inLanguage: "en",
  potentialAction: { "@type": "SearchAction", target: { "@type": "EntryPoint", urlTemplate: `${SITE_URL}/search?q={search_term_string}` }, "query-input": "required name=search_term_string" },
};

export interface Crumb { name: string; path: string }

export function pageGraph(o: { path: string; title: string; description: string; crumbs?: Crumb[]; type?: string; modified?: string; extra?: object[] }) {
  const url = `${SITE_URL}${o.path}`;
  const nodes: object[] = [organization, website, {
    "@type": o.type ?? "WebPage", "@id": `${url}#webpage`, url, name: o.title, description: o.description,
    isPartOf: { "@id": SITE_ID }, publisher: { "@id": ORG_ID }, inLanguage: "en",
    ...(o.modified ? { dateModified: o.modified } : {}),
    ...(o.crumbs?.length ? { breadcrumb: { "@id": `${url}#breadcrumb` } } : {}),
  }];
  if (o.crumbs?.length) {
    const all = [{ name: "Home", path: "/" }, ...o.crumbs];
    nodes.push({ "@type": "BreadcrumbList", "@id": `${url}#breadcrumb`, itemListElement: all.map((c, i) => ({ "@type": "ListItem", position: i + 1, name: c.name, item: `${SITE_URL}${c.path}` })) });
  }
  if (o.extra) nodes.push(...o.extra);
  return { "@context": "https://schema.org", "@graph": nodes };
}

export const faqNode = (url: string, qa: [string, string][]) => ({
  "@type": "FAQPage", "@id": `${SITE_URL}${url}#faq`, mainEntity: qa.map(([q, a]) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })),
});

export const itemListNode = (url: string, name: string, items: { name: string; path: string }[]) => ({
  "@type": "ItemList", "@id": `${SITE_URL}${url}#list`, name, numberOfItems: items.length,
  itemListElement: items.map((it, i) => ({ "@type": "ListItem", position: i + 1, name: it.name, url: `${SITE_URL}${it.path}` })),
});

export function JsonLd({ data }: { data: object }) {
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ldJson(data) }} />;
}

/** Visible freshness stamp, like the "Last updated" line Google and readers both look for. */
export function Updated({ iso, prefix = "Updated" }: { iso?: string | null; prefix?: string }) {
  if (!iso) return null;
  const d = new Date(iso);
  if (!Number.isFinite(d.getTime())) return null;
  const mins = Math.max(0, Math.round((Date.now() - d.getTime()) / 60000));
  const rel = mins < 1 ? "just now" : mins < 60 ? `${mins} min ago` : `${Math.round(mins / 60)} h ago`;
  return <span className="meta"><time dateTime={d.toISOString()}>{prefix} {rel}</time></span>;
}
