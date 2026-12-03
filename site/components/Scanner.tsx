"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { fmt } from "@/lib/format";

interface Item { name: string; grams: number; per100g: { kcal?: number; protein?: number; fat?: number; carbs?: number; fiber?: number; sugar?: number; sodium?: number }; confidence: number; slug: string | null; source: "usda" | "model" }
interface Scan { id: string; createdAt: number; items: Item[]; totals: Record<string, number>; note: string; image: string | null }
interface Status { signedIn: boolean; allowed: boolean; credits: number; subscribed: boolean; quota?: number | null; used?: number; resetAt?: number | null; engine: "live" | "demo" }

/** Shrink the photo in the browser so uploads are fast (max 1280 px, JPEG). */
async function shrink(file: File): Promise<string> {
  const bmp = await createImageBitmap(file);
  const s = Math.min(1, 1280 / Math.max(bmp.width, bmp.height));
  const c = document.createElement("canvas");
  c.width = Math.round(bmp.width * s); c.height = Math.round(bmp.height * s);
  c.getContext("2d")!.drawImage(bmp, 0, 0, c.width, c.height);
  return c.toDataURL("image/jpeg", 0.85);
}

const tot = (items: Item[]) => items.reduce((t, it) => { for (const k of ["kcal", "protein", "fat", "carbs"] as const) t[k] += ((it.per100g[k] ?? 0) * it.grams) / 100; return t; }, { kcal: 0, protein: 0, fat: 0, carbs: 0 });

