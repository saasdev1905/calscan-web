"use client";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import type { FoodLite } from "@/lib/api";
import { fmt } from "@/lib/format";

const ACT: [number, string][] = [[1.2, "Sedentary (desk job, little exercise)"], [1.375, "Light (1–3 days a week)"], [1.55, "Moderate (3–5 days a week)"], [1.725, "Active (6–7 days a week)"], [1.9, "Very active (physical job + training)"]];

function useBody() {
  const [sex, setSex] = useState<"m" | "f">("m");
  const [age, setAge] = useState(30), [cm, setCm] = useState(175), [kg, setKg] = useState(75), [act, setAct] = useState(1.55);
  const [units, setUnits] = useState<"metric" | "imperial">("metric");
  const bmr = useMemo(() => Math.round(10 * kg + 6.25 * cm - 5 * age + (sex === "m" ? 5 : -161)), [sex, age, cm, kg]);
  const tdee = Math.round(bmr * act);
  const form = (
    <>
      <div className="seg2" role="group" aria-label="Units"><button type="button" aria-pressed={units === "metric"} className="up" onClick={() => setUnits("metric")}>Metric</button><button type="button" aria-pressed={units === "imperial"} className="up" onClick={() => setUnits("imperial")}>Imperial</button></div>
      <div className="seg2" role="group" aria-label="Sex"><button type="button" aria-pressed={sex === "m"} className="up" onClick={() => setSex("m")}>Male</button><button type="button" aria-pressed={sex === "f"} className="up" onClick={() => setSex("f")}>Female</button></div>
      <label className="cf">Age<input type="number" min={15} max={90} value={age} onChange={(e) => setAge(Number(e.target.value))} /></label>
      {units === "metric" ? <div className="cpair">
        <label className="cf">Height (cm)<input type="number" min={120} max={230} value={cm} onChange={(e) => setCm(Number(e.target.value))} /></label>
        <label className="cf">Weight (kg)<input type="number" min={30} max={300} value={kg} onChange={(e) => setKg(Number(e.target.value))} /></label>
      </div> : <div className="cpair">
        <label className="cf">Height (in)<input type="number" min={48} max={90} value={Math.round(cm / 2.54)} onChange={(e) => setCm(Math.round(Number(e.target.value) * 2.54))} /></label>
        <label className="cf">Weight (lb)<input type="number" min={66} max={660} value={Math.round(kg * 2.2046)} onChange={(e) => setKg(Math.round(Number(e.target.value) / 2.2046))} /></label>
      </div>}
      <label className="cf">Activity<select value={act} onChange={(e) => setAct(Number(e.target.value))}>{ACT.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
    </>
  );
  return { sex, age, cm, kg, act, bmr, tdee, form, units };
}

export function CalorieCalc() {
  const b = useBody();
  const rows: [string, number, string][] = [["Maintain weight", b.tdee, "TDEE"], ["Mild loss (−0.25 kg/week)", b.tdee - 250, "−250 kcal"], ["Weight loss (−0.5 kg/week)", b.tdee - 500, "−500 kcal"], ["Fast loss (−1 kg/week)", b.tdee - 1000, "−1,000 kcal"], ["Mild gain (+0.25 kg/week)", b.tdee + 250, "+250 kcal"], ["Gain (+0.5 kg/week)", b.tdee + 500, "+500 kcal"]];
  return (
    <div className="calc">
      <div className="card cform">{b.form}</div>
      <div className="card calcres">
        <div><div className="eyebrow">maintenance_calories</div><div className="big">{fmt(b.tdee, 0)}<small>kcal/day</small></div></div>
        <div className="row"><span>Basal metabolic rate (BMR)</span><span>{fmt(b.bmr, 0)} kcal</span></div>
        {rows.map(([l, v, s]) => <div key={l} className="row"><span>{l}</span><span>{fmt(Math.max(1200, v), 0)} kcal <small style={{ color: "var(--muted)" }}>{s}</small></span></div>)}
        <p className="fine">Targets below 1,200 kcal are not shown. Mifflin-St Jeor equation; adjust after 2–3 weeks of real tracking. Not medical advice.</p>
        <Link className="btn pit" href="/pro/coach" style={{ justifyContent: "center" }}>Let Adaptive Coach adjust this weekly →</Link>
      </div>
    </div>
  );
}

export function MacroCalc() {
  const b = useBody();
  const [cal, setCal] = useState<number | null>(null);
  const [split, setSplit] = useState<[number, number, number]>([30, 40, 30]);
  const c = cal ?? b.tdee;
  const PRE: [string, [number, number, number]][] = [["Balanced", [30, 40, 30]], ["High protein", [40, 30, 30]], ["Low carb", [30, 20, 50]], ["Keto", [25, 5, 70]], ["Endurance", [20, 55, 25]]];
  const g = [Math.round((c * split[0]) / 100 / 4), Math.round((c * split[1]) / 100 / 4), Math.round((c * split[2]) / 100 / 9)];
  return (
    <div className="calc">
      <div className="card cform">
        {b.form}
        <label className="cf">Calorie target (blank = maintenance {fmt(b.tdee, 0)})<input type="number" min={800} max={8000} value={cal ?? ""} placeholder={String(b.tdee)} onChange={(e) => setCal(e.target.value ? Number(e.target.value) : null)} /></label>
        <div className="cf">Split (protein / carbs / fat)<div className="cpre">{PRE.map(([l, s]) => <button key={l} type="button" onClick={() => setSplit(s)} aria-pressed={split.join() === s.join()}>{l} {s.join("/")}</button>)}</div></div>
      </div>
      <div className="card calcres">
        <div><div className="eyebrow">daily_macros_for_{fmt(c, 0).replace(",", "")}_kcal</div><div className="big">{g[0]}<small>g protein</small></div></div>
        <div className="row"><span>Protein ({split[0]}%)</span><span>{g[0]} g · {fmt((g[0] / b.kg), 1)} g/kg</span></div>
        <div className="row"><span>Carbohydrates ({split[1]}%)</span><span>{g[1]} g</span></div>
        <div className="row"><span>Fat ({split[2]}%)</span><span>{g[2]} g</span></div>
        <p className="fine">4 kcal per gram of protein and carbohydrate, 9 kcal per gram of fat. Fiber counts inside carbohydrates.</p>
        <Link className="btn pit" href="/pro/planner" style={{ justifyContent: "center" }}>Turn these macros into a weekly meal plan →</Link>
      </div>
    </div>
  );
}

export function BmiCalc() {
  const b = useBody();
  const m = b.cm / 100, bmi = b.kg / (m * m);
  const cat = bmi < 18.5 ? "Underweight" : bmi < 25 ? "Normal weight" : bmi < 30 ? "Overweight" : "Obese";
  const lo = 18.5 * m * m, hi = 24.9 * m * m;
  return (
    <div className="calc">
      <div className="card cform">{b.form}</div>
      <div className="card calcres">
        <div><div className="eyebrow">body_mass_index</div><div className="big">{fmt(bmi, 1)}<small>{cat}</small></div></div>
        <div className="row"><span>Healthy weight range for {b.cm} cm</span><span>{fmt(lo, 0)}–{fmt(hi, 0)} kg</span></div>
        <div className="row"><span>Your weight</span><span>{b.kg} kg{bmi >= 25 ? ` (${fmt(b.kg - hi, 1)} kg above range)` : bmi < 18.5 ? ` (${fmt(lo - b.kg, 1)} kg below range)` : ""}</span></div>
        <div className="row"><span>Maintenance calories</span><span>{fmt(b.tdee, 0)} kcal</span></div>
        <p className="fine">BMI = kg ÷ m². WHO categories. A screening number only: it ignores muscle, bone and fat distribution.</p>
      </div>
    </div>
  );
}

export function ProteinCalc({ foods }: { foods: FoodLite[] }) {
  const b = useBody();
  const [goal, setGoal] = useState<"sed" | "act" | "build" | "cut" | "old">("act");
  const R: Record<typeof goal, [number, number, string]> = { sed: [0.8, 1.0, "Sedentary"], act: [1.2, 1.6, "Active, general health"], build: [1.6, 2.2, "Build muscle"], cut: [1.8, 2.4, "Lose fat, keep muscle"], old: [1.0, 1.2, "Over 65"] };
  const [lo, hi] = R[goal];
  const mid = ((lo + hi) / 2) * b.kg;
  const rich = foods.filter((f) => f.protein != null && f.protein >= 10).sort((a, c) => (c.protein ?? 0) - (a.protein ?? 0)).slice(0, 6);
  return (
    <div className="calc">
      <div className="card cform">{b.form}<label className="cf">Goal<select value={goal} onChange={(e) => setGoal(e.target.value as typeof goal)}>{(Object.keys(R) as (typeof goal)[]).map((k) => <option key={k} value={k}>{R[k][2]} ({R[k][0]}–{R[k][1]} g/kg)</option>)}</select></label></div>
      <div className="card calcres">
        <div><div className="eyebrow">daily_protein</div><div className="big">{fmt(lo * b.kg, 0)}–{fmt(hi * b.kg, 0)}<small>g/day</small></div></div>
        <div className="row"><span>Middle of the range</span><span>{fmt(mid, 0)} g · about {fmt(mid * 4, 0)} kcal</span></div>
        <div className="row"><span>Per meal (4 meals)</span><span>{fmt(mid / 4, 0)} g</span></div>
        {rich.map((f) => <div key={f.slug} className="row"><span><Link href={`/calories/${f.slug}`} style={{ color: "var(--gold)" }}>{f.name}</Link></span><span>{fmt((mid / (f.protein ?? 1)) * 100, 0)} g a day</span></div>)}
        <p className="fine">Ranges from sports-nutrition position stands. Spread protein across 3–5 meals.</p>
      </div>
    </div>
  );
}

/** Client-side recipe analyser: matches lines to the lite food list (names + macros) the page passed in. */
const UNITS: Record<string, number> = { g: 1, gram: 1, grams: 1, kg: 1000, oz: 28.35, ounce: 28.35, ounces: 28.35, lb: 453.6, lbs: 453.6, pound: 453.6, pounds: 453.6, ml: 1, l: 1000, cup: 240, cups: 240, tbsp: 15, tablespoon: 15, tablespoons: 15, tsp: 5, teaspoon: 5, teaspoons: 5 };
const PIECE = 100; // grams per unnamed piece when no portion is known (e.g. "2 eggs" -> uses food portion if present, else 100 g)
const norm = (s: string) => s.toLowerCase().replace(/[^a-z ]/g, " ").replace(/\s+/g, " ").trim();
function parseLine(line: string, foods: FoodLite[]) {
  let s = line.toLowerCase().replace(/\(.*?\)/g, " ");
  s = s.replace(/½/g, " 0.5 ").replace(/¼/g, " 0.25 ").replace(/¾/g, " 0.75 ").replace(/\b1\/2\b/g, "0.5").replace(/\b1\/4\b/g, "0.25").replace(/\b3\/4\b/g, "0.75").replace(/\b1\/3\b/g, "0.33").replace(/\b2\/3\b/g, "0.67");
  const nums = s.match(/\d+(\.\d+)?/g)?.map(Number) ?? [];
  const qty = nums[0] ?? 1;
  const unit = Object.keys(UNITS).find((u) => new RegExp(`\\b${u}\\b`).test(s));
  const name = norm(s.replace(/\d+(\.\d+)?/g, " ").replace(new RegExp(`\\b(${Object.keys(UNITS).join("|")}|of|fresh|chopped|diced|sliced|large|small|medium|raw|cooked)\\b`, "g"), " "));
  let food: FoodLite | null = null, score = 0;
  for (const f of foods) { const n = norm(f.name); let sc = 0; if (n === name) sc = 100; else if (name === n + "s" || name + "s" === n) sc = 95; else if (name.includes(n) && n.length >= 4) sc = 60 + n.length; else if (n.includes(name) && name.length >= 4) sc = 50 + name.length; if (sc > score) { score = sc; food = f; } }
  const grams = unit ? qty * UNITS[unit] : qty * PIECE;
  return { line, name, qty, unit: unit ?? "piece", grams, food: score >= 55 ? food : null };
}

interface CookStatus { signedIn: boolean; allowed: boolean; subscribed: boolean; credits: number; quota: number | null; used: number; saved?: number }
interface Custom { kcal: number; protein: number; fat: number; carbs: number; fiber?: number; sugar?: number }
interface CookRecipe { id: string; name: string; servings: number; lines: { line: string; grams: number; slug: string | null; name: string; custom?: Custom | null }[]; perServing: Custom; createdAt: number }
const cb = (path: string, init?: RequestInit) => fetch(`/api/v1/cookbook${path}`, { credentials: "include", cache: "no-store", headers: { "content-type": "application/json" }, ...init });

export function RecipeCalc({ foods }: { foods: FoodLite[] }) {
  const [text, setText] = useState("200 g chicken breast\n1 cup white rice\n1 tbsp olive oil\n100 g broccoli");
  const [name, setName] = useState("");
  const [servings, setServings] = useState(2);
  const [used, setUsed] = useState(0);
  const FREE = 3;
  const [pro, setPro] = useState<CookStatus | null>(null);
  const [customs, setCustoms] = useState<Record<string, Custom>>({});
  const [book, setBook] = useState<CookRecipe[]>([]);
  const [msg, setMsg] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const loadPro = () => {
    cb("/status").then((r) => r.json()).then((st: CookStatus) => {
      setPro(st);
      if (st.signedIn && (st.allowed || (st.saved ?? 0) > 0)) { cb("").then((r) => (r.ok ? r.json() : { data: [] })).then((j) => setBook(j.data ?? [])); cb("/customs").then((r) => (r.ok ? r.json() : { data: {} })).then((j) => setCustoms(j.data ?? {})); }
    }).catch(() => setPro({ signedIn: false, allowed: false, subscribed: false, credits: 0, quota: null, used: 0 }));
  };
  useEffect(() => { try { const d = new Date().toISOString().slice(0, 10); const j = JSON.parse(localStorage.getItem("cs.recipecalc") ?? "{}"); setUsed(j.day === d ? j.n : 0); } catch {} loadPro(); }, []);
  const isPro = !!pro?.allowed;
  const [res, setRes] = useState<(ReturnType<typeof parseLine> & { custom?: Custom | null })[] | null>(null);
  const run = async () => {
    setMsg(null);
    if (isPro) {
      const r = await cb("/use", { method: "POST", body: "{}" });
      if (!r.ok) { const j = await r.json(); setMsg(j.error === "quota_spent" ? "This period's analysis allowance is used up. Credits take over when you buy some." : "No analyses left."); loadPro(); return; }
      loadPro();
    } else if (used >= FREE) return;
    const lines = text.split(/\n+/).map((l) => l.trim()).filter(Boolean).slice(0, 40);
    setRes(lines.map((l) => { const p = parseLine(l, foods); const c = !p.food ? customs[p.name] ?? null : null; return { ...p, custom: c }; }));
    if (!isPro) { const n = used + 1; setUsed(n); try { localStorage.setItem("cs.recipecalc", JSON.stringify({ day: new Date().toISOString().slice(0, 10), n })); } catch {} }
  };
  const setCustom = (i: number, k: keyof Custom, v: string) => setRes((res ?? []).map((r, j) => (j === i ? { ...r, custom: { kcal: 0, protein: 0, fat: 0, carbs: 0, ...(r.custom ?? {}), [k]: Number(v) || 0 } } : r)));
  const tot = { kcal: 0, protein: 0, fat: 0, carbs: 0, fiber: 0, sugar: 0 };
  let matched = 0;
  for (const r of res ?? []) {
    const src: Partial<Custom> | FoodLite | null = r.food ?? r.custom ?? null;
    if (src) { matched++; for (const k of Object.keys(tot) as (keyof typeof tot)[]) tot[k] += (((src as Partial<Custom>)[k] ?? 0) * r.grams) / 100; }
  }
  const perN = (v: number) => Math.round((v / Math.max(1, servings)) * 10) / 10;
  const per = (v: number) => fmt(v / Math.max(1, servings), v / Math.max(1, servings) >= 100 ? 0 : 1);
  const save = async () => {
    if (!res) return;
    const recipe = { name: name.trim() || `Recipe ${new Date().toLocaleDateString("en-GB")}`, servings, lines: res.map((r) => ({ line: r.line, grams: Math.round(r.grams), slug: r.food?.slug ?? null, name: r.food?.name ?? r.name, custom: r.food ? null : r.custom ?? null })), perServing: { kcal: perN(tot.kcal), protein: perN(tot.protein), fat: perN(tot.fat), carbs: perN(tot.carbs), fiber: perN(tot.fiber), sugar: perN(tot.sugar) } };
    const r = await cb(editing ? `/${editing}` : "", { method: editing ? "PUT" : "POST", body: JSON.stringify({ recipe }) });
    if (r.ok) { setMsg(editing ? "Updated." : "Saved to your cookbook."); setEditing(null); loadPro(); } else setMsg("Could not save.");
  };
  const openSaved = (r: CookRecipe) => { setName(r.name); setServings(r.servings); setText(r.lines.map((l) => l.line).join("\n")); setEditing(r.id); setRes(r.lines.map((l) => { const p = parseLine(l.line, foods); return { ...p, grams: l.grams, custom: l.custom ?? null }; })); window.scrollTo({ top: 0, behavior: "smooth" }); };
  const del = async (id: string) => { await cb(`/${id}`, { method: "DELETE" }); if (editing === id) setEditing(null); loadPro(); };
  const toDiary = (r: CookRecipe) => { try { const day = new Date().toISOString().slice(0, 10); const j = JSON.parse(localStorage.getItem("cs.diary") ?? "{}"); const entries = j.day === day ? j.entries ?? [] : []; entries.push({ slug: "", name: `${r.name} (1 serving)`, grams: Math.round(r.lines.reduce((a, l) => a + l.grams, 0) / r.servings), kcal: r.perServing.kcal, protein: r.perServing.protein, fat: r.perServing.fat, carbs: r.perServing.carbs, t: Date.now() + Math.random() }); localStorage.setItem("cs.diary", JSON.stringify({ day, entries, target: j.target ?? 2000 })); setMsg(`${r.name} added to today's diary.`); } catch {} };
  const left = pro?.subscribed && pro.quota ? Math.max(0, pro.quota - pro.used) : null;
  return (
    <div className="calc">
      <div className="card cform">
        {isPro && <label className="cf">Recipe name<input value={name} onChange={(e) => setName(e.target.value)} placeholder="Sunday chili" /></label>}
        <label className="cf">Ingredients, one per line<textarea value={text} onChange={(e) => setText(e.target.value)} rows={9} style={{ borderRadius: 11, border: 0, background: "var(--ink)", boxShadow: "inset 0 0 0 1px var(--line-2)", color: "var(--fg)", font: "500 14px var(--mono)", padding: 12, resize: "vertical" }} /></label>
        <label className="cf">Servings<input type="number" min={1} max={50} value={servings} onChange={(e) => setServings(Number(e.target.value))} /></label>
        {isPro
          ? <button type="button" className="btn gold" onClick={run} style={{ justifyContent: "center" }}>Calculate{left != null ? ` (${left} left this period)` : pro?.credits ? ` (${pro.credits} credits)` : ""}</button>
          : <><button type="button" className="btn gold" onClick={run} disabled={used >= FREE} style={{ justifyContent: "center" }}>{used >= FREE ? "Daily free limit reached" : `Calculate (${FREE - used} of ${FREE} free today)`}</button>
            {used >= FREE && <Link className="btn pit" href="/pro/recipes" style={{ justifyContent: "center" }}>Keep going with Recipe Pro →</Link>}</>}
        {isPro && res && <button type="button" className="btn pit" onClick={save} style={{ justifyContent: "center" }}>{editing ? "Update in cookbook" : "Save to cookbook"}</button>}
        {msg && <p className="fine" style={{ color: "var(--gold)" }}>{msg}</p>}
        {pro && !isPro && <p className="fine">Recipe Pro: no daily limit, type values from a pack for ingredients we do not have, keep a cookbook. <Link href="/pro/recipes" style={{ textDecoration: "underline" }}>$5 a week</Link>.</p>}
      </div>
      <div className="card calcres">
        {res ? <>
          <div><div className="eyebrow">per_serving_{servings}_servings</div><div className="big">{per(tot.kcal)}<small>kcal</small></div></div>
          <div className="row"><span>Protein</span><span>{per(tot.protein)} g</span></div>
          <div className="row"><span>Fat</span><span>{per(tot.fat)} g</span></div>
          <div className="row"><span>Carbohydrates</span><span>{per(tot.carbs)} g</span></div>
          <div className="row"><span>Fiber</span><span>{per(tot.fiber)} g</span></div>
          <div className="row"><span>Sugar</span><span>{per(tot.sugar)} g</span></div>
          <div className="row"><span>Whole recipe</span><span>{fmt(tot.kcal, 0)} kcal</span></div>
          <div style={{ marginTop: 6 }}>{res.map((r, i) => <div key={i}>
            <div className="row" style={{ fontSize: 12.5 }}><span style={{ color: r.food || r.custom ? "var(--fg-2)" : "var(--down)" }}>{r.line}</span><span>{r.food ? <Link href={`/calories/${r.food.slug}`} style={{ color: "var(--gold)" }}>{r.food.name}</Link> : r.custom ? "from pack" : "not matched"} · {fmt(r.grams, 0)} g</span></div>
            {isPro && !r.food && <div className="customrow"><small>per 100 g from the pack:</small>{(["kcal", "protein", "fat", "carbs"] as (keyof Custom)[]).map((k) => <label key={k}><span>{k}</span><input type="number" min={0} step="0.1" value={r.custom?.[k] ?? ""} onChange={(e) => setCustom(i, k, e.target.value)} /></label>)}</div>}
          </div>)}</div>
          <p className="fine">{matched} of {res.length} ingredients counted. {isPro ? "Type per-100 g values for unmatched lines; they are remembered for next time." : "Unmatched lines are not counted."} Pieces without a unit are assumed to weigh 100 g.</p>
        </> : <div className="empty">Results appear here.</div>}
      </div>
      {book.length > 0 && (
        <div className="card" style={{ gridColumn: "1 / -1" }}>
          <h4 className="panel-h">my_cookbook · {book.length}</h4>
          <div style={{ padding: "0 0 6px" }}>{book.map((r) => <div key={r.id} className="foodrow" style={{ gridTemplateColumns: "minmax(0,1fr) auto auto auto" }}><span><b style={{ display: "block", fontFamily: "var(--sans)", color: "var(--fg)" }}>{r.name}</b><small style={{ color: "var(--muted)" }}>{r.servings} servings · {r.lines.length} ingredients · {new Date(r.createdAt).toLocaleDateString("en-GB")}</small></span><span className="k">{Math.round(r.perServing.kcal)} kcal</span><button type="button" className="btn ghost" style={{ height: 30, padding: "0 10px", fontSize: 12 }} onClick={() => openSaved(r)}>Open</button><span style={{ display: "flex", gap: 6 }}><button type="button" className="btn ghost" style={{ height: 30, padding: "0 10px", fontSize: 12 }} onClick={() => toDiary(r)}>To diary</button><button type="button" className="btn ghost" style={{ height: 30, padding: "0 10px", fontSize: 12, color: "var(--down)" }} onClick={() => del(r.id)}>Delete</button></span></div>)}</div>
        </div>
      )}
    </div>
  );
}
