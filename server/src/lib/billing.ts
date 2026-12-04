import Stripe from "stripe";
import { readJson } from "./config.js";
import { PRODUCT_IDS, type ProductId, type User, type UserStore } from "./users.js";

/**
 * Stripe billing. Products and prices are created on demand from
 * config/products.json using lookup keys (scan_weekly, scan_credits_50 ...),
 * so the Stripe dashboard needs nothing but the API key and a webhook.
 */
interface Catalogue { currency: string; products: Record<ProductId, { name: string; weekly: number; monthly: number; credits?: { n: number; price: number }[]; available?: boolean }> }

export class Billing {
  readonly stripe: Stripe | null;
  readonly catalogue: Catalogue;
  private prices = new Map<string, string>(); // lookup_key -> price id
  private productIds = new Map<ProductId, string>();

  constructor(secret: string, private webhookSecret: string, private siteOrigin: string, private log: { info: (o: any, m?: string) => void; warn: (o: any, m?: string) => void }) {
    this.stripe = secret ? new Stripe(secret) : null;
    this.catalogue = readJson<Catalogue>("products.json");
  }
  get enabled() { return !!this.stripe; }

  static lookupKey(product: ProductId, kind: "weekly" | "monthly" | `credits_${number}`) { return `calscan_${product}_${kind}`; }

  /** Find or create the Stripe product for one of ours. */
  private async productFor(id: ProductId): Promise<string> {
    const s = this.stripe!;
    const have = this.productIds.get(id);
    if (have) return have;
    const found = await s.products.search({ query: `metadata['calscan']:'${id}' AND active:'true'` });
    let pid = found.data[0]?.id;
    if (!pid) {
      const p = await s.products.create({ name: this.catalogue.products[id].name, metadata: { calscan: id }, url: `${this.siteOrigin}/pro/${id}` });
      pid = p.id;
      this.log.info({ product: id, stripe: pid }, "stripe product created");
    }
    this.productIds.set(id, pid);
    return pid;
  }

  /** Price id for a plan or a credit pack, created on first use. */
  async priceFor(product: ProductId, kind: "weekly" | "monthly" | `credits_${number}`): Promise<string> {
    const s = this.stripe!;
    const key = Billing.lookupKey(product, kind);
    const cached = this.prices.get(key);
    if (cached) return cached;
    const cat = this.catalogue.products[product];
    let amount: number, recurring: Stripe.PriceCreateParams.Recurring | undefined;
    if (kind === "weekly") { amount = cat.weekly; recurring = { interval: "week" }; }
    else if (kind === "monthly") { amount = cat.monthly; recurring = { interval: "month" }; }
    else { const n = Number(kind.slice(8)); const c = cat.credits?.find((x) => x.n === n); if (!c) throw new Error("no_such_pack"); amount = c.price; }
    const list = await s.prices.list({ lookup_keys: [key], active: true, limit: 1 });
    let price = list.data[0];
    if (price && price.unit_amount !== amount) { await s.prices.update(price.id, { lookup_key: undefined as any, active: true }).catch(() => {}); price = undefined as any; }
    if (!price) {
      price = await s.prices.create({ product: await this.productFor(product), currency: this.catalogue.currency, unit_amount: amount, lookup_key: key, transfer_lookup_key: true, ...(recurring ? { recurring } : {}), metadata: { calscan: product, kind } });
      this.log.info({ key, amount }, "stripe price created");
    }
    this.prices.set(key, price.id);
    return price.id;
  }

  async customerFor(users: UserStore, u: User): Promise<string> {
    if (u.stripeCustomerId) return u.stripeCustomerId;
    const c = await this.stripe!.customers.create({ email: u.email, metadata: { calscan_user: u.id } });
    u.stripeCustomerId = c.id; users.save(u);
    return c.id;
  }

  /** Hosted Checkout. Subscriptions have no trial; credits are a one-off payment. */
  async checkout(users: UserStore, u: User | null, product: ProductId, kind: "weekly" | "monthly" | `credits_${number}`): Promise<string> {
    const s = this.stripe!;
    const price = await this.priceFor(product, kind);
    const sub = kind === "weekly" || kind === "monthly";
    const session = await s.checkout.sessions.create({
      mode: sub ? "subscription" : "payment",
      line_items: [{ price, quantity: 1 }],
      ...(u ? { customer: await this.customerFor(users, u) } : { customer_creation: sub ? undefined : "always" }),
      ...(u ? {} : {}),
      allow_promotion_codes: true,
      billing_address_collection: "auto",
      automatic_tax: { enabled: false },
      metadata: { calscan: product, kind },
      ...(sub ? { subscription_data: { metadata: { calscan: product, kind } } } : { payment_intent_data: { metadata: { calscan: product, kind } } }),
      success_url: `${this.siteOrigin}/account?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${this.siteOrigin}/pro/${product}`,
    });
    return session.url!;
  }