export function Scanner() {
  const [status, setStatus] = useState<Status | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [scan, setScan] = useState<Scan | null>(null);
  const [items, setItems] = useState<Item[]>([]);
  const [err, setErr] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [history, setHistory] = useState<Scan[]>([]);
  const input = useRef<HTMLInputElement>(null);

  const load = () => {
    fetch("/api/v1/scan/status", { credentials: "include", cache: "no-store" }).then((r) => r.json()).then(setStatus).catch(() => setStatus({ signedIn: false, allowed: false, credits: 0, subscribed: false, engine: "demo" }));
    fetch("/api/v1/scan/history", { credentials: "include", cache: "no-store" }).then((r) => (r.ok ? r.json() : { data: [] })).then((j) => setHistory(j.data ?? [])).catch(() => {});
  };
  useEffect(load, []);

  const pick = async (file: File | undefined) => {
    if (!file) return;
    setErr(null); setScan(null); setSaved(false);
    const data = await shrink(file);
    setPreview(data);
    setBusy(true);
    try {
      const r = await fetch("/api/v1/scan", { method: "POST", credentials: "include", headers: { "content-type": "application/json" }, body: JSON.stringify({ image: data }) });
      const j = await r.json();
      if (!r.ok) { setErr(j.error === "no_credits" ? "No scans left. Subscribe or buy credits below." : j.error === "quota_spent" ? "You have used this period's scan allowance. Buy credits to keep scanning, or wait for it to reset." : j.error === "sign_in" ? "Sign in first." : j.error === "slow_down" ? "Too fast. Wait a moment." : "The scan failed. Nothing was charged. Try another photo."); }
      else { setScan(j.data); setItems(j.data.items); load(); }
    } catch { setErr("Network problem. Try again."); }
    setBusy(false);
  };
  const setGrams = (i: number, g: number) => setItems(items.map((it, k) => (k === i ? { ...it, grams: Math.max(0, g) } : it)));
  const remove = (i: number) => setItems(items.filter((_, k) => k !== i));
  const saveEdits = async () => { if (!scan) return; await fetch(`/api/v1/scan/${scan.id}`, { method: "PUT", credentials: "include", headers: { "content-type": "application/json" }, body: JSON.stringify({ items }) }); };
  const toDiary = async () => {
    await saveEdits();
    try {
      const day = new Date().toISOString().slice(0, 10);
      const j = JSON.parse(localStorage.getItem("cs.diary") ?? "{}");
      const entries = j.day === day ? j.entries ?? [] : [];
      for (const it of items) entries.push({ slug: it.slug ?? "", name: it.name, grams: it.grams, kcal: ((it.per100g.kcal ?? 0) * it.grams) / 100, protein: ((it.per100g.protein ?? 0) * it.grams) / 100, fat: ((it.per100g.fat ?? 0) * it.grams) / 100, carbs: ((it.per100g.carbs ?? 0) * it.grams) / 100, t: Date.now() + Math.random() });
      localStorage.setItem("cs.diary", JSON.stringify({ day, entries, target: j.target ?? 2000 }));
      setSaved(true);
    } catch {}
  };
  const t = tot(items);

  if (!status) return <div className="card empty">Checking your account…</div>;
  if (!status.signedIn) return (
    <div className="card" style={{ padding: 28, textAlign: "center", border: "2px dashed var(--line-2)", background: "var(--ink)" }}>
      <img src="/mascot.png" alt="" width={120} height={120} style={{ borderRadius: 30 }} />
      <h3 style={{ margin: "14px 0 6px" }}>Sign in to scan</h3>
      <p style={{ margin: 0, color: "var(--muted)" }}>Photo Scan needs an active subscription or scan credits. Your first purchase creates the account.</p>
      <div className="hcta" style={{ justifyContent: "center" }}><Link className="btn pit" href="/checkout?product=scan&plan=weekly">Start · $5/week</Link><Link className="btn ghost" href="/account">I already have an account</Link></div>
    </div>
  );
  return (
    <div className="calc">
      <div className="card cform">
        <div className="eyebrow">{status.subscribed ? `photo_scan · ${status.quota ? `${Math.max(0, status.quota - (status.used ?? 0))} of ${status.quota} left this period` : "subscribed"}${status.credits ? ` · +${status.credits} credits` : ""}` : `photo_scan · ${status.credits} credit${status.credits === 1 ? "" : "s"} left`}{status.engine === "demo" ? " · demo engine" : ""}</div>
        <input ref={input} type="file" accept="image/*" capture="environment" style={{ display: "none" }} onChange={(e) => pick(e.target.files?.[0])} />
        <button type="button" className="btn gold" disabled={busy || !status.allowed} onClick={() => input.current?.click()} style={{ justifyContent: "center", height: 52 }}>{busy ? "Analysing your plate…" : "Take or choose a photo"}</button>
        {!status.allowed && <Link className="btn pit" href="/pro/scan" style={{ justifyContent: "center" }}>Get scans · $5/week or 50 for $9.99</Link>}
        {preview && <img src={preview} alt="" style={{ width: "100%", borderRadius: 14, maxHeight: 360, objectFit: "cover" }} />}
        {err && <p className="fine" style={{ color: "var(--down)" }}>{err}</p>}
        <p className="fine">Best results: top-down, whole plate visible, good light. One scan per photo; editing afterwards is free.</p>
      </div>
      <div className="card calcres">
        {scan ? <>
          <div><div className="eyebrow">this_plate</div><div className="big">{fmt(t.kcal, 0)}<small>kcal</small></div></div>
          <div className="row"><span>Protein / Fat / Carbs</span><span>{fmt(t.protein, 0)} g / {fmt(t.fat, 0)} g / {fmt(t.carbs, 0)} g</span></div>
          {items.map((it, i) => (
            <div key={i} className="row" style={{ alignItems: "center" }}>
              <span>{it.slug ? <Link href={`/calories/${it.slug}`} style={{ color: "var(--gold)" }}>{it.name}</Link> : it.name} <small style={{ color: "var(--faint)" }}>{it.source === "usda" ? "USDA" : "est."}</small></span>
              <span style={{ display: "inline-flex", gap: 6, alignItems: "center" }}>
                <input inputMode="numeric" value={it.grams} onChange={(e) => setGrams(i, Number(e.target.value.replace(/\D/g, "")))} aria-label={`${it.name} grams`} style={{ width: 58, textAlign: "right", background: "var(--ink)", border: 0, borderRadius: 8, color: "var(--fg)", font: "500 13px var(--mono)", padding: "6px 8px", boxShadow: "inset 0 0 0 1px var(--line-2)" }} /> g
                <b style={{ minWidth: 64, textAlign: "right" }}>{fmt(((it.per100g.kcal ?? 0) * it.grams) / 100, 0)}</b>
                <button type="button" onClick={() => remove(i)} aria-label={`Remove ${it.name}`} style={{ background: "none", border: 0, color: "var(--down)", cursor: "pointer" }}>×</button>
              </span>
            </div>
          ))}
          {scan.note && <p className="fine">{scan.note}</p>}
          <button type="button" className="btn gold" onClick={toDiary} style={{ justifyContent: "center" }}>{saved ? "Added to today's diary ✓" : "Add to my diary"}</button>
          <Link className="btn ghost" href="/diary" style={{ justifyContent: "center" }}>Open diary</Link>
        </> : history.length ? <>
          <div className="eyebrow">recent_scans</div>
          {history.slice(0, 8).map((h) => <button key={h.id} type="button" className="row" onClick={() => { setScan(h); setItems(h.items); setPreview(h.image ? h.image : null); }} style={{ background: "none", border: 0, color: "inherit", cursor: "pointer", textAlign: "left", width: "100%" }}><span>{new Date(h.createdAt).toLocaleString("en-GB", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" })} · {h.items.map((i) => i.name).slice(0, 3).join(", ")}</span><span>{fmt(h.totals.kcal ?? 0, 0)} kcal</span></button>)}
        </> : <div className="empty">Your plate&apos;s numbers appear here.</div>}
      </div>
    </div>
  );
}
