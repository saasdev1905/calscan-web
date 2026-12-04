import type { FastifyInstance, FastifyReply } from "fastify";
import { Planner, type Prefs, type Slot } from "../lib/planner.js";
import { UserStore } from "../lib/users.js";
import { currentUserOf } from "./billing.js";

/**
 *   GET    /v1/planner/status            -> {signedIn, allowed, plans}
 *   GET    /v1/planner/preview?kcal=..   -> one sample day, no account needed (sales page demo)
 *   POST   /v1/planner/plans {prefs}     -> new 7-day plan (subscription required)
 *   GET    /v1/planner/plans             -> my plans (newest first, without days)
 *   GET    /v1/planner/plans/:id
 *   POST   /v1/planner/plans/:id/swap {day, slot}
 *   DELETE /v1/planner/plans/:id
 * Meal Planner is subscription-only (no credits): $5/week or $15/month.
 */
export async function plannerRoutes(app: FastifyInstance, opts: { users: UserStore; planner: Planner }) {
  const { users, planner } = opts;
  const noStore = (reply: FastifyReply) => reply.header("cache-control", "no-store");
  const gate = (req: Parameters<typeof currentUserOf>[1], reply: FastifyReply) => {
    const u = currentUserOf(users, req);
    if (!u) { reply.code(401).send({ error: "sign_in" }); return null; }
    if (!users.entitlements(u).products.planner.active) { reply.code(402).send({ error: "subscribe", product: "planner" }); return null; }
    return u;
  };
  const okId = (id: string) => /^[a-f0-9]{16}$/.test(id);

  app.get("/v1/planner/status", async (req, reply) => {
    noStore(reply);
    const u = currentUserOf(users, req);
    if (!u) return { signedIn: false, allowed: false, plans: 0 };
    const e = users.entitlements(u).products.planner;
    return { signedIn: true, allowed: e.active, until: e.until, plans: planner.list(u.id).length };
  });

  app.get("/v1/planner/preview", async (req, reply) => {
    reply.header("cache-control", "public, max-age=600");
    const q = req.query as Record<string, string>;
    const plan = planner.generate({ kcal: Number(q.kcal) || 2000, diet: q.diet as Prefs["diet"], meals: q.meals === "3" ? 3 : 4 } as Partial<Prefs> as Prefs, 7);
    return { data: { day: plan.days[0], prefs: plan.prefs, pool: planner.pool().length } };
  });

  app.post("/v1/planner/plans", async (req, reply) => {
    noStore(reply);
    const u = gate(req, reply); if (!u) return;
    const prefs = planner.cleanPrefs(((req.body ?? {}) as { prefs?: Partial<Prefs> }).prefs ?? {});
    const plan = planner.generate(prefs);
    planner.save(u.id, plan);
    return { data: plan };
  });

  app.get("/v1/planner/plans", async (req, reply) => {
    noStore(reply);
    const u = gate(req, reply); if (!u) return;
    return { data: planner.list(u.id).map(({ id, createdAt, prefs, days }) => ({ id, createdAt, prefs, kcalAvg: Math.round(days.reduce((a, d) => a + (d.totals.kcal ?? 0), 0) / days.length) })) };
  });

  app.get("/v1/planner/plans/:id", async (req, reply) => {
    noStore(reply);
    const u = gate(req, reply); if (!u) return;
    const { id } = req.params as { id: string };
    const plan = okId(id) ? planner.get(u.id, id) : null;
    if (!plan) return reply.code(404).send({ error: "not_found" });
    return { data: plan };
  });

  app.post("/v1/planner/plans/:id/swap", async (req, reply) => {
    noStore(reply);
    const u = gate(req, reply); if (!u) return;
    const { id } = req.params as { id: string };
    const b = (req.body ?? {}) as { day?: number; slot?: string };
    const plan = okId(id) ? planner.get(u.id, id) : null;
    if (!plan) return reply.code(404).send({ error: "not_found" });
    const day = Number(b.day), slot = b.slot as Slot;
    if (!(day >= 1 && day <= 7) || !["breakfast", "lunch", "dinner", "snack"].includes(slot)) return reply.code(400).send({ error: "bad_request" });
    planner.swap(plan, day, slot);
    planner.save(u.id, plan);
    return { data: plan };
  });

  app.delete("/v1/planner/plans/:id", async (req, reply) => {
    noStore(reply);
    const u = gate(req, reply); if (!u) return;
    const { id } = req.params as { id: string };
    if (okId(id)) planner.remove(u.id, id);
    return { ok: true };
  });
}
