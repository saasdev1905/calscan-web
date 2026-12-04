import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { randomBytes } from "node:crypto";
import type { FastifyInstance, FastifyReply } from "fastify";
import { UserStore } from "../lib/users.js";
import { currentUserOf } from "./billing.js";

/**
 * Recipe Pro: the analysis itself runs in the browser against the food list;
 * the server meters it (subscription quota or one-off credits) and keeps the
 * cookbook: saved recipes with their lines, custom per-100 g values typed from
 * packaging, servings and the resulting label.
 *
 *   GET    /v1/cookbook/status      -> {signedIn, allowed, subscribed, credits, quota, used}
 *   POST   /v1/cookbook/use         -> spend one analysis (402 when nothing left)
 *   GET    /v1/cookbook             -> my recipes (newest first)
 *   POST   /v1/cookbook {recipe}    -> save (returns it with id)
 *   PUT    /v1/cookbook/:id {recipe}
 *   DELETE /v1/cookbook/:id
 *   GET    /v1/cookbook/customs     -> custom ingredients I have typed before (name -> per100g)
 */
export interface Custom { kcal: number; protein: number; fat: number; carbs: number; fiber?: number; sugar?: number }
export interface CookLine { line: string; grams: number; slug: string | null; name: string; custom?: Custom | null }
export interface CookRecipe { id: string; name: string; servings: number; lines: CookLine[]; perServing: Custom; createdAt: number; updatedAt: number }

