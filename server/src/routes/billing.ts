import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { env } from "../lib/config.js";
import { Billing } from "../lib/billing.js";
import { PRODUCT_IDS, UserStore, type ProductId, type User } from "../lib/users.js";
import { magicLinkMail, makeMailer } from "../lib/mail.js";

const COOKIE = "cs_session";
const SESSION_TTL = 90 * 86_400;

function cookieOf(req: FastifyRequest, name: string): string | null {
  const m = new RegExp(`(?:^|;\\s*)${name}=([^;]+)`).exec(req.headers.cookie ?? "");
  return m ? decodeURIComponent(m[1]) : null;
}
function setSession(reply: FastifyReply, token: string | null) {
  const secure = env.siteOrigin.startsWith("https") ? "; Secure" : "";
  reply.header("set-cookie", token ? `${COOKIE}=${encodeURIComponent(token)}; Path=/; Max-Age=${SESSION_TTL}; HttpOnly; SameSite=Lax${secure}` : `${COOKIE}=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax${secure}`);
}

class Limiter {
  private hits = new Map<string, number[]>();
  constructor(private max: number, private windowMs: number) {}
  take(key: string, now = Date.now()) { const l = (this.hits.get(key) ?? []).filter((t) => now - t < this.windowMs); if (l.length >= this.max) return false; l.push(now); this.hits.set(key, l); return true; }
}

/** The signed-in user for a request, or null. */
export function currentUserOf(users: UserStore, req: FastifyRequest): User | null {
  const t = cookieOf(req, COOKIE);
  const s = t ? users.verify<{ uid: string }>(t) : null;
  return s ? users.byId(s.uid) : null;
}

/**
 * Accounts and billing:
 *   POST /v1/auth/request   {email}        -> magic link by email
 *   GET  /v1/auth/exchange?token=          -> sets the session cookie
 *   GET  /v1/auth/claim?session_id=        -> after Stripe Checkout: sign in as the payer
 *   POST /v1/auth/logout
 *   GET  /v1/me                            -> entitlements (what is unlocked)
 *   POST /v1/billing/checkout {product, plan | credits} -> {url}
 *   POST /v1/billing/portal                -> {url} (Stripe customer portal: cancel, card)
 *   POST /v1/billing/webhook               -> Stripe events
 */
