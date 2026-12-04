"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useMe, type ProductId } from "@/lib/me";
import { PRODUCTS } from "@/lib/products";

export function Account() {
  const { me, loading, reload } = useMe();
  const [email, setEmail] = useState("");
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Magic link (?token=) or a finished Stripe Checkout (?session_id=) signs the visitor in
  useEffect(() => {
    const q = new URLSearchParams(location.search);
    const token = q.get("token"), sid = q.get("session_id");
    const done = () => { history.replaceState(null, "", "/account"); reload(); };
    if (token) fetch(`/api/v1/auth/exchange?token=${encodeURIComponent(token)}`, { credentials: "include" }).then((r) => { if (!r.ok) setNote("That sign-in link has expired. Request a new one below."); done(); });
    else if (sid) fetch(`/api/v1/auth/claim?session_id=${encodeURIComponent(sid)}`, { credentials: "include" }).then((r) => { setNote(r.ok ? "Payment received. Your product is unlocked below." : "We could not confirm the payment yet. If you were charged, refresh in a minute or contact us."); done(); });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const request = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true);
    const r = await fetch("/api/v1/auth/request", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email }) });
    setBusy(false);
    setNote(r.ok ? `If ${email} has bought anything on CalScan, a sign-in link is on its way. Check spam too.` : r.status === 429 ? "Too many attempts. Try again in 15 minutes." : "Enter a valid email address.");
  };
  const portal = async () => { setBusy(true); const r = await fetch("/api/v1/billing/portal", { method: "POST", credentials: "include" }); setBusy(false); const j = await r.json().catch(() => ({})); if (j.url) location.href = j.url; else setNote("Billing portal is not available right now."); };
  const logout = async () => { await fetch("/api/v1/auth/logout", { method: "POST", credentials: "include" }); reload(); };

  if (loading) return <div className="card empty">Loading your account…</div>;
  if (!me?.user) return (
    <div className="calc">
      <form className="card cform" onSubmit={request} style={{ maxWidth: 520 }}>
        <div className="eyebrow">sign_in</div>
        <p style={{ margin: 0, color: "var(--fg-2)" }}>No password. Enter the email you paid with and we send a one-time link.</p>
        <label className="cf">Email<input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" autoComplete="email" /></label>
        <button type="submit" className="btn gold" disabled={busy} style={{ justifyContent: "center" }}>Send sign-in link</button>
        {note && <p className="fine" style={{ color: "var(--fg-2)" }}>{note}</p>}
      </form>
      <div className="card" style={{ padding: 24 }}><div className="eyebrow">new_here</div><p style={{ color: "var(--fg-2)" }}>An account is created automatically with your first purchase. Pick a Pro product to start.</p><Link className="btn pit" href="/pro">See Pro products</Link></div>
    </div>
  );
  const ent = me.entitlements!.products;
  return (
    <div className="calc">
      <div className="card" style={{ padding: 24, display: "grid", gap: 10 }}>
        <div className="eyebrow">signed_in</div>
        <div style={{ font: "600 18px var(--sans)" }}>{me.user.email}</div>
        {note && <p className="fine" style={{ color: "var(--up)", margin: 0 }}>{note}</p>}
        {me.user.hasBilling && <button type="button" className="btn ghost" onClick={portal} disabled={busy}>Manage subscriptions, cards &amp; invoices</button>}
        <button type="button" className="btn ghost" onClick={logout}>Sign out</button>
        <p className="fine">Cancelling takes effect at the end of the paid period. Credits never expire.</p>
      </div>
      <div className="card">
        <h4 className="panel-h">your_products</h4>
        {PRODUCTS.map((p) => { const e = ent[p.id as ProductId]; return (
          <div key={p.id} className="foodrow" style={{ gridTemplateColumns: "minmax(0,1fr) auto" }}>
            <span><b>{p.name}</b><small>{e.active ? `${e.plan} · ${e.cancelAtPeriodEnd ? "ends" : "renews"} ${new Date(e.until!).toLocaleDateString("en-GB")}${e.quota ? ` · ${Math.max(0, e.quota - (e.used ?? 0))}/${e.quota} left` : ""}${e.credits ? ` · +${e.credits} credits` : ""}` : e.credits ? `${e.credits} credits` : "not active"}</small></span>
            {e.active ? (p.app ? <Link className="btn gold" href={p.app} style={{ height: 32, padding: "0 12px", fontSize: 12 }}>Open</Link> : <span className="chip up">ACTIVE</span>) : e.credits ? <span className="chip gold">{e.credits} CREDITS</span> : <Link className="btn pit" href={`/pro/${p.id}`} style={{ height: 32, padding: "0 12px", fontSize: 12 }}>Get · $5/wk</Link>}
          </div>
        ); })}
      </div>
    </div>
  );
}