  /** After success: who paid, so the site can sign them in. */
  async sessionEmail(sessionId: string): Promise<{ email: string; customer: string | null } | null> {
    const s = await this.stripe!.checkout.sessions.retrieve(sessionId, { expand: ["customer"] });
    if (s.status !== "complete") return null;
    const customer = typeof s.customer === "string" ? s.customer : s.customer?.id ?? null;
    const email = s.customer_details?.email ?? (s.customer && typeof s.customer !== "string" && !("deleted" in s.customer) ? s.customer.email : null);
    return email ? { email, customer } : null;
  }

  async portal(customerId: string): Promise<string> {
    const p = await this.stripe!.billingPortal.sessions.create({ customer: customerId, return_url: `${this.siteOrigin}/account` });
    return p.url;
  }

  parseEvent(raw: Buffer, sig: string): Stripe.Event {
    if (!this.webhookSecret) throw new Error("webhook secret missing");
    return this.stripe!.webhooks.constructEvent(raw, sig, this.webhookSecret);
  }

  /** Apply one webhook event to the user store. Safe to receive twice. */
  async apply(users: UserStore, ev: Stripe.Event): Promise<string> {
    const s = this.stripe!;
    const userFor = async (customer: string | null, email: string | null): Promise<User | null> => {
      if (customer) { const u = users.findByCustomer(customer); if (u) return u; }
      if (email) { const u = users.getOrCreate(email); if (customer && !u.stripeCustomerId) { u.stripeCustomerId = customer; users.save(u); } return u; }
      if (customer) { const c = await s.customers.retrieve(customer); if (!("deleted" in c) && c.email) { const u = users.getOrCreate(c.email); u.stripeCustomerId = customer; users.save(u); return u; } }
      return null;
    };
    const cid = (x: string | Stripe.Customer | Stripe.DeletedCustomer | null | undefined) => (typeof x === "string" ? x : x?.id ?? null);

    switch (ev.type) {
      case "checkout.session.completed": {
        const cs = ev.data.object;
        if (cs.mode !== "payment") return "subscription handled by subscription events";
        const product = cs.metadata?.calscan as ProductId, kind = cs.metadata?.kind ?? "";
        const n = Number(kind.replace("credits_", ""));
        if (!PRODUCT_IDS.includes(product) || !n) return "ignored";
        const u = await userFor(cid(cs.customer), cs.customer_details?.email ?? null);
        if (!u) return "no user";
        if (users.seen(u, ev.id)) return "duplicate";
        users.addCredits(u, product, n);
        return `+${n} ${product} credits for ${u.email}`;
      }
      case "customer.subscription.created":
      case "customer.subscription.updated":
      case "customer.subscription.deleted": {
        const sub = ev.data.object;
        const product = sub.metadata?.calscan as ProductId;
        const kind = (sub.metadata?.kind ?? "monthly") as "weekly" | "monthly";
        if (!PRODUCT_IDS.includes(product)) return "ignored";
        const u = await userFor(cid(sub.customer), null);
        if (!u) return "no user";
        const item = sub.items.data[0];
        const end = (item as any)?.current_period_end ?? (sub as any).current_period_end ?? Math.floor(Date.now() / 1000);
        u.subscriptions[sub.id] = { id: sub.id, product, plan: kind, status: ev.type === "customer.subscription.deleted" ? "canceled" : sub.status, currentPeriodEnd: end, cancelAtPeriodEnd: !!sub.cancel_at_period_end };
        users.save(u);
        return `${product} ${sub.status} for ${u.email}`;
      }
      case "invoice.paid": {
        // Renewal: extend the period without waiting for the subscription event
        const inv = ev.data.object as Stripe.Invoice & { subscription?: string | Stripe.Subscription | null };
        const subId = typeof inv.subscription === "string" ? inv.subscription : inv.subscription?.id ?? (inv as any).parent?.subscription_details?.subscription;
        if (!subId) return "no subscription";
        const u = await userFor(cid(inv.customer), inv.customer_email ?? null);
        if (!u) return "no user";
        const line = inv.lines.data[0];
        const end = line?.period?.end;
        const cur = u.subscriptions[subId];
        if (cur && end) { cur.status = "active"; cur.currentPeriodEnd = Math.max(cur.currentPeriodEnd, end); users.save(u); }
        return `renewed ${subId}`;
      }
      default:
        return "ignored";
    }
  }
}