export async function billingRoutes(app: FastifyInstance, opts: { users: UserStore; billing: Billing }) {
  const { users, billing } = opts;
  const mailer = makeMailer({ resendKey: env.resendKey, from: env.mailFrom, log: app.log });
  const authLimit = new Limiter(5, 15 * 60_000);
  const noStore = (reply: FastifyReply) => reply.header("cache-control", "no-store");
  const currentUser = (req: FastifyRequest) => currentUserOf(users, req);

  app.post("/v1/auth/request", async (req, reply) => {
    noStore(reply);
    const email = String((req.body as { email?: string })?.email ?? "").trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) || email.length > 120) return reply.code(400).send({ error: "bad_email" });
    const ip = (req.headers["cf-connecting-ip"] as string) || req.ip;
    if (!authLimit.take(ip) || !authLimit.take(email)) return reply.code(429).send({ error: "too_many_requests" });
    const token = users.sign({ email, kind: "magic" }, 15 * 60);
    const link = `${env.siteOrigin}/account?token=${encodeURIComponent(token)}`;
    const m = magicLinkMail(link);
    const sent = await mailer.send(email, m.subject, m.text, m.html);
    // Always "ok", so the endpoint cannot be used to find out which emails have accounts
    return { ok: true, sent };
  });

  app.get("/v1/auth/exchange", async (req, reply) => {
    noStore(reply);
    const token = String((req.query as { token?: string }).token ?? "");
    const s = users.verify<{ email: string; kind: string }>(token);
    if (!s || s.kind !== "magic") return reply.code(400).send({ error: "bad_token" });
    const u = users.getOrCreate(s.email);
    setSession(reply, users.sign({ uid: u.id }, SESSION_TTL));
    return { ok: true, email: u.email };
  });

  app.get("/v1/auth/claim", async (req, reply) => {
    noStore(reply);
    if (!billing.enabled) return reply.code(503).send({ error: "billing_off" });
    const sid = String((req.query as { session_id?: string }).session_id ?? "");
    if (!/^cs_(test|live)_[A-Za-z0-9]+$/.test(sid)) return reply.code(400).send({ error: "bad_session" });
    const r = await billing.sessionEmail(sid).catch(() => null);
    if (!r) return reply.code(400).send({ error: "not_complete" });
    const u = users.getOrCreate(r.email);
    if (r.customer && !u.stripeCustomerId) { u.stripeCustomerId = r.customer; users.save(u); }
    setSession(reply, users.sign({ uid: u.id }, SESSION_TTL));
    return { ok: true, email: u.email };
  });

  app.post("/v1/auth/logout", async (_req, reply) => { noStore(reply); setSession(reply, null); return { ok: true }; });

  app.get("/v1/me", async (req, reply) => {
    noStore(reply);
    const u = currentUser(req);
    if (!u) return { user: null };
    return { user: { email: u.email, since: u.createdAt, hasBilling: !!u.stripeCustomerId }, entitlements: users.entitlements(u) };
  });

  app.post("/v1/billing/checkout", async (req, reply) => {
    noStore(reply);
    if (!billing.enabled) return reply.code(503).send({ error: "billing_off" });
    const b = (req.body ?? {}) as { product?: string; plan?: string; credits?: number | string };
    const product = b.product as ProductId;
    if (!PRODUCT_IDS.includes(product)) return reply.code(400).send({ error: "bad_product" });
    if (billing.catalogue.products[product].available === false) return reply.code(400).send({ error: "not_on_sale" });
    let kind: "weekly" | "monthly" | `credits_${number}`;
    if (b.credits) { const n = Number(b.credits); if (!billing.catalogue.products[product].credits?.some((c) => c.n === n)) return reply.code(400).send({ error: "bad_pack" }); kind = `credits_${n}`; }
    else if (b.plan === "weekly" || b.plan === "monthly") kind = b.plan;
    else return reply.code(400).send({ error: "bad_plan" });
    const u = currentUser(req);
    try { return { url: await billing.checkout(users, u, product, kind) }; }
    catch (e) { app.log.warn({ err: String(e) }, "checkout failed"); return reply.code(502).send({ error: "stripe_error" }); }
  });

  app.post("/v1/billing/portal", async (req, reply) => {
    noStore(reply);
    const u = currentUser(req);
    if (!u) return reply.code(401).send({ error: "sign_in" });
    if (!billing.enabled || !u.stripeCustomerId) return reply.code(400).send({ error: "no_billing" });
    try { return { url: await billing.portal(u.stripeCustomerId) }; }
    catch (e) { app.log.warn({ err: String(e) }, "portal failed"); return reply.code(502).send({ error: "stripe_error" }); }
  });

  // The webhook needs the raw body for signature checking: its own parser in an isolated context.
  app.register(async (sub) => {
    sub.addContentTypeParser("application/json", { parseAs: "buffer" }, (_req, body, done) => done(null, body));
    sub.post("/v1/billing/webhook", async (req, reply) => {
      noStore(reply);
      if (!billing.enabled) return reply.code(503).send({ error: "billing_off" });
      let ev;
      try { ev = billing.parseEvent(req.body as Buffer, String(req.headers["stripe-signature"] ?? "")); }
      catch (e) { app.log.warn({ err: String(e) }, "webhook signature failed"); return reply.code(400).send({ error: "bad_signature" }); }
      try { const note = await billing.apply(users, ev); app.log.info({ type: ev.type, note }, "stripe event"); users.flush(); return { received: true }; }
      catch (e) { app.log.warn({ type: ev.type, err: String(e) }, "webhook apply failed"); return reply.code(500).send({ error: "apply_failed" }); }
    });
  });
}
