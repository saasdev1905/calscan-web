import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";

/**
 * Accounts, subscriptions and credits. One JSON file, written atomically;
 * every write goes through here. Stripe is the source of truth for money,
 * this file is what the site and the apps read to decide what is unlocked.
 */
export type ProductId = "scan" | "planner" | "coach" | "recipes" | "report";
export const PRODUCT_IDS: ProductId[] = ["scan", "planner", "coach", "recipes", "report"];

export interface Subscription { id: string; product: ProductId; plan: "weekly" | "monthly"; status: string; currentPeriodEnd: number; cancelAtPeriodEnd: boolean }
export interface User {
  id: string; email: string; createdAt: number; stripeCustomerId: string | null;
  subscriptions: Record<string, Subscription>;
  credits: Partial<Record<ProductId, number>>;
  /** subscription usage within the current fair-use window */
  usage?: Partial<Record<ProductId, { n: number; resetAt: number }>>;
  /** processed Stripe event ids (idempotency) */
  events: string[];
}
export interface Entitlements { products: Record<ProductId, { active: boolean; until: number | null; plan: string | null; cancelAtPeriodEnd: boolean; credits: number; quota: number | null; used: number; resetAt: number | null }> }

/**
 * Fair-use allowance per subscription period. A subscription is not unlimited:
 * each plan carries a quota that resets `periodDays` after first use. When the
 * quota is spent, one-off credits (if any) are used, otherwise the call is refused.
 */
export const QUOTAS: Partial<Record<ProductId, { weekly: number; monthly: number }>> = {
  scan: { weekly: 100, monthly: 400 },
  recipes: { weekly: 100, monthly: 400 },
};
const PERIOD_DAYS = { weekly: 7, monthly: 30 } as const;

export class UserStore {
  private users = new Map<string, User>();
  private byEmail = new Map<string, string>();
  private byCustomer = new Map<string, string>();
  private file: string;
  private dirty = false;

  constructor(dataDir: string, private secret: string) {
    this.file = join(dataDir, "users.json");
    if (existsSync(this.file)) {
      try { for (const u of JSON.parse(readFileSync(this.file, "utf8")) as User[]) this.index(u); } catch {}
    }
    setInterval(() => this.flush(), 15_000).unref();
  }
  private index(u: User) { this.users.set(u.id, u); this.byEmail.set(u.email, u.id); if (u.stripeCustomerId) this.byCustomer.set(u.stripeCustomerId, u.id); }
  flush() {
    if (!this.dirty) return;
    try { writeFileSync(this.file + ".tmp", JSON.stringify([...this.users.values()])); renameSync(this.file + ".tmp", this.file); this.dirty = false; } catch {}
  }
  save(u: User) { this.index(u); this.dirty = true; }
  count() { return this.users.size; }
  all(): User[] { return [...this.users.values()]; }

  static normEmail(e: string) { return e.trim().toLowerCase(); }
  byId(id: string) { return this.users.get(id) ?? null; }
  findByEmail(email: string) { const id = this.byEmail.get(UserStore.normEmail(email)); return id ? this.users.get(id) ?? null : null; }
  findByCustomer(cid: string) { const id = this.byCustomer.get(cid); return id ? this.users.get(id) ?? null : null; }
  getOrCreate(email: string): User {
    const e = UserStore.normEmail(email);
    const found = this.findByEmail(e);
    if (found) return found;
    const u: User = { id: randomBytes(12).toString("hex"), email: e, createdAt: Date.now(), stripeCustomerId: null, subscriptions: {}, credits: {}, events: [] };
    this.save(u);
    return u;
  }
  /** Once per Stripe event. */
  seen(u: User, eventId: string): boolean {
    if (u.events.includes(eventId)) return true;
    u.events = [...u.events.slice(-200), eventId];
    return false;
  }
  addCredits(u: User, product: ProductId, n: number) { u.credits[product] = (u.credits[product] ?? 0) + n; this.save(u); }
  /**
   * Consume one use. Order: subscription quota → one-off credits → refuse.
   * Returns false when nothing is left (no subscription quota and no credit).
   */
  spendCredit(u: User, product: ProductId, now = Date.now()): boolean {
    const e = this.entitlements(u, now).products[product];
    if (e.active) {
      if (e.quota === null) return true; // product without a quota
      if (e.used < e.quota) {
        const cur = u.usage?.[product];
        const fresh = !cur || cur.resetAt <= now;
        const days = PERIOD_DAYS[(e.plan as "weekly" | "monthly") ?? "monthly"];
        u.usage = { ...(u.usage ?? {}), [product]: fresh ? { n: 1, resetAt: now + days * 86_400_000 } : { n: cur.n + 1, resetAt: cur.resetAt } };
        this.save(u);
        return true;
      }
    }
    const c = u.credits[product] ?? 0;
    if (c <= 0) return false;
    u.credits[product] = c - 1; this.save(u);
    return true;
  }
  /** Refund one use (failed call): the quota count first, then a credit. */
  refund(u: User, product: ProductId, now = Date.now()) {
    const cur = u.usage?.[product];
    if (cur && cur.resetAt > now && cur.n > 0) { cur.n -= 1; this.save(u); return; }
    this.addCredits(u, product, 1);
  }

  entitlements(u: User, now = Date.now()): Entitlements {
    const products = {} as Entitlements["products"];
    for (const p of PRODUCT_IDS) {
      const subs = Object.values(u.subscriptions).filter((s) => s.product === p && ["active", "trialing", "past_due"].includes(s.status) && s.currentPeriodEnd * 1000 > now - 3 * 86_400_000);
      const best = subs.sort((a, b) => b.currentPeriodEnd - a.currentPeriodEnd)[0];
      const q = best ? QUOTAS[p]?.[best.plan] ?? null : null;
      const cur = u.usage?.[p];
      const live = cur && cur.resetAt > now ? cur : null;
      products[p] = { active: !!best, until: best ? best.currentPeriodEnd * 1000 : null, plan: best?.plan ?? null, cancelAtPeriodEnd: best?.cancelAtPeriodEnd ?? false, credits: u.credits[p] ?? 0, quota: q, used: live?.n ?? 0, resetAt: live?.resetAt ?? null };
    }
    return { products };
  }

  // ---------- signed tokens: session cookie and magic links ----------
  sign(payload: Record<string, string | number>, ttlSec: number): string {
    const body = Buffer.from(JSON.stringify({ ...payload, exp: Math.floor(Date.now() / 1000) + ttlSec })).toString("base64url");
    const mac = createHmac("sha256", this.secret).update(body).digest("base64url");
    return `${body}.${mac}`;
  }
  verify<T extends Record<string, unknown>>(token: string): T | null {
    const [body, mac] = token.split(".");
    if (!body || !mac) return null;
    const want = createHmac("sha256", this.secret).update(body).digest("base64url");
    if (want.length !== mac.length || !timingSafeEqual(Buffer.from(want), Buffer.from(mac))) return null;
    try { const o = JSON.parse(Buffer.from(body, "base64url").toString()) as T & { exp: number }; return o.exp * 1000 > Date.now() ? o : null; } catch { return null; }
  }
}