export async function cookbookRoutes(app: FastifyInstance, opts: { users: UserStore; dataDir: string }) {
  const { users } = opts;
  const dir = join(opts.dataDir, "cookbook");
  mkdirSync(dir, { recursive: true });
  const file = (uid: string) => join(dir, `${uid}.json`);
  const list = (uid: string): CookRecipe[] => { try { return existsSync(file(uid)) ? (JSON.parse(readFileSync(file(uid), "utf8")) as CookRecipe[]) : []; } catch { return []; } };
  const write = (uid: string, l: CookRecipe[]) => { const p = file(uid); writeFileSync(p + ".tmp", JSON.stringify(l.slice(0, 500))); renameSync(p + ".tmp", p); };
  const noStore = (reply: FastifyReply) => reply.header("cache-control", "no-store");
  const okId = (id: string) => /^[a-f0-9]{16}$/.test(id);

  const num = (v: unknown, hi = 1000) => { const n = Number(v); return Number.isFinite(n) && n >= 0 && n <= hi ? Math.round(n * 10) / 10 : null; };
  const clean = (raw: unknown): Omit<CookRecipe, "id" | "createdAt" | "updatedAt"> | null => {
    const r = raw as Partial<CookRecipe>;
    const name = String(r?.name ?? "").trim().slice(0, 80);
    const servings = Math.min(50, Math.max(1, Math.round(Number(r?.servings) || 1)));
    if (!name || !Array.isArray(r?.lines) || r.lines.length === 0 || r.lines.length > 40) return null;
    const lines: CookLine[] = [];
    for (const l of r.lines) {
      const grams = num(l?.grams, 20000); if (grams == null) return null;
      let custom: Custom | null = null;
      if (l?.custom) { const c = l.custom as Custom; const k = num(c.kcal), p = num(c.protein), f = num(c.fat), cb = num(c.carbs); if (k == null || p == null || f == null || cb == null) return null; custom = { kcal: k, protein: p, fat: f, carbs: cb, fiber: num(c.fiber) ?? undefined, sugar: num(c.sugar) ?? undefined }; }
      lines.push({ line: String(l?.line ?? "").slice(0, 120), grams, slug: typeof l?.slug === "string" && /^[a-z0-9-]{1,80}$/.test(l.slug) ? l.slug : null, name: String(l?.name ?? "").slice(0, 80), custom });
    }
    const ps = r.perServing as Custom; const k = num(ps?.kcal, 100000), p = num(ps?.protein, 10000), f = num(ps?.fat, 10000), cb = num(ps?.carbs, 10000);
    if (k == null || p == null || f == null || cb == null) return null;
    return { name, servings, lines, perServing: { kcal: k, protein: p, fat: f, carbs: cb, fiber: num(ps?.fiber, 10000) ?? undefined, sugar: num(ps?.sugar, 10000) ?? undefined } };
  };

  app.get("/v1/cookbook/status", async (req, reply) => {
    noStore(reply);
    const u = currentUserOf(users, req);
    if (!u) return { signedIn: false, allowed: false, subscribed: false, credits: 0, quota: null, used: 0 };
    const e = users.entitlements(u).products.recipes;
    const quotaLeft = e.active && (e.quota === null || e.used < e.quota);
    return { signedIn: true, allowed: quotaLeft || e.credits > 0, subscribed: e.active, credits: e.credits, quota: e.quota, used: e.used, resetAt: e.resetAt, saved: list(u.id).length };
  });

  app.post("/v1/cookbook/use", async (req, reply) => {
    noStore(reply);
    const u = currentUserOf(users, req);
    if (!u) return reply.code(401).send({ error: "sign_in" });
    if (!users.spendCredit(u, "recipes")) { const e = users.entitlements(u).products.recipes; return reply.code(402).send({ error: e.active ? "quota_spent" : "no_credits" }); }
    users.flush();
    return { ok: true, remaining: users.entitlements(u).products.recipes };
  });

  const gate = (req: Parameters<typeof currentUserOf>[1], reply: FastifyReply) => {
    const u = currentUserOf(users, req);
    if (!u) { reply.code(401).send({ error: "sign_in" }); return null; }
    const e = users.entitlements(u).products.recipes;
    if (!e.active && e.credits <= 0 && list(u.id).length === 0) { reply.code(402).send({ error: "subscribe", product: "recipes" }); return null; }
    return u;
  };

  app.get("/v1/cookbook", async (req, reply) => { noStore(reply); const u = gate(req, reply); if (!u) return; return { data: list(u.id) }; });
  app.get("/v1/cookbook/customs", async (req, reply) => {
    noStore(reply); const u = gate(req, reply); if (!u) return;
    const out: Record<string, Custom> = {};
    for (const r of list(u.id)) for (const l of r.lines) if (l.custom && l.name) out[l.name.toLowerCase()] = l.custom;
    return { data: out };
  });
  app.post("/v1/cookbook", async (req, reply) => {
    noStore(reply); const u = gate(req, reply); if (!u) return;
    const c = clean((req.body as { recipe?: unknown })?.recipe);
    if (!c) return reply.code(400).send({ error: "bad_recipe" });
    const r: CookRecipe = { id: randomBytes(8).toString("hex"), createdAt: Date.now(), updatedAt: Date.now(), ...c };
    const l = list(u.id); l.unshift(r); write(u.id, l);
    return { data: r };
  });
  app.put("/v1/cookbook/:id", async (req, reply) => {
    noStore(reply); const u = gate(req, reply); if (!u) return;
    const { id } = req.params as { id: string };
    const c = clean((req.body as { recipe?: unknown })?.recipe);
    if (!okId(id) || !c) return reply.code(400).send({ error: "bad_recipe" });
    const l = list(u.id); const i = l.findIndex((x) => x.id === id);
    if (i < 0) return reply.code(404).send({ error: "not_found" });
    l[i] = { ...l[i], ...c, updatedAt: Date.now() }; write(u.id, l);
    return { data: l[i] };
  });
  app.delete("/v1/cookbook/:id", async (req, reply) => {
    noStore(reply); const u = gate(req, reply); if (!u) return;
    const { id } = req.params as { id: string };
    if (okId(id)) write(u.id, list(u.id).filter((x) => x.id !== id));
    return { ok: true };
  });
}
