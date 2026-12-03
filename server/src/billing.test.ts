import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Billing } from "./lib/billing.js";
import { UserStore } from "./lib/users.js";

const log = { info() {}, warn() {} };
const now = Math.floor(Date.now() / 1000);

test("webhook events: credits once, subscription lifecycle, renewal extends", async () => {
  const users = new UserStore(mkdtempSync(join(tmpdir(), "cs-bill-")), "s");
  const b = new Billing("sk_test_fake", "whsec_fake", "https://calscanai.app", log);
  const credits = { id: "evt_c1", type: "checkout.session.completed", data: { object: { mode: "payment", customer: "cus_1", customer_details: { email: "pay@example.com" }, metadata: { calscan: "scan", kind: "credits_50" } } } } as any;
  assert.match(await b.apply(users, credits), /\+50 scan credits/);
  assert.equal(await b.apply(users, credits), "duplicate");
  const u = users.findByEmail("pay@example.com")!;
  assert.equal(u.credits.scan, 50);
  assert.equal(u.stripeCustomerId, "cus_1");

  const sub = (type: string, status: string, end: number, cancel = false) => ({ id: `evt_${type}_${end}`, type, data: { object: { id: "sub_1", customer: "cus_1", status, cancel_at_period_end: cancel, metadata: { calscan: "coach", kind: "weekly" }, items: { data: [{ current_period_end: end }] } } } }) as any;
  await b.apply(users, sub("customer.subscription.created", "active", now + 7 * 86400));
  assert.equal(users.entitlements(u).products.coach.active, true);
  assert.equal(users.entitlements(u).products.coach.plan, "weekly");

  const inv = { id: "evt_inv", type: "invoice.paid", data: { object: { customer: "cus_1", customer_email: "pay@example.com", subscription: "sub_1", lines: { data: [{ period: { end: now + 14 * 86400 } }] } } } } as any;
  await b.apply(users, inv);
  assert.equal(u.subscriptions.sub_1.currentPeriodEnd, now + 14 * 86400);

  await b.apply(users, sub("customer.subscription.updated", "active", now + 14 * 86400, true));
  assert.equal(users.entitlements(u).products.coach.cancelAtPeriodEnd, true);
  await b.apply(users, sub("customer.subscription.deleted", "canceled", now + 14 * 86400));
  assert.equal(users.entitlements(u).products.coach.active, false);
  assert.equal(await b.apply(users, { id: "x", type: "payment_intent.created", data: { object: {} } } as any), "ignored");
  assert.equal(Billing.lookupKey("scan", "credits_50"), "calscan_scan_credits_50");
});

test("webhook: bad signature is rejected", () => {
  const b = new Billing("sk_test_fake", "whsec_fake", "https://calscanai.app", log);
  assert.throws(() => b.parseEvent(Buffer.from("{}"), "t=1,v1=bad"));
});
