"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Icon } from "@/components/Shell";

type Slot = "breakfast" | "lunch" | "dinner" | "snack";
interface Prefs { kcal: number; protein: number; diet: "none" | "vegetarian" | "vegan" | "pescatarian"; dairyFree: boolean; glutenFree: boolean; lowCarb: boolean; exclude: string[]; meals: 3 | 4; quick: boolean; leftovers: boolean }
interface Meal { slot: Slot; kind: "template" | "recipe"; id: string; name: string; href: string | null; image: string | null; servings: number; nutrition: Record<string, number>; leftover?: boolean; items?: { slug: string | null; name: string; grams: number }[]; steps?: string[] }
interface Day { day: number; meals: Meal[]; totals: Record<string, number> }
interface Grocery { name: string; qty: string; aisle: string; count: number }
interface Plan { id: string; createdAt: number; prefs: Prefs; days: Day[]; grocery: Grocery[] }
interface Status { signedIn: boolean; allowed: boolean; plans: number }

const DEFAULT: Prefs = { kcal: 2000, protein: 130, diet: "none", dairyFree: false, glutenFree: false, lowCarb: false, exclude: [], meals: 4, quick: false, leftovers: true };
const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const r0 = (n?: number) => Math.round(n ?? 0);
const api = (path: string, init?: RequestInit) => fetch(`/api/v1/planner${path}`, { credentials: "include", cache: "no-store", headers: { "content-type": "application/json" }, ...init });

