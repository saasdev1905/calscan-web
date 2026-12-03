import type { FastifyInstance, FastifyReply } from "fastify";
import { Scanner, type ScanItem } from "../lib/scan.js";
import { UserStore } from "../lib/users.js";
import { currentUserOf } from "./billing.js";

class Limiter {
  private hits = new Map<string, number[]>();
  constructor(private max: number, private windowMs: number) {}
  take(key: string, now = Date.now()) { const l = (this.hits.get(key) ?? []).filter((t) => now - t < this.windowMs); if (l.length >= this.max) return false; l.push(now); this.hits.set(key, l); return true; }
}

/**
 *   GET  /v1/scan/status          -> can this user scan? (subscription or credits)
 *   POST /v1/scan   {image: dataURL or base64 jpeg/png/webp, up to ~6 MB}
 *   GET  /v1/scan/history
 *   PUT  /v1/scan/:id  {items}    -> corrected portions
 *   GET  /v1/scan/:id/photo
 * A scan costs one credit unless a Photo Scan subscription is active. The
 * credit is taken before the model call and given back if the call fails.
 */
export async function scanRoutes(app: FastifyInstance, opts: { users: UserStore; scanner: Scanner }) {
  const { users, scanner } = opts;
  const perUser = new Limiter(12, 60_000);
  const noStore = (reply: FastifyReply) => reply.header("cache-control", "no-store");
  const cleanItems = (raw: unknown): ScanItem[] | null => {
    if (!Array.isArray(raw) || raw.length > 30) return null;
    const out: ScanItem[] = [];
    for (const it of raw) {
      const name = String(it?.name ?? "").trim().toLowerCase().slice(0, 60), grams = Number(it?.grams);
      const p = it?.per100g ?? {};
      if (!name || !Number.isFinite(grams) || grams <= 0 || grams > 5000) return null;
      const n = (k: string) => { const v = Number(p[k]); return Number.isFinite(v) && v >= 0 && v <= 1000 ? v : undefined; };
      if (n("kcal") == null) return null;
      out.push({ name, grams: Math.round(grams), confidence: 1, slug: typeof it?.slug === "string" && /^[a-z0-9-]{1,80}$/.test(it.slug) ? it.slug : null, source: it?.source === "usda" ? "usda" : "model", per100g: { kcal: n("kcal"), protein: n("protein") ?? 0, fat: n("fat") ?? 0, carbs: n("carbs") ?? 0, fiber: n("fiber"), sugar: n("sugar"), sodium: n("sodium") } });
    }
    return out;
  };

  app.get("/v1/scan/status", async (req, reply) => {
    noStore(reply);
    const u = currentUserOf(users, req);
    if (!u) return { signedIn: false, allowed: false, credits: 0, subscribed: false, quota: null, used: 0, resetAt: null, engine: scanner.enabled ? "live" : "demo" };
    const e = users.entitlements(u).products.scan;
    const quotaLeft = e.active && (e.quota === null || e.used < e.quota);
    return { signedIn: true, allowed: quotaLeft || e.credits > 0, credits: e.credits, subscribed: e.active, plan: e.plan, quota: e.quota, used: e.used, resetAt: e.resetAt, engine: scanner.enabled ? "live" : "demo" };
  });

  app.register(async (sub) => {
    sub.post("/v1/scan", { bodyLimit: 8 * 1024 * 1024 }, async (req, reply) => {
      noStore(reply);
      const u = currentUserOf(users, req);
      if (!u) return reply.code(401).send({ error: "sign_in" });
      if (!perUser.take(u.id)) return reply.code(429).send({ error: "slow_down" });
      const raw = String((req.body as { image?: string })?.image ?? "");
      const b64 = raw.replace(/^data:image\/[a-z+]+;base64,/, "");
      if (b64.length < 1000 || b64.length > 7_500_000) return reply.code(400).send({ error: "bad_image" });
      let jpeg: Buffer;
      try { jpeg = await scanner.normalise(Buffer.from(b64, "base64")); } catch { return reply.code(400).send({ error: "bad_image" }); }
      // subscription quota first, then one-off credits; 402 when both are spent
      if (!users.spendCredit(u, "scan")) {
        const e = users.entitlements(u).products.scan;
        return reply.code(402).send({ error: e.active ? "quota_spent" : "no_credits", resetAt: e.resetAt });
      }
      try {
        const { items, note } = await scanner.analyse(jpeg);
        const rec = scanner.save(u.id, jpeg, items, note);
        users.flush();
        return { data: rec, remaining: users.entitlements(u).products.scan };
      } catch (err) {
        users.refund(u, "scan"); // the failed call must not count
        app.log.warn({ err: String(err) }, "scan failed");
        return reply.code(502).send({ error: "scan_failed" });
      }
    });
  });

  app.get("/v1/scan/history", async (req, reply) => {
    noStore(reply);
    const u = currentUserOf(users, req);
    if (!u) return reply.code(401).send({ error: "sign_in" });
    return { data: scanner.list(u.id).slice(0, 100) };
  });

  app.put("/v1/scan/:id", async (req, reply) => {
    noStore(reply);
    const u = currentUserOf(users, req);
    if (!u) return reply.code(401).send({ error: "sign_in" });
    const { id } = req.params as { id: string };
    if (!/^[a-f0-9]{16}$/.test(id)) return reply.code(404).send({ error: "not_found" });
    const items = cleanItems((req.body as { items?: unknown })?.items);
    if (!items) return reply.code(400).send({ error: "bad_items" });
    const rec = scanner.update(u.id, id, items);
    if (!rec) return reply.code(404).send({ error: "not_found" });
    return { data: rec };
  });

  app.get("/v1/scan/:id/photo", async (req, reply) => {
    const u = currentUserOf(users, req);
    if (!u) return reply.code(401).send({ error: "sign_in" });
    const buf = scanner.photo(u.id, (req.params as { id: string }).id);
    if (!buf) return reply.code(404).send({ error: "not_found" });
    return reply.header("content-type", "image/jpeg").header("cache-control", "private, max-age=86400").send(buf);
  });
}
