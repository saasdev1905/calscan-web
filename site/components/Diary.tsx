"use client";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import type { FoodLite } from "@/lib/api";
import { fmt } from "@/lib/format";
import { pullToday, readLocal, writeLocal, type Entry } from "@/lib/diary";

export function Diary({ foods }: { foods: FoodLite[] }) {
  const day = new Date().toISOString().slice(0, 10);
  const [entries, setEntries] = useState<Entry[]>([]);
  const [target, setTarget] = useState(2000);
  const [weight, setWeight] = useState<string>("");
  const [synced, setSynced] = useState(false);
  const [q, setQ] = useState(""), [grams, setGrams] = useState(100), [pick, setPick] = useState<FoodLite | null>(null);
  useEffect(() => {
    const l = readLocal(); setEntries(l.entries); setTarget(l.target); setWeight(l.weight != null ? String(l.weight) : "");
    pullToday().then((m) => { if (m) { setEntries(m.entries); setTarget(m.target); setWeight(m.weight != null ? String(m.weight) : ""); setSynced(true); } });
  }, [day]);
  const save = (e: Entry[], t = target, w: string = weight) => { setEntries(e); writeLocal({ day, entries: e, target: t, weight: w ? Number(w) : null }); };
  const hits = useMemo(() => { const t = q.toLowerCase().trim(); return t ? foods.filter((f) => f.name.toLowerCase().includes(t)).slice(0, 6) : []; }, [q, foods]);
  const add = () => { if (!pick) return; const g = grams; save([...entries, { slug: pick.slug, name: pick.name, grams: g, kcal: ((pick.kcal ?? 0) * g) / 100, protein: ((pick.protein ?? 0) * g) / 100, fat: ((pick.fat ?? 0) * g) / 100, carbs: ((pick.carbs ?? 0) * g) / 100, t: Date.now() }]); setPick(null); setQ(""); };
  const tot = entries.reduce((s, e) => ({ kcal: s.kcal + e.kcal, protein: s.protein + e.protein, fat: s.fat + e.fat, carbs: s.carbs + e.carbs }), { kcal: 0, protein: 0, fat: 0, carbs: 0 });
  return (
    <div className="calc">
      <div className="card cform">
        <label className="cf">Daily calorie target<input type="number" min={800} max={8000} value={target} onChange={(e) => { setTarget(Number(e.target.value)); save(entries, Number(e.target.value)); }} /></label>
        <label className="cf">Today&apos;s weight (kg, optional)<input type="number" min={20} max={400} step="0.1" value={weight} placeholder="e.g. 78.4" onChange={(e) => { setWeight(e.target.value); save(entries, target, e.target.value); }} /></label>
        <div className="cf">Add a food<div className="pk"><input value={pick ? pick.name : q} onChange={(e) => { setPick(null); setQ(e.target.value); }} placeholder="Search a food" />
          {hits.length > 0 && !pick && <div className="pkres">{hits.map((f) => <button key={f.slug} type="button" onClick={() => { setPick(f); setQ(""); }}><span /><span style={{ fontWeight: 600 }}>{f.name}</span><span /><span style={{ color: "var(--muted)", font: "500 12px var(--mono)" }}>{f.kcal != null ? `${Math.round(f.kcal)} kcal/100g` : ""}</span></button>)}</div>}
        </div></div>
        <label className="cf">Grams<input type="number" min={1} max={5000} value={grams} onChange={(e) => setGrams(Number(e.target.value))} /></label>
        <button type="button" className="btn gold" onClick={add} disabled={!pick} style={{ justifyContent: "center" }}>Add to today</button>
        <Link className="btn pit" href="/pro/scan" style={{ justifyContent: "center" }}>Or scan a photo (Pro) →</Link>
      </div>
      <div className="card calcres">
        <div><div className="eyebrow">today_{day}</div><div className="big">{fmt(tot.kcal, 0)}<small>of {fmt(target, 0)} kcal</small></div><div className="meter"><span style={{ width: `${Math.min(100, (tot.kcal / target) * 100)}%` }} /></div></div>
        <div className="row"><span>Remaining</span><span style={{ color: target - tot.kcal >= 0 ? "var(--up)" : "var(--down)" }}>{fmt(target - tot.kcal, 0)} kcal</span></div>
        <div className="row"><span>Protein / Fat / Carbs</span><span>{fmt(tot.protein, 0)} g / {fmt(tot.fat, 0)} g / {fmt(tot.carbs, 0)} g</span></div>
        {entries.length ? entries.map((e, i) => <div key={e.t} className="row"><span><Link href={`/calories/${e.slug}`} style={{ color: "var(--fg)" }}>{e.name}</Link> <small style={{ color: "var(--muted)" }}>{fmt(e.grams, 0)} g</small></span><span>{fmt(e.kcal, 0)} kcal <button type="button" onClick={() => save(entries.filter((_, k) => k !== i))} aria-label={`Remove ${e.name}`} style={{ background: "none", border: 0, color: "var(--down)", cursor: "pointer", marginLeft: 8 }}>×</button></span></div>) : <div className="empty">Nothing logged yet today.</div>}
        <p className="fine">{synced ? "Synced to your account: history feeds the Weekly Report and the Adaptive Coach." : "Stored in this browser. Sign in (any Pro purchase) and every day is kept on your account for the Weekly Report and the Adaptive Coach."}</p>
      </div>
    </div>
  );
}