export function Planner() {
  const [status, setStatus] = useState<Status | null>(null);
  const [prefs, setPrefs] = useState<Prefs>(DEFAULT);
  const [exclude, setExclude] = useState("");
  const [plan, setPlan] = useState<Plan | null>(null);
  const [plans, setPlans] = useState<{ id: string; createdAt: number; kcalAvg: number; prefs: Prefs }[]>([]);
  const [day, setDay] = useState(1);
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [ticked, setTicked] = useState<Record<string, boolean>>({});
  const [view, setView] = useState<"week" | "grocery">("week");

  const load = () => {
    api("/status").then((r) => r.json()).then((s: Status) => {
      setStatus(s);
      if (s.allowed) api("/plans").then((r) => (r.ok ? r.json() : { data: [] })).then((j) => { setPlans(j.data ?? []); if (j.data?.[0] && !plan) open(j.data[0].id); });
    }).catch(() => setStatus({ signedIn: false, allowed: false, plans: 0 }));
  };
  useEffect(load, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { try { setTicked(JSON.parse(localStorage.getItem("cs.grocery") ?? "{}")); } catch {} }, []);

  const open = async (id: string) => { const r = await api(`/plans/${id}`); if (r.ok) { const j = await r.json(); setPlan(j.data); setPrefs(j.data.prefs); setExclude(j.data.prefs.exclude.join(", ")); setDay(1); } };
  const build = async () => {
    setBusy("build"); setErr(null);
    const body = { prefs: { ...prefs, exclude: exclude.split(/[,\n]/).map((s) => s.trim()).filter(Boolean) } };
    const r = await api("/plans", { method: "POST", body: JSON.stringify(body) });
    const j = await r.json();
    if (!r.ok) setErr(j.error === "subscribe" ? "Meal Planner needs an active subscription." : j.error === "sign_in" ? "Sign in first." : "Could not build a plan. Try again.");
    else { setPlan(j.data); setDay(1); setView("week"); setTicked({}); localStorage.removeItem("cs.grocery"); load(); }
    setBusy(null);
  };
  const swap = async (d: number, slot: Slot) => {
    if (!plan) return;
    setBusy(`${d}-${slot}`);
    const r = await api(`/plans/${plan.id}/swap`, { method: "POST", body: JSON.stringify({ day: d, slot }) });
    if (r.ok) setPlan((await r.json()).data);
    setBusy(null);
  };
  const tick = (name: string) => { const t = { ...ticked, [name]: !ticked[name] }; setTicked(t); try { localStorage.setItem("cs.grocery", JSON.stringify(t)); } catch {} };
  const [added, setAdded] = useState<string | null>(null);
  const toDiary = (m: Meal) => {
    try {
      const day = new Date().toISOString().slice(0, 10);
      const j = JSON.parse(localStorage.getItem("cs.diary") ?? "{}");
      const entries = j.day === day ? j.entries ?? [] : [];
      entries.push({ slug: m.kind === "recipe" ? "" : m.id, name: m.name, grams: m.items ? m.items.reduce((a, i) => a + i.grams, 0) : Math.round(m.servings * 350), kcal: m.nutrition.kcal ?? 0, protein: m.nutrition.protein ?? 0, fat: m.nutrition.fat ?? 0, carbs: m.nutrition.carbs ?? 0, t: Date.now() + Math.random() });
      localStorage.setItem("cs.diary", JSON.stringify({ day, entries, target: j.target ?? prefs.kcal }));
      setAdded(`${m.slot}-${m.id}`); setTimeout(() => setAdded(null), 2000);
    } catch {}
  };

  if (!status) return <div className="card" style={{ padding: 24, color: "var(--muted)" }}>Loading…</div>;
  if (!status.allowed) return (
    <div className="card" style={{ padding: 28, maxWidth: 640 }}>
      <div className="eyebrow" style={{ color: "#E2914D" }}>meal_planner · premium</div>
      <h2 style={{ margin: "8px 0 6px" }}>{status.signedIn ? "Meal Planner is not on your account yet" : "Sign in to use the Meal Planner"}</h2>
      <p style={{ margin: 0, color: "var(--muted)" }}>A 7-day plan built around your calories and protein, from real recipes and whole foods, with a grocery list and one-click swaps. $5 a week or $15 a month, cancel any time.</p>
      <div style={{ display: "flex", gap: 8, marginTop: 16, flexWrap: "wrap" }}><Link className="btn gold" href="/checkout?product=planner&plan=monthly">Start monthly · $15</Link><Link className="btn pit" href="/checkout?product=planner&plan=weekly">Weekly · $5</Link>{!status.signedIn && <Link className="btn ghost" href="/account">Sign in</Link>}</div>
    </div>
  );

  const d = plan?.days.find((x) => x.day === day) ?? null;
  const aisles = plan ? [...new Set(plan.grocery.map((g) => g.aisle))] : [];
  const set = <K extends keyof Prefs>(k: K, v: Prefs[K]) => setPrefs({ ...prefs, [k]: v });

  return (
    <div className="plangrid">
      <aside className="card planprefs">
        <div className="eyebrow">your_targets</div>
        <label className="cf">Calories per day<input type="number" min={1200} max={4500} step={50} value={prefs.kcal} onChange={(e) => set("kcal", Number(e.target.value))} /></label>
        <label className="cf">Protein per day (g)<input type="number" min={40} max={300} step={5} value={prefs.protein} onChange={(e) => set("protein", Number(e.target.value))} /></label>
        <label className="cf">Diet<select value={prefs.diet} onChange={(e) => set("diet", e.target.value as Prefs["diet"])}><option value="none">Everything</option><option value="pescatarian">Pescatarian</option><option value="vegetarian">Vegetarian</option><option value="vegan">Vegan</option></select></label>
        <div className="planchecks">
          {([["dairyFree", "Dairy-free"], ["glutenFree", "Gluten-free"], ["lowCarb", "Low-carb (≤30 g per meal)"], ["quick", "Quick meals first"], ["leftovers", "Cook dinner for two, lunch is leftovers"]] as [keyof Prefs, string][]).map(([k, l]) => (
            <label key={k}><input type="checkbox" checked={!!prefs[k]} onChange={(e) => set(k, e.target.checked as never)} /> {l}</label>
          ))}
        </div>
        <label className="cf">Meals a day<div className="seg2"><button type="button" aria-pressed={prefs.meals === 3} onClick={() => set("meals", 3)}>3</button><button type="button" aria-pressed={prefs.meals === 4} onClick={() => set("meals", 4)}>3 + snack</button></div></label>
        <label className="cf">Avoid (comma-separated)<input value={exclude} onChange={(e) => setExclude(e.target.value)} placeholder="peanut, pork, mushroom" /></label>
        <button className="btn gold" style={{ justifyContent: "center" }} disabled={busy === "build"} onClick={build}>{busy === "build" ? "Building…" : plan ? "Build a new week" : "Build my week"}</button>
        {err && <p className="fine" style={{ color: "var(--down)" }}>{err}</p>}
        {plans.length > 1 && <label className="cf">Earlier plans<select value={plan?.id ?? ""} onChange={(e) => open(e.target.value)}>{plans.map((p) => <option key={p.id} value={p.id}>{new Date(p.createdAt).toLocaleDateString("en-GB")} · {p.kcalAvg} kcal/day</option>)}</select></label>}
      </aside>

      <div>
        {!plan ? (
          <div className="card" style={{ padding: 28 }}><div className="eyebrow">how_it_works</div><h3 style={{ margin: "8px 0 6px" }}>Set your targets, press Build</h3><p style={{ margin: 0, color: "var(--muted)" }}>The planner fills seven days from whole-food meals and recipes with a nutrition label, lands each day within a few percent of your calories, leans toward your protein number, and writes the grocery list. Swap any meal you do not fancy; the day re-balances.</p></div>
        ) : (
          <>
            <div className="planbar">
              <div className="seg2" style={{ width: 220 }}><button type="button" aria-pressed={view === "week"} onClick={() => setView("week")}>Week</button><button type="button" aria-pressed={view === "grocery"} onClick={() => setView("grocery")}>Grocery list</button></div>
              <span className="meta">avg {r0(plan.days.reduce((a, x) => a + (x.totals.kcal ?? 0), 0) / 7)} kcal · {r0(plan.days.reduce((a, x) => a + (x.totals.protein ?? 0), 0) / 7)} g protein / day</span>
              <button className="btn ghost" type="button" onClick={() => window.print()}><Icon n="book" size={14} /> Print / PDF</button>
            </div>
            {view === "week" && d && (
              <>
                <div className="daytabs">{plan.days.map((x) => <button key={x.day} type="button" aria-pressed={x.day === day} onClick={() => setDay(x.day)}><b>{DAYS[x.day - 1]}</b><small>{r0(x.totals.kcal)}<span className="u"> kcal</span></small></button>)}</div>
                <div className="hl" style={{ borderTop: 0, marginBottom: 12 }}>
                  {(["kcal", "protein", "fat", "carbs"] as const).map((k) => <div key={k}><small>{k === "kcal" ? "Calories" : k}</small><b>{r0(d.totals[k])}{k === "kcal" ? "" : " g"}</b></div>)}
                </div>
                <div className="mealsgrid">
                  {d.meals.map((m) => (
                    <div className="card meal" key={m.slot}>
                      {m.image && <img src={m.image} alt="" loading="lazy" />}
                      <div className="mb">
                        <div className="eyebrow"><span className="slotic"><Icon n={m.slot === "snack" ? "apple" : m.slot === "breakfast" ? "plate" : "chef"} size={13} /></span>{m.slot}{m.leftover ? " · leftovers" : ""}{m.servings !== 1 ? ` · ${m.servings}× serving` : ""}</div>
                        <h3>{m.href ? <Link href={m.href}>{m.name}</Link> : m.name}</h3>
                        <div className="macro"><b>{r0(m.nutrition.kcal)} kcal</b><span>P {r0(m.nutrition.protein)}</span><span>F {r0(m.nutrition.fat)}</span><span>C {r0(m.nutrition.carbs)}</span></div>
                        {m.items && <p className="fine" style={{ margin: "6px 0 0" }}>{m.items.map((i) => `${i.name} ${i.grams} g`).join(" · ")}</p>}
                        {m.steps && m.steps.length > 0 && <ol className="ministeps">{m.steps.map((s, i) => <li key={i}>{s}</li>)}</ol>}
                        <div className="mact">
                          {!m.leftover && <button type="button" className="btn ghost" disabled={busy === `${d.day}-${m.slot}`} onClick={() => swap(d.day, m.slot)}>{busy === `${d.day}-${m.slot}` ? "Swapping…" : "Swap"}</button>}
                          <button type="button" className="btn ghost" onClick={() => toDiary(m)}>{added === `${m.slot}-${m.id}` ? "Added ✓" : "Add to today's diary"}</button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </>
            )}
            {view === "grocery" && (
              <div className="card" style={{ padding: "6px 0 10px" }}>
                {aisles.map((a) => (
                  <div key={a}>
                    <h4 className="panel-h">{a.toLowerCase().replace(/ & /g, "_and_").replace(/ /g, "_")}</h4>
                    {plan.grocery.filter((g) => g.aisle === a).map((g) => (
                      <label key={g.name} className={`grow${ticked[g.name] ? " done" : ""}`}><input type="checkbox" checked={!!ticked[g.name]} onChange={() => tick(g.name)} /><span>{g.name}</span><small>{g.qty}{g.count > 1 ? ` · ${g.count} meals` : ""}</small></label>
                    ))}
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
