import { timingSafeEqual } from "node:crypto";
import Fastify, { type FastifyReply, type FastifyRequest } from "fastify";
import cors from "@fastify/cors";
import { env } from "./lib/config.js";
import { callStats } from "./lib/http.js";
import { Engine } from "./engine.js";
import { NUTRIENTS } from "./lib/types.js";
import * as briefMod from "./providers/brief.js";
import { UserStore } from "./lib/users.js";
import { Billing } from "./lib/billing.js";
import { billingRoutes } from "./routes/billing.js";
import { Scanner } from "./lib/scan.js";
import { scanRoutes } from "./routes/scan.js";
import { Planner } from "./lib/planner.js";
import { plannerRoutes } from "./routes/planner.js";
import { cookbookRoutes } from "./routes/cookbook.js";
import { DiaryStore } from "./lib/diary.js";
import { insightRoutes } from "./routes/insights.js";
import { makeMailer } from "./lib/mail.js";

function bearerIs(req: FastifyRequest, token: string): boolean {
  if (!token) return false;
  const a = Buffer.from(req.headers.authorization ?? ""), b = Buffer.from(`Bearer ${token}`);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Behind Cloudflare the real address is in cf-connecting-ip. Loopback (the site's own fetches) is "local". */
function clientIp(req: FastifyRequest): string {
  const cf = req.headers["cf-connecting-ip"];
  if (typeof cf === "string" && /^[0-9a-f:.]{3,45}$/i.test(cf)) return cf;
  const raw = req.socket.remoteAddress ?? "";
  return /^(127\.|::1$|::ffff:127\.)/.test(raw) ? "local" : raw;
}

class Limiter {
  private hits = new Map<string, number[]>();
  constructor(private max: number, private windowMs: number) {}
  take(key: string, now = Date.now()): boolean {
    const list = (this.hits.get(key) ?? []).filter((t) => now - t < this.windowMs);
    if (list.length >= this.max) { this.hits.set(key, list); return false; }
    list.push(now); this.hits.delete(key); this.hits.set(key, list);
    if (this.hits.size > 20_000) for (const k of this.hits.keys()) { this.hits.delete(k); if (this.hits.size <= 15_000) break; }
    return true;
  }
}

/** Free data is the same for everyone, so Cloudflare can cache it at the edge. */
function publicCache(reply: FastifyReply, seconds: number) {
  reply.header("cache-control", `public, max-age=${Math.min(seconds, 30)}, s-maxage=${seconds}, stale-while-revalidate=${seconds * 4}`);
}
function envelope<T>(s: { data: T | null; updatedAt: number | null; source: string; error?: string }) {
  return { data: s.data, meta: { updatedAt: s.updatedAt ? new Date(s.updatedAt).toISOString() : null, source: s.source, stale: !!s.error } };
}
const slugOk = (s: string) => /^[a-z0-9][a-z0-9-]{0,99}$/.test(s);

export async function buildApp(engine: Engine, opts: { logger?: boolean } = {}) {
  const app = Fastify({ logger: opts.logger === false ? false : { level: process.env.NODE_ENV === "production" ? "warn" : "info" }, trustProxy: true });
  const devOrigins = process.env.NODE_ENV === "production" ? [] : [/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/];
  await app.register(cors, { origin: [env.siteOrigin, ...devOrigins], credentials: true });

  // Accounts and Stripe billing
  const users = new UserStore(env.dataDir, env.sessionSecret || "dev-only-secret-change-me");
  const billing = new Billing(env.stripeSecret, env.stripeWebhookSecret, env.siteOrigin, app.log);
  await app.register(billingRoutes, { users, billing });
  const scanner = new Scanner(env.dataDir, engine.layers.scan?.enabled && engine.layers.scan.provider === "anthropic" ? env.anthropicKey : "", () => engine.foods(), app.log);
  await app.register(scanRoutes, { users, scanner });
  const planner = new Planner(env.dataDir, () => engine.foods(), () => engine.recipes());
  await app.register(plannerRoutes, { users, planner });
  await app.register(cookbookRoutes, { users, dataDir: env.dataDir });
  await app.register(insightRoutes, { users, diary: new DiaryStore(env.dataDir), mailer: makeMailer({ resendKey: env.resendKey, from: env.mailFrom, log: app.log }), siteOrigin: env.siteOrigin });
  app.addHook("onClose", async () => users.flush());

  // Product lookups and searches can reach upstream: cap each visitor.
  const readLimit = new Limiter(120, 60_000);
  app.addHook("onRequest", async (req, reply) => {
    if (req.method !== "GET" || !/^\/v1\/(products|search)\b/.test(req.url)) return;
    const ip = clientIp(req);
    if (ip !== "local" && !readLimit.take(ip)) return reply.code(429).header("cache-control", "no-store").header("retry-after", "30").send({ error: "too_many_requests" });
  });

  // ---------- health ----------
  app.get("/v1/health", async (req, reply) => {
    reply.header("cache-control", "no-store");
    const admin = bearerIs(req, env.adminToken);
    const foods = engine.foodsMeta();
    return {
      ok: true, dataMode: env.dataMode, foods: foods.data?.length ?? 0, foodsUpdatedAt: foods.updatedAt ? new Date(foods.updatedAt).toISOString() : null,
      recipes: engine.recipes().length, products: engine.productIndex().length, restaurants: engine.restaurantList().length,
      briefs: { ...engine.briefStats(), note: briefMod.lastNote || undefined },
      billing: { stripe: billing.enabled, webhook: !!env.stripeWebhookSecret, mail: !!env.resendKey, users: users.count() },
      scan: { engine: scanner.enabled ? "live" : "demo" },
      ...(admin ? { layers: engine.cache.status(), upstream: callStats() } : {}),
    };
  });
  app.get("/v1/nutrients", async (_req, reply) => { publicCache(reply, 86400); return { data: NUTRIENTS }; });

  // ---------- foods ----------
  app.get("/v1/foods", async (req, reply) => {
    publicCache(reply, 600);
    const q = req.query as { sector?: string; lite?: string; limit?: string };
    let list = engine.foods();
    if (q.sector) list = list.filter((f) => f.sector === q.sector);
    const limit = Math.min(Number(q.limit ?? 500), 1000);
    const m = engine.foodsMeta();
    return { ...envelope({ ...m, data: list.slice(0, limit).map((f) => (q.lite === "0" ? f : engine.lite(f))) }), total: list.length };
  });
  app.get("/v1/foods/:slug", async (req, reply) => {
    const { slug } = req.params as { slug: string };
    if (!slugOk(slug)) return reply.code(404).send({ error: "not_found" });
    const f = engine.food(slug);
    if (!f) return reply.code(404).header("cache-control", "public, max-age=300").send({ error: "not_found" });
    publicCache(reply, 600);
    const m = engine.foodsMeta();
    return { data: f, brief: engine.brief(slug), related: engine.related(f), sector: engine.sector(f.sector), meta: envelope({ ...m, data: null }).meta };
  });
  app.get("/v1/compare/:a/:b", async (req, reply) => {
    const { a, b } = req.params as { a: string; b: string };
    if (!slugOk(a) || !slugOk(b) || a === b) return reply.code(404).send({ error: "not_found" });
    const fa = engine.food(a), fb = engine.food(b);
    if (!fa || !fb) return reply.code(404).header("cache-control", "public, max-age=300").send({ error: "not_found" });
    publicCache(reply, 600);
    return { data: { a: fa, b: fb } };
  });
  app.get("/v1/sectors", async (_req, reply) => { publicCache(reply, 600); return { data: engine.sectorList() }; });
  app.get("/v1/sectors/:id", async (req, reply) => {
    const { id } = req.params as { id: string };
    const s = engine.sector(id);
    if (!s) return reply.code(404).send({ error: "not_found" });
    publicCache(reply, 600);
    const foods = engine.foods().filter((f) => f.sector === id);
    return { data: { sector: { ...s, count: foods.length }, foods } };
  });
  app.get("/v1/trending", async (_req, reply) => { publicCache(reply, 300); return { data: engine.trending(10) }; });

  // ---------- products ----------
  app.get("/v1/products/:barcode", async (req, reply) => {
    const { barcode } = req.params as { barcode: string };
    const code = barcode.replace(/\D/g, "");
    if (!/^\d{6,14}$/.test(code)) return reply.code(404).send({ error: "not_found" });
    const p = await engine.product(code);
    if (!p) return reply.code(404).header("cache-control", "public, max-age=3600").send({ error: "not_found" });
    publicCache(reply, 3600);
    return { data: p };
  });
  app.get("/v1/products", async (req, reply) => {
    const q = String((req.query as { q?: string }).q ?? "").trim().slice(0, 60);
    if (q.length < 2) return reply.code(400).send({ error: "query_too_short" });
    publicCache(reply, 3600);
    return { data: await engine.productSearch(q) };
  });
  app.get("/v1/products/popular", async (_req, reply) => { publicCache(reply, 1800); return { data: engine.popularProducts() }; });
  app.get("/v1/products-index", async (_req, reply) => { publicCache(reply, 3600); return { data: engine.productIndex() }; });

  // ---------- recipes ----------
  app.get("/v1/recipes", async (req, reply) => {
    publicCache(reply, 600);
    const q = req.query as { category?: string; area?: string };
    let list = engine.recipes();
    if (q.category) list = list.filter((r) => r.category.toLowerCase() === q.category!.toLowerCase());
    if (q.area) list = list.filter((r) => r.area.toLowerCase() === q.area!.toLowerCase());
    return { data: list.map(({ steps, ingredients, ...r }) => ({ ...r, ingredientCount: ingredients.length })), total: list.length };
  });
  app.get("/v1/recipes/:slug", async (req, reply) => {
    const { slug } = req.params as { slug: string };
    if (!slugOk(slug)) return reply.code(404).send({ error: "not_found" });
    const r = engine.recipe(slug);
    if (!r) return reply.code(404).header("cache-control", "public, max-age=300").send({ error: "not_found" });
    publicCache(reply, 600);
    const related = engine.recipes().filter((x) => x.slug !== slug && (x.category === r.category || x.area === r.area)).slice(0, 6).map(({ steps, ingredients, ...x }) => x);
    return { data: r, related };
  });

  // ---------- restaurants ----------
  app.get("/v1/restaurants", async (_req, reply) => { publicCache(reply, 3600); return { data: engine.restaurantList() }; });
  app.get("/v1/restaurants/:slug", async (req, reply) => {
    const { slug } = req.params as { slug: string };
    const r = engine.restaurant(slug);
    if (!r) return reply.code(404).send({ error: "not_found" });
    publicCache(reply, 3600);
    return { data: r };
  });

  // ---------- search ----------
  app.get("/v1/search", async (req, reply) => {
    const q = String((req.query as { q?: string }).q ?? "").trim().slice(0, 60);
    reply.header("cache-control", "public, max-age=60, s-maxage=300");
    if (q.length < 2) return { data: [] };
    engine.countSearch(q);
    return { data: engine.search(q) };
  });

  // ---------- images and IndexNow ----------
  app.get("/v1/img/:file", async (req, reply) => {
    const m = /^([a-z0-9][a-z0-9-]{0,90})\.webp$/.exec((req.params as { file: string }).file);
    const buf = m ? await engine.images.get(m[1]) : null;
    if (!buf) return reply.code(404).header("cache-control", "public, max-age=300").send({ error: "image_not_found" });
    return reply.header("content-type", "image/webp").header("cache-control", "public, max-age=2592000, immutable").send(buf);
  });
  app.get("/v1/indexnow/:file", async (req, reply) => {
    const k = engine.indexNow.keyFile((req.params as { file: string }).file);
    if (!k) return reply.code(404).send({ error: "not_found" });
    return reply.header("content-type", "text/plain").send(k);
  });

  return app;
}
