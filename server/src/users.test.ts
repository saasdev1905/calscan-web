import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { UserStore } from "./lib/users.js";

const dir = mkdtempSync(join(tmpdir(), "cs-users-"));

test("accounts: same email = same user, entitlements off by default", () => {
  const s = new UserStore(dir, "secret");
  const a = s.getOrCreate("Kanka@Example.com"), b = s.getOrCreate("kanka@example.com");
  assert.equal(a.id, b.id);
  const e = s.entitlements(a);
  assert.equal(e.products.scan.active, false);
  assert.equal(e.products.scan.credits, 0);
});

test("credits: added by webhook once (idempotent), spent one by one, subscription makes spending free", () => {
  const s = new UserStore(dir, "secret");
  const u = s.getOrCreate("x@example.com");
  assert.equal(s.seen(u, "evt_1"), false);
  s.addCredits(u, "scan", 2);
  assert.equal(s.seen(u, "evt_1"), true);
  assert.equal(s.spendCredit(u, "scan"), true);
  assert.equal(s.spendCredit(u, "scan"), true);
  assert.equal(s.spendCredit(u, "scan"), false);
  u.subscriptions["sub_1"] = { id: "sub_1", product: "scan", plan: "weekly", status: "active", currentPeriodEnd: Math.floor(Date.now() / 1000) + 7 * 86400, cancelAtPeriodEnd: false };
  assert.equal(s.spendCredit(u, "scan"), true);
  assert.equal(s.entitlements(u).products.scan.active, true);
  assert.equal(s.entitlements(u).products.planner.active, false);
});

test("subscription: expired or canceled is inactive, 3-day grace for past_due", () => {
  const s = new UserStore(dir, "secret");
  const u = s.getOrCreate("y@example.com");
  const now = Math.floor(Date.now() / 1000);
  u.subscriptions["a"] = { id: "a", product: "coach", plan: "monthly", status: "canceled", currentPeriodEnd: now + 86400, cancelAtPeriodEnd: false };
  assert.equal(s.entitlements(u).products.coach.active, false);
  u.subscriptions["b"] = { id: "b", product: "coach", plan: "monthly", status: "past_due", currentPeriodEnd: now - 86400, cancelAtPeriodEnd: false };
  assert.equal(s.entitlements(u).products.coach.active, true);
  u.subscriptions["b"].currentPeriodEnd = now - 5 * 86400;
  assert.equal(s.entitlements(u).products.coach.active, false);
});

test("tokens: signed, expiring, tamper-proof", () => {
  const s = new UserStore(dir, "secret");
  const t = s.sign({ uid: "abc" }, 60);
  assert.equal(s.verify<{ uid: string }>(t)?.uid, "abc");
  assert.equal(s.verify(t.slice(0, -2) + "zz"), null);
  assert.equal(s.verify(s.sign({ uid: "abc" }, -1)), null);
  assert.equal(new UserStore(dir, "other").verify(t), null);
});

test("quota: a weekly scan subscription allows 100 scans per window, then credits, then refuses; refund restores the count; window resets", () => {
  const s = new UserStore(dir, "secret");
  const u = s.getOrCreate("q@example.com");
  const t0 = Date.now();
  u.subscriptions["w"] = { id: "w", product: "scan", plan: "weekly", status: "active", currentPeriodEnd: Math.floor(t0 / 1000) + 30 * 86400, cancelAtPeriodEnd: false };
  for (let i = 0; i < 100; i++) assert.equal(s.spendCredit(u, "scan", t0 + i), true);
  let e = s.entitlements(u, t0 + 100).products.scan;
  assert.equal(e.quota, 100); assert.equal(e.used, 100);
  assert.equal(s.spendCredit(u, "scan", t0 + 101), false, "quota spent and no credits");
  s.addCredits(u, "scan", 1);
  assert.equal(s.spendCredit(u, "scan", t0 + 102), true, "credit takes over");
  assert.equal(s.entitlements(u, t0 + 102).products.scan.credits, 0);
  s.refund(u, "scan", t0 + 103); // refund comes off the quota count first
  assert.equal(s.entitlements(u, t0 + 103).products.scan.used, 99);
  const later = t0 + 8 * 86_400_000;
  e = s.entitlements(u, later).products.scan;
  assert.equal(e.used, 0, "window expired");
  assert.equal(s.spendCredit(u, "scan", later), true);
  assert.equal(s.entitlements(u, later).products.scan.used, 1);
});
