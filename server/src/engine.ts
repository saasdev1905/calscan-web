import { existsSync, readdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { Cache } from "./lib/cache.js";
import { ImageStore } from "./lib/images.js";
import { CONFIG_DIR, env, loadLayers, readJson, type LayerConfig } from "./lib/config.js";
import { sleep } from "./lib/http.js";
import type { Food, FoodLite, Nutrients, Portion, Product, Recipe, Restaurant, SearchHit, Sector, SectorId } from "./lib/types.js";
import { fetchChain, type Chain } from "./providers/usdaRestaurants.js";
import { estimateRecipe } from "./lib/recipeNutrition.js";
import { pickHit, qualityScore, usdaFood, usdaSearch } from "./providers/usda.js";
import { offProduct, offSearch, toProduct, type OffRules } from "./providers/openfoodfacts.js";
import { mealdbAll } from "./providers/mealdb.js";
import { writeBrief } from "./providers/brief.js";
import { IndexNow } from "./providers/indexnow.js";
import * as demo from "./providers/demo.js";

type Log = { info: (o: any, m?: string) => void; warn: (o: any, m?: string) => void };

interface CuratedFood { slug: string; name: string; sector: SectorId; query: string; fdcId?: number; aliases: string[]; portions: Portion[]; rank: number }

/** Minimum data quality for a food page to exist (see qualityScore). */
export const MIN_FOOD_QUALITY = 60;

/**
 * The engine reads layers.json and runs each layer with the provider named
 * there. Scheduled layers (foods, recipes) write into the cache on a timer;
 * on-demand layers (products) use cache.remember() so a visitor never
 * triggers more than one upstream call per product per month.
 */
export class Engine {
  cache: Cache;
  images: ImageStore;
  layers: Record<string, LayerConfig>;
  readonly indexNow: IndexNow;
  private timers: NodeJS.Timeout[] = [];
  private running = new Set<string>();
  private curated: CuratedFood[] = [];
  private sectors: Sector[] = [];
  /** hand-made chains (config/restaurants/*.json); they override the USDA-built ones with the same slug */
  private restaurantFiles: Restaurant[] = [];
  /** foodSlug -> brief text, persisted */
  private briefs = new Map<string, string>();
  private briefsToday = { day: "", n: 0 };
  /** Search counts (what people look for), persisted daily; feeds "most searched". */
  private searches = new Map<string, number>();

  constructor(private log: Log) {
    this.layers = loadLayers();
    this.cache = new Cache(join(env.dataDir, "snapshot.json"));
    this.images = new ImageStore(join(env.dataDir, "img"), env.siteOrigin);
    this.indexNow = new IndexNow(env.indexNowKey, env.indexNowEnabled, env.siteOrigin, log);
    this.curated = readJson<{ foods: CuratedFood[] }>("foods.json").foods;
    this.sectors = readJson<Sector[]>("sectors.json");
    this.restaurantFiles = loadRestaurants();
    this.loadJson("briefs.json", (o: Record<string, string>) => { for (const [k, v] of Object.entries(o)) this.briefs.set(k, v); });
    this.loadJson("searches.json", (o: Record<string, number>) => { for (const [k, v] of Object.entries(o)) this.searches.set(k, v); });
  }

  private loadJson<T>(file: string, apply: (o: T) => void) {
    const p = join(env.dataDir, file);
    try { if (existsSync(p)) apply(JSON.parse(readFileSync(p, "utf8"))); } catch (e) { this.log.warn({ file, err: String(e) }, "could not read"); }
  }
  private saveJson(file: string, obj: unknown) {
    const p = join(env.dataDir, file);
    try { writeFileSync(p + ".tmp", JSON.stringify(obj)); renameSync(p + ".tmp", p); } catch (e) { this.log.warn({ file, err: String(e) }, "could not write"); }
  }

  /** Serve the last snapshot right away; refreshes come in the background. */
  warm() {
    const n = this.cache.loadSnapshot();
    this.log.info({ keys: n, foods: this.foods().length, recipes: this.recipes().length }, "warm start");
  }

  async start() {
    const every = (name: string, sec: number, fn: () => Promise<void>) => {
      const tick = async () => {
        if (this.running.has(name)) return;
        this.running.add(name);
        try { await fn(); this.cache.saveSnapshot(); }
        catch (e) { this.cache.setError(name, this.layers[name]?.provider ?? "?", String(e)); this.log.warn({ layer: name, err: String(e) }, "layer refresh failed"); }
        finally { this.running.delete(name); }
      };
      tick();
      this.timers.push(setInterval(tick, sec * 1000));
    };
    const L = this.layers;
    if (L.foods?.enabled) every("foods", L.foods.refreshSec ?? 604800, () => this.refreshFoods());
    if (L.recipes?.enabled) every("recipes", L.recipes.refreshSec ?? 86400, () => this.refreshRecipes());
    if (L.restaurants?.enabled && L.restaurants.provider === "usda") every("restaurants", L.restaurants.refreshSec ?? 604800, () => this.refreshRestaurants());
    if (L.products?.enabled && L.products.provider !== "demo") every("products-seed", 86400, () => this.seedProducts());
    if (L.products?.provider === "demo") this.cache.set("products:index", demo.DEMO_PRODUCTS.map((p) => p.slug), "demo");
    for (const p of demo.DEMO_PRODUCTS) if (L.products?.provider === "demo") this.cache.set(`product:${p.barcode}`, p, "demo");
    this.timers.push(setInterval(() => this.writeBriefs().catch((e) => this.log.warn({ err: String(e) }, "briefs")), 90_000));
    this.timers.push(setInterval(() => { this.saveJson("searches.json", Object.fromEntries(this.searches)); this.indexNow.flush().catch(() => {}); }, 300_000));
  }

  stop() { for (const t of this.timers) clearInterval(t); this.cache.saveSnapshot(); this.saveJson("searches.json", Object.fromEntries(this.searches)); }

  // ---------- foods (tier 1) ----------

  /**
   * One USDA lookup per curated food, then weekly refresh. Foods already in
   * the cache are refreshed last so a restart never blocks on the slow ones.
   */
  private async refreshFoods() {
    const cfg = this.layers.foods;
    const existing = (this.cache.get<Food[]>("foods").data ?? []);
    const byId = new Map(existing.map((f) => [f.slug, f]));
    const out: Food[] = [];
    let changed = 0;
    for (const c of [...this.curated].sort((a, b) => (byId.has(a.slug) ? 1 : 0) - (byId.has(b.slug) ? 1 : 0))) {
      const prev = byId.get(c.slug);
      try {
        const f = cfg.provider === "demo" ? this.demoFood(c) : await this.usdaFoodFor(c, prev);
        if (f) { out.push(f); if (!prev || prev.updatedAt !== f.updatedAt) changed++; }
        else if (prev) out.push(prev);
      } catch (e) {
        if (prev) out.push(prev);
        this.log.warn({ food: c.slug, err: String(e) }, "food lookup failed");
      }
      if (cfg.provider !== "demo" && !prev) {
        // during the initial load, keep serving everything already known alongside what has just arrived
        const have = new Set(out.map((f) => f.slug));
        this.publish([...out, ...existing.filter((f) => !have.has(f.slug))]);
        if (out.length % 20 === 0) this.cache.saveSnapshot(); // a restart mid-load keeps what was fetched
        await sleep(cfg.options?.pauseMs ?? 1200);
      }
    }
    this.publish(out);
    this.log.info({ foods: out.length, changed }, "foods refreshed");
    this.reestimateRecipes();
  }

  /** Recipe nutrition depends on the food table; redo it (cheap, in memory) whenever the foods change. */
  private reestimateRecipes() {
    const list = this.recipes();
    if (!list.length) return;
    const foods = this.foods();
    let n = 0;
    for (const r of list) { r.nutrition = estimateRecipe(r, foods); if (r.nutrition) n++; }
    this.cache.set("recipes", list, this.layers.recipes?.provider ?? "mealdb");
    this.log.info({ recipes: list.length, withNutrition: n }, "recipe nutrition re-estimated");
  }

  private publish(foods: Food[]) {
    const sorted = [...foods].filter((f) => f.quality >= MIN_FOOD_QUALITY).sort((a, b) => a.rank - b.rank);
    this.cache.set("foods", sorted, this.layers.foods.provider);
    const paths = sorted.map((f) => `/calories/${f.slug}`);
    this.indexNow.add(paths);
  }

  private demoFood(c: CuratedFood): Food | null {
    // Real numbers for the demo set; sector-typical placeholders for the rest so every page and the planner work offline.
    const d = demo.DEMO_FOODS[c.slug] ?? { fdcId: 0, per100g: demo.sectorTypical(c.sector) };
    return { slug: c.slug, name: c.name, sector: c.sector, aliases: c.aliases, fdcId: d.fdcId || null, source: "demo", sourceName: c.query, per100g: d.per100g, portions: c.portions, quality: Math.max(60, qualityScore(d.per100g)), rank: c.rank, updatedAt: "2026-11-01T00:00:00Z" };
  }

  private async usdaFoodFor(c: CuratedFood, prev?: Food): Promise<Food | null> {
    const cfg = this.layers.foods;
    // Weekly refresh: keep the pinned id, only re-read the numbers.
    if (prev && prev.fdcId && Date.now() - Date.parse(prev.updatedAt) < (cfg.refreshSec ?? 604800) * 1000) return prev;
    let fdcId = c.fdcId ?? prev?.fdcId ?? null;
    if (!fdcId) {
      const hit = pickHit(c.query, await usdaSearch(env.usdaKey, c.query, cfg.options?.dataTypes ?? ["Foundation", "SR Legacy"]));
      if (!hit) { this.log.warn({ food: c.slug, query: c.query }, "no USDA match"); return null; }
      fdcId = hit.fdcId;
    }
    const d = await usdaFood(env.usdaKey, fdcId);
    const per100g = d.per100g;
    const quality = qualityScore(per100g);
    if (quality < MIN_FOOD_QUALITY) this.log.warn({ food: c.slug, fdcId, quality }, "food below quality bar, no page");
    // Our portions first (they match what people search), USDA's after, no duplicates by grams
    const portions = [...c.portions];
    for (const p of d.portions) if (!portions.some((q) => Math.abs(q.grams - p.grams) < 1)) portions.push(p);
    return { slug: c.slug, name: c.name, sector: c.sector, aliases: c.aliases, fdcId, source: `USDA FoodData Central (${d.dataType})`, sourceName: d.description, per100g, portions: portions.slice(0, 8), quality, rank: c.rank, updatedAt: new Date().toISOString() };
  }

  foods(): Food[] { return this.cache.get<Food[]>("foods").data ?? []; }
  food(slug: string): Food | null { return this.foods().find((f) => f.slug === slug) ?? null; }
  foodsMeta() { return this.cache.get<Food[]>("foods"); }
  lite(f: Food): FoodLite { const n = f.per100g; return { slug: f.slug, name: f.name, sector: f.sector, kcal: n.kcal ?? null, protein: n.protein ?? null, fat: n.fat ?? null, carbs: n.carbs ?? null, fiber: n.fiber ?? null, sugar: n.sugar ?? null, rank: f.rank, image: f.image }; }
  sectorList(): Sector[] { const foods = this.foods(); return this.sectors.map((s) => ({ ...s, count: foods.filter((f) => f.sector === s.id).length })); }
  sector(id: string): Sector | null { return this.sectors.find((s) => s.id === id) ?? null; }
  brief(slug: string): string | null { return this.briefs.get(slug) ?? null; }

  /** Foods in the same sector, nearest by calories (what a reader compares against). */
  related(f: Food, n = 8): FoodLite[] {
    const k = f.per100g.kcal ?? 0;
    return this.foods().filter((x) => x.slug !== f.slug && x.sector === f.sector).sort((a, b) => Math.abs((a.per100g.kcal ?? 0) - k) - Math.abs((b.per100g.kcal ?? 0) - k)).slice(0, n).map((x) => this.lite(x));
  }

  // ---------- products (tier 3) ----------

  private offRules(): OffRules {
    const o = this.layers.products?.options ?? {};
    return { minNutrients: o.minNutrients ?? 8, minScans: o.minScans ?? 50, maxAgeDays: o.maxAgeDays ?? 730 };
  }

  /** null = exists upstream but fails our rules or does not exist. */
  async product(barcode: string): Promise<Product | null> {
    if (!/^\d{6,14}$/.test(barcode)) return null;
    const key = `product:${barcode}`;
    const ttl = (this.layers.products?.cacheSec?.product ?? 2_592_000) * 1000;
    if (this.layers.products?.provider === "demo") return this.cache.get<Product>(key).data;
    const r = await this.cache.remember<Product | null>(key, ttl, async () => {
      const raw = await offProduct(barcode);
      const p = raw ? toProduct(raw, this.offRules()) : null;
      if (p) { p.image = this.images.ref(`product-${p.barcode}`, p.image) ?? p.image; this.indexProduct(p.slug); }
      return { data: p, source: "openfoodfacts", ttlMs: p ? ttl : 86_400_000 };
    });
    return r.data;
  }

  private indexProduct(slug: string) {
    const idx = new Set(this.cache.get<string[]>("products:index").data ?? []);
    if (idx.has(slug)) return;
    idx.add(slug);
    this.cache.set("products:index", [...idx].slice(-50_000), "openfoodfacts");
    this.indexNow.add([`/nutrition/${slug}`]);
  }

  /** Slugs of products we have made pages for (sitemap). */
  productIndex(): string[] { return this.cache.get<string[]>("products:index").data ?? []; }
  /** Cached products, most scanned first (no network; whatever is warm right now). */
  popularProducts(limit = 60): Product[] {
    const out: Product[] = [];
    for (const slug of this.productIndex()) {
      const code = slug.match(/(\d{6,14})$/)?.[1];
      const p = code ? this.cache.get<Product>(`product:${code}`).data : null;
      if (p && englishMarket(p)) out.push(p);
    }
    return out.sort((a, b) => b.popularity - a.popularity).slice(0, limit);
  }

  async productSearch(q: string): Promise<Product[]> {
    if (this.layers.products?.provider === "demo") return demo.DEMO_PRODUCTS.filter((p) => `${p.brand} ${p.name}`.toLowerCase().includes(q.toLowerCase()));
    const ttl = (this.layers.products?.cacheSec?.search ?? 86_400) * 1000;
    const r = await this.cache.remember<Product[]>(`psearch:${q.toLowerCase()}`, ttl, async () => {
      const rules = this.offRules();
      const list = (await offSearch(q)).map((p) => toProduct(p, rules)).filter((p): p is Product => !!p).slice(0, 12);
      for (const p of list) { this.cache.set(`product:${p.barcode}`, p, "openfoodfacts", (this.layers.products?.cacheSec?.product ?? 2_592_000) * 1000); this.indexProduct(p.slug); }
      return { data: list, source: "openfoodfacts" };
    });
    return r.data;
  }

  /** Popular barcodes from config, fetched once a day so their pages are warm and in the sitemap. */
  /**
   * Seed the packaged-product tier so the pages are not empty on day one:
   * config/products-seed.json holds search terms (brands, staples) and/or
   * barcodes. Each term is searched on Open Food Facts sorted by scan count;
   * only products passing the quality rules (photo, nutrients, recent edit,
   * enough scans) are kept. Daily, cheap: ~1 request per term.
   */
  private async seedProducts() {
    const file = this.layers.products?.options?.seedBarcodes;
    if (!file) return;
    const p = resolve(CONFIG_DIR, "..", file);
    if (!existsSync(p)) return;
    const seeds = JSON.parse(readFileSync(p, "utf8")) as string[];
    const ttl = (this.layers.products?.cacheSec?.product ?? 2_592_000) * 1000;
    const rules = this.offRules();
    let kept = 0;
    for (const seed of seeds) {
      try {
        if (/^\d{6,14}$/.test(seed)) { if (await this.product(seed)) kept++; continue; }
        const raws = await offSearch(seed);
        for (const raw of raws) {
          const prod = toProduct(raw, rules);
          if (!prod) continue;
          // English-language site: seed only products sold in English-speaking markets or with an English name
          if (!englishMarket(prod) && !raw.product_name_en) continue;
          if (/[äöüßéèêàçñ]/i.test(prod.name)) continue;
          const key = `product:${prod.barcode}`;
          if (this.cache.get<Product>(key).data) continue;
          prod.image = this.images.ref(`product-${prod.barcode}`, prod.image) ?? prod.image;
          this.cache.set(key, prod, "openfoodfacts", ttl);
          this.indexProduct(prod.slug);
          kept++;
        }
      } catch (e) { this.log.warn({ seed, err: String(e) }, "product seed failed"); }
      await sleep(this.layers.products?.options?.pauseMs ?? 1500);
    }
    this.cache.saveSnapshot();
    this.log.info({ seeds: seeds.length, kept, index: this.productIndex().length }, "products seeded");
  }

  // ---------- recipes ----------

  private async refreshRecipes() {
    const cfg = this.layers.recipes;
    const list = cfg.provider === "demo" ? demo.DEMO_RECIPES : await mealdbAll(cfg.options?.pauseMs ?? 400);
    const foods = this.foods();
    for (const r of list) {
      r.nutrition = estimateRecipe(r, foods);
      if (r.image) r.image = this.images.ref(`recipe-${r.id}`, r.image) ?? r.image;
    }
    this.cache.set("recipes", list, cfg.provider);
    this.indexNow.add(list.map((r) => `/recipes/${r.slug}`));
    this.log.info({ recipes: list.length, withNutrition: list.filter((r) => r.nutrition).length }, "recipes refreshed");
  }
  recipes(): Recipe[] { return this.cache.get<Recipe[]>("recipes").data ?? []; }
  recipe(slug: string): Recipe | null { return this.recipes().find((r) => r.slug === slug) ?? null; }

  // ---------- restaurants (tier 2: USDA-built chains + our own files) ----------
  private get restaurants(): Restaurant[] {
    const built = this.cache.get<Restaurant[]>("restaurants").data ?? [];
    const own = new Set(this.restaurantFiles.map((r) => r.slug));
    // a page with two items looks like a broken page: chains need at least 5 items to get one
    return [...this.restaurantFiles, ...built.filter((r) => !own.has(r.slug))].filter((r) => r.items.length >= 5).sort((a, b) => a.name.localeCompare(b.name));
  }
  restaurantList(): (Omit<Restaurant, "items"> & { items: number })[] { return this.restaurants.map(({ items, ...r }) => ({ ...r, items: items.length })); }
  restaurant(slug: string): Restaurant | null { return this.restaurants.find((r) => r.slug === slug) ?? null; }

  /** One chain at a time, publishing after each so pages appear as they are built; weekly refresh. */
  private async refreshRestaurants() {
    const cfg = this.layers.restaurants;
    const chains = readJson<{ chains: Chain[] }>("chains.json").chains;
    const prev = new Map((this.cache.get<Restaurant[]>("restaurants").data ?? []).map((r) => [r.slug, r]));
    const fresh = (r?: Restaurant) => r && Date.now() - Date.parse(r.updatedAt) < (cfg.refreshSec ?? 604800) * 1000 && !r.items.some((i) => /^(item|serving|sandwich|piece|slice)\b/.test(i.serving)); // old label format = rebuild
    const out: Restaurant[] = [];
    for (const c of chains) {
      const old = prev.get(c.slug);
      if (fresh(old)) { out.push(old!); continue; }
      const r = await fetchChain(env.usdaKey, c, cfg.options?.pauseMs ?? 1200, this.log);
      if (r) out.push(r); else if (old) out.push(old);
      this.cache.set("restaurants", [...out, ...[...prev.values()].filter((p) => !out.some((o) => o.slug === p.slug))], "usda");
      this.cache.saveSnapshot();
      this.indexNow.add(out.map((x) => `/restaurants/${x.slug}`));
    }
    this.cache.set("restaurants", out, "usda");
    this.log.info({ chains: out.length, items: out.reduce((a, r) => a + r.items.length, 0) }, "restaurants refreshed");
  }

  // ---------- search ----------
  search(q: string, limit = 8): SearchHit[] {
    const t = q.toLowerCase().trim();
    if (!t) return [];
    const score = (name: string, aliases: string[] = []) => {
      const n = name.toLowerCase();
      if (n === t) return 100;
      if (n.startsWith(t)) return 80;
      if (aliases.some((a) => a.toLowerCase() === t)) return 90;
      if (aliases.some((a) => a.toLowerCase().startsWith(t))) return 70;
      if (n.includes(t)) return 50;
      if (aliases.some((a) => a.toLowerCase().includes(t))) return 40;
      return 0;
    };
    const hits: { s: number; h: SearchHit }[] = [];
    for (const f of this.foods()) { const s = score(f.name, f.aliases); if (s) hits.push({ s: s + (300 - Math.min(f.rank, 299)) / 300, h: { kind: "food", id: f.slug, name: f.name, sub: this.sector(f.sector)?.name ?? "", href: `/calories/${f.slug}`, kcal: f.per100g.kcal ?? null, image: f.image } }); }
    for (const r of this.recipes()) { const s = score(r.name, r.tags); if (s) hits.push({ s: s - 20, h: { kind: "recipe", id: r.slug, name: r.name, sub: `${r.area} recipe`, href: `/recipes/${r.slug}`, kcal: r.nutrition?.perServing.kcal ?? null, image: r.image } }); }
    for (const r of this.restaurants) for (const it of r.items) { const s = score(`${r.name} ${it.name}`) || score(it.name); if (s) hits.push({ s: s - 10, h: { kind: "restaurant", id: `${r.slug}/${it.slug}`, name: it.name, sub: r.name, href: `/restaurants/${r.slug}#${it.slug}`, kcal: it.nutrients.kcal ?? null } }); }
    return hits.sort((a, b) => b.s - a.s).slice(0, limit).map((x) => x.h);
  }
  countSearch(q: string) { const t = q.toLowerCase().trim().slice(0, 40); if (t.length >= 2) this.searches.set(t, (this.searches.get(t) ?? 0) + 1); }
  /** Most searched foods that exist on the site (menu block). */
  trending(n = 10): FoodLite[] {
    const foods = this.foods();
    const hit = (t: string) => foods.find((f) => f.name.toLowerCase() === t || f.aliases.some((a) => a.toLowerCase() === t));
    const out: FoodLite[] = [];
    for (const [t] of [...this.searches.entries()].sort((a, b) => b[1] - a[1])) { const f = hit(t); if (f && !out.some((x) => x.slug === f.slug)) out.push(this.lite(f)); if (out.length >= n) break; }
    for (const f of foods) { if (out.length >= n) break; if (!out.some((x) => x.slug === f.slug)) out.push(this.lite(f)); }
    return out;
  }

  // ---------- briefs ----------
  private async writeBriefs() {
    if (!env.anthropicKey || !this.layers.brief?.enabled || this.layers.brief.provider === "demo") return;
    const day = new Date().toISOString().slice(0, 10);
    if (this.briefsToday.day !== day) this.briefsToday = { day, n: 0 };
    let wrote = 0;
    for (const f of this.foods()) {
      if (this.briefs.has(f.slug)) continue;
      if (this.briefsToday.n >= env.briefsPerDay || wrote >= 5) break;
      this.briefsToday.n++;
      const text = await writeBrief(env.anthropicKey, f);
      if (text) { this.briefs.set(f.slug, text); wrote++; }
    }
    if (wrote) this.saveJson("briefs.json", Object.fromEntries(this.briefs));
  }
  briefStats() { return { stored: this.briefs.size, today: this.briefsToday.n, cap: env.briefsPerDay, on: !!env.anthropicKey }; }
}

/** config/restaurants/*.json, one file per chain. */
function loadRestaurants(): Restaurant[] {
  const dir = resolve(CONFIG_DIR, "restaurants");
  if (!existsSync(dir)) return [];
  const out: Restaurant[] = [];
  for (const f of readdirSync(dir)) {
    if (!f.endsWith(".json")) continue;
    try { const r = JSON.parse(readFileSync(join(dir, f), "utf8")) as Restaurant; if (r.slug && r.items?.length) out.push(r); } catch {}
  }
  return out.sort((a, b) => a.name.localeCompare(b.name));
}

/** Sold in an English-speaking market (Open Food Facts country tags are like "united-states"). */
export const englishMarket = (p: Product) => /united[- ]states|united[- ]kingdom|canada|australia|ireland|new[- ]zealand/i.test(p.countries.join(" "));

export type { Nutrients };
