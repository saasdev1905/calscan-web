"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { foodEmoji } from "@/lib/emoji";
import { Icon } from "@/components/Shell";
import type { ProductId } from "@/lib/me";

/**
 * Premium paywall: a three-step tour that fits one screen, then the plan.
 * Each step shows a working-looking preview of the product with sample
 * data (left on desktop, top on mobile), one headline, three benefits and
 * a single Continue. Step 3 picks the plan and goes to Stripe Checkout.
 */
export interface PaywallProps { product: ProductId; signedIn: boolean; credits?: { n: number; price: number; label: string } | null }

type Step = { kicker: string; title: string; sub: string; points: [string, string, string] };
const COPY: Record<ProductId, { name: string; steps: [Step, Step]; unlock: [string, string, string]; closer: string }> = {
  planner: { name: "Meal Planner", steps: [
    { kicker: "no more thinking", title: "Stop thinking about what to eat.", sub: "Open the app. Your meals for the week are there. Right calories, right protein.", points: ["7 days of meals, ready", "Fits your calorie goal", "Real food you like"] },
    { kicker: "easy shopping", title: "Shopping takes 10 minutes.", sub: "One list, sorted by aisle. Don't like a meal? Tap Swap. The day stays on target.", points: ["Shopping list made for you", "Swap any meal in one tap", "Add a meal to your diary"] },
  ], unlock: ["New plan any time", "Shopping list + swaps", "Vegan, gluten-free, low-carb options"], closer: "A week of meals for the price of one coffee." },
  coach: { name: "Adaptive Coach", steps: [
    { kicker: "real numbers", title: "Stop guessing your calories.", sub: "Calculators guess. The coach reads your food and your weight, and finds the real number for your body.", points: ["Uses your own data", "Not a formula, a measurement", "Updates every week"] },
    { kicker: "safe changes", title: "Lose weight without starving.", sub: "Every week the coach moves your target a little, in the right direction. Never too fast. Never below your floor.", points: ["Small, safe steps", "Tells you why", "One tap to apply"] },
  ], unlock: ["Weekly check-in", "Your real daily burn", "History of changes"], closer: "Like a personal coach, for $5 a week." },
  report: { name: "Weekly Report", steps: [
    { kicker: "every monday", title: "See your week in 10 seconds.", sub: "One page: your average calories, the days you hit target, your weight trend.", points: ["Simple chart, day by day", "Your weight trend", "What changed since last week"] },
    { kicker: "share it", title: "Your coach gets it too.", sub: "Every Monday morning in your email. Add your coach or dietitian and they get a copy.", points: ["Arrives by email", "Copy to your coach", "Print as PDF"] },
  ], unlock: ["Report every Monday", "Email to you + coach", "All past weeks kept"], closer: "Your progress, on one page, every week." },
  scan: { name: "Photo Scan", steps: [
    { kicker: "one photo", title: "Take a photo. Get the calories.", sub: "No typing. No searching. The AI sees the food, the portion, and gives you calories and protein in seconds.", points: ["Works on any plate", "Restaurant meals too", "Checked with USDA data"] },
    { kicker: "you decide", title: "Wrong portion? Fix it in one tap.", sub: "Every food shows its grams. Change a number, the total changes. Save to your diary.", points: ["Edit any line, free", "Saved with the photo", "Same account in the apps"] },
  ], unlock: ["100 scans a week or 400 a month", "Edits and history", "Works in the apps too"], closer: "Log a meal in 4 seconds, not 4 minutes." },
  recipes: { name: "Recipe Pro", steps: [
    { kicker: "any recipe", title: "Calories for your own recipes.", sub: "Paste the ingredients. Get calories and protein per serving. No daily limit.", points: ["100 recipes a week", "Add values from the pack", "Remembered next time"] },
    { kicker: "your cookbook", title: "Keep what you cook.", sub: "Every recipe saved with its label. Change the servings, the label changes.", points: ["Saved cookbook", "One tap to your diary", "Edit any time"] },
  ], unlock: ["No daily limit", "Your own ingredients", "Saved cookbook"], closer: "Your recipes, with real numbers." },
};

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const MENUS = [["Greek yogurt, berries, granola", "Chicken, rice & broccoli bowl", "Salmon, sweet potato, asparagus"], ["Scrambled eggs on sourdough", "Tuna salad wrap", "Turkey & black bean chili"], ["Oatmeal with banana", "Chickpea & quinoa salad", "Steak, potato, green beans"], ["Chia pudding with mango", "Shrimp stir-fry, jasmine rice", "Lentil curry, basmati"], ["Cottage cheese & pineapple", "Chicken Caesar", "Cod, couscous, roasted veg"], ["Tofu scramble & toast", "Beef tacos", "Pork tenderloin & quinoa"], ["Pancakes, yogurt, strawberries", "Hummus & grilled veg pita", "Egg fried rice with edamame"]];
const KCAL = [[480, 690, 720], [520, 640, 760], [430, 610, 850], [410, 700, 790], [360, 560, 720], [520, 640, 780], [540, 600, 720]];

/** Scales its child down so the whole paywall fits the viewport: no scrolling to reach Continue, on any screen. */
function FitBox({ children }: { children: React.ReactNode }) {
  const outer = useRef<HTMLDivElement>(null), inner = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  useEffect(() => {
    const fit = () => { const o = outer.current, i = inner.current; if (!o || !i) return; const s = Math.min(1, o.clientHeight / i.offsetHeight, o.clientWidth / i.offsetWidth); setScale(s > 0 ? s : 1); };
    fit(); const ro = new ResizeObserver(fit); if (outer.current) ro.observe(outer.current); if (inner.current) ro.observe(inner.current); window.addEventListener("resize", fit);
    return () => { ro.disconnect(); window.removeEventListener("resize", fit); };
  }, []);
  return <div ref={outer} className="fitbox"><div ref={inner} className="fitin" style={{ transform: `scale(${scale})` }}>{children}</div></div>;
}

function Stage({ product, step }: { product: ProductId; step: number }) {
  const [day, setDay] = useState(0);
  const [swapped, setSwapped] = useState(false);
  const [grams, setGrams] = useState(150);
  const [tick, setTick] = useState(0);
  // the preview plays by itself: days cycle, a swap happens, a portion changes, so nobody has to read anything
  useEffect(() => { const t = setInterval(() => setTick((x) => x + 1), 1400); return () => clearInterval(t); }, []);
  useEffect(() => {
    if (product === "planner" && step === 0) setDay(tick % 7);
    if (product === "planner" && step === 1) setSwapped(tick % 4 >= 2);
    if (product === "scan" && step === 1) setGrams(150 + ((tick % 4) - 1) * 25);
  }, [tick, product, step]);
  if (product === "planner") {
    const meals = MENUS[day], k = KCAL[day], tot = k.reduce((a, b) => a + b, 0) + 190;
    return step === 0 ? (
      <div className="pst">
        <div className="psh"><b>Your week</b><span className="pspill">2,100 kcal · 130 g protein</span></div>
        <div className="psdays">{DAYS.map((d, i) => <button key={d} type="button" aria-pressed={i === day} onClick={() => setDay(i)}><b>{d}</b><small>{KCAL[i].reduce((a, b) => a + b, 0) + 190}</small></button>)}</div>
        {meals.map((m, i) => <div key={m} className="psrow"><span className="psic psemo">{foodEmoji(["greek-yogurt", "chicken-breast", "salmon"][i])}</span><span><b>{m}</b><small>{["Breakfast", "Lunch", "Dinner"][i]}</small></span><em>{k[i]} kcal</em></div>)}
        <div className="psrow"><span className="psic psemo">🍎</span><span><b>Apple with almonds</b><small>Snack</small></span><em>190 kcal</em></div>
        <div className="psfoot">Day total <b>{tot} kcal</b> · within 5% of target</div>
      </div>
    ) : (
      <div className="pst">
        <div className="psh"><b>Monday · lunch</b><span className="pspill">{swapped ? "swapped" : "tap swap"}</span></div>
        <div className="psrow"><span className="psic"><Icon n="chef" size={13} /></span><span><b>{swapped ? "Shrimp stir-fry, jasmine rice" : "Chicken, rice & broccoli bowl"}</b><small>{swapped ? "re-balanced · 2,085 kcal day" : "690 kcal · 61 g protein"}</small></span><button type="button" className="psbtn" onClick={() => setSwapped(!swapped)}>{swapped ? "Undo" : "Swap"}</button></div>
        <div className="pshd">grocery · produce</div>
        {[["Broccoli", "225 g · 3 meals"], ["Sweet potato", "200 g"], ["Avocado", "110 g · 2 meals"]].map(([a, b]) => <label key={a} className="pschk"><input type="checkbox" defaultChecked={a === "Avocado"} /><span>{a}</span><small>{b}</small></label>)}
        <div className="pshd">grocery · meat & fish</div>
        {[[swapped ? "Shrimp" : "Chicken breast", swapped ? "150 g" : "290 g · 2 meals"], ["Salmon", "150 g"]].map(([a, b]) => <label key={a} className="pschk"><input type="checkbox" /><span>{a}</span><small>{b}</small></label>)}
      </div>
    );
  }
  if (product === "coach") {
    const pts = [83.8, 83.6, 83.1, 83.2, 82.8, 82.5];
    const path = pts.map((p, i) => `${20 + i * 56},${20 + (83.9 - p) * 60}`).join(" ");
    return step === 0 ? (
      <div className="pst">
        <div className="psh"><b>Last 3 weeks</b><span className="pspill">17 logged days · 7 weigh-ins</span></div>
        <div className="psmet"><div><small>Avg intake</small><b>1,980</b></div><div><small>Trend weight</small><b>83.8 → 82.5</b></div><div><small>Expenditure</small><b>2,330</b></div></div>
        <svg className="pssvg" viewBox="0 0 320 120" aria-hidden="true"><polyline points={`${path} 300,110 20,110`} fill="rgba(208,223,67,.12)" stroke="none" /><polyline points={path} fill="none" stroke="var(--gold)" strokeWidth="3" strokeLinejoin="round" />{pts.map((p, i) => <circle key={i} cx={20 + i * 56} cy={20 + (83.9 - p) * 60} r="4" fill="var(--gold)" />)}</svg>
        <div className="psfoot">You burn <b>2,330 kcal/day</b> · measured</div>
      </div>
    ) : (
      <div className="pst">
        <div className="psh"><b>This week&apos;s read</b><span className="pspill">goal: lose 0.5 kg/wk</span></div>
        <div className="psarrow"><div><small>now</small><b>2,000</b></div><span>→</span><div className="hi"><small>new target</small><b>1,850</b></div></div>
        <div className="psscale"><i style={{ left: "62%" }} /><i className="new" style={{ left: "52%" }} /><small style={{ left: "20%" }}>1,500 floor</small><small style={{ left: "80%" }}>2,330 burn</small></div>
        <div className="psmet"><div><small>Avg intake</small><b>1,980</b></div><div><small>Weight / week</small><b>−0.5 kg</b></div><div><small>Step</small><b>−150</b></div></div>
        <span className="btn gold" style={{ height: 36, fontSize: 13, justifyContent: "center" }}>Apply</span>
      </div>
    );
  }
  if (product === "report") {
    const vals = [1950, 2100, 1900, 2050, 2380, 2200, 2000], target = 2100, max = 2600;
    return step === 0 ? (
      <div className="pst">
        <div className="psh"><b>Nov 23 → Nov 29</b><span className="pspill">7 of 7 days logged</span></div>
        <div className="psmet"><div><small>Avg calories</small><b>2,083 <span>/ 2,100</span></b></div><div><small>On target</small><b>5 of 7</b></div><div><small>Trend weight</small><b>82.6 kg <span>−0.4</span></b></div></div>
        <div className="psbars">{vals.map((v, i) => <div key={i} className="psbar"><div className="psfill" style={{ height: `${(v / max) * 100}%`, background: Math.abs(v - target) <= 210 ? "var(--gold)" : "var(--down)" }} /><div className="psline" style={{ bottom: `${(target / max) * 100}%` }} /><small>{DAYS[i]}</small></div>)}</div>
      </div>
    ) : (
      <div className="pst">
        <div className="psh"><b>Monday 07:00 · email</b><span className="pspill">to you + coach</span></div>
        <div className="psmail"><b>Your week of eating: Nov 23 to Nov 29 · 2,083 kcal/day</b><small>from CalScan · to you, coach@example.com</small></div>
        {[["Calories vs last week", "−120 kcal/day"], ["Protein vs last week", "+9 g/day"], ["Biggest calorie source", "Pizza · 3,259 kcal / 4 entries"], ["Biggest swing", "Fri · +280 kcal"]].map(([a, b]) => <div key={a} className="psline2"><span>{a}</span><b>{b}</b></div>)}
        <div className="psfoot">Open the full report · Print / PDF</div>
      </div>
    );
  }
  if (product === "recipes") {
    return step === 0 ? (
      <div className="pst">
        <div className="psh"><b>Sunday chili</b><span className="pspill">4 servings</span></div>
        {[["500 g ground beef", "Ground beef · 500 g", "1,235"], ["1 can kidney beans", "Kidney beans · 400 g", "508"], ["2 tbsp chili paste", "from pack · 30 g", "42"], ["1 onion", "Onion · 110 g", "44"]].map(([a, b, c]) => <div key={a} className="psrow"><span className="psic"><Icon n="chef" size={13} /></span><span><b>{a}</b><small>{b}</small></span><em>{c} kcal</em></div>)}
        <div className="psfoot">Per serving <b>457 kcal</b> · 34 g protein · 4 of 4 counted</div>
      </div>
    ) : (
      <div className="pst">
        <div className="psh"><b>My cookbook</b><span className="pspill">3 recipes</span></div>
        {[["Sunday chili", "4 servings · 457 kcal"], ["Overnight oats", "1 serving · 390 kcal"], ["Chicken tikka", "6 servings · 412 kcal"]].map(([a, b]) => <div key={a} className="psrow"><span className="psic"><Icon n="book" size={13} /></span><span><b>{a}</b><small>{b}</small></span><span className="psbtn">To diary</span></div>)}
        <div className="psfoot">Change servings, the label updates</div>
      </div>
    );
  }
  // scan
  const kebab = Math.round(grams * 2.5), total = kebab + 195 + 35;
  return step === 0 ? (
    <div className="pst">
      <div className="psphoto"><img src="/img/recipe-53262.webp" alt="" onError={(e) => { (e.currentTarget as HTMLImageElement).style.display = "none"; }} /><div className="psframe" /><span className="pstag">photo_scan · 4 s</span></div>
      <div className="pssum"><div><small>Estimated</small><b>{total} <span>kcal</span></b></div><span className="pspill">3 foods found</span></div>
      <div className="psmacro"><i style={{ width: "30%" }} /><i style={{ width: "28%" }} /><i style={{ width: "42%" }} /></div>
      <div className="psml"><span>Protein 41 g</span><span>Fat 25 g</span><span>Carbs 49 g</span></div>
    </div>
  ) : (
    <div className="pst">
      <div className="psh"><b>Review the plate</b><span className="pspill">{grams + 250} g</span></div>
      <div className="psrow"><span className="psic"><Icon n="chef" size={13} /></span><span><b>Grilled kebab</b><small><button type="button" className="psbtn" onClick={() => setGrams(Math.max(50, grams - 25))}>−</button> {grams} g <button type="button" className="psbtn" onClick={() => setGrams(Math.min(400, grams + 25))}>+</button> · confidence 0.9</small></span><em>{kebab} kcal</em></div>
      <div className="psrow"><span className="psic"><Icon n="plate" size={13} /></span><span><b>White rice, cooked</b><small>150 g · USDA</small></span><em>195 kcal</em></div>
      <div className="psrow"><span className="psic"><Icon n="apple" size={13} /></span><span><b>Grilled vegetables</b><small>100 g · USDA</small></span><em>35 kcal</em></div>
      <div className="psfoot">Total <b>{total} kcal</b> · edits are free · save to diary</div>
    </div>
  );
}

export function Paywall({ product, signedIn, credits }: PaywallProps) {
  const [step, setStep] = useState(0);
  const [plan, setPlan] = useState<"monthly" | "weekly">("monthly");
  const c = COPY[product];
  const last = step === 3;
  const cur = last || step === 0 ? null : c.steps[step - 1];
  return (
    <div className="pw3" data-step={step}>
      <div className="pw3top"><span className="pw2prem">Premium</span><span>{c.name}</span><span className="pw3dots">{[0, 1, 2, 3].map((i) => <i key={i} className={i <= step ? "on" : ""} />)}</span></div>
      {step === 0 ? (
        <FitBox key="journey"><div className="phone pwjourney"><img src="/pw/journey.gif" alt="" /><div className="phoneglow" /></div></FitBox>
      ) : !last ? (
        <FitBox key={`${product}-${step}`}><div className="phone">
          <div className="phonebar"><i /><i /><i /></div>
          <div className="phonebody"><Stage product={product} step={step - 1} /></div>
          <div className="phoneglow" />
        </div></FitBox>
      ) : (
        <div className="pwplans pw3plans"><div className="pw3unlock">{c.unlock.map((u) => <span key={u}><Icon n="target" size={12} />{u}</span>)}</div>
          <button type="button" className={`pwplan${plan === "monthly" ? " on" : ""}`} aria-pressed={plan === "monthly"} onClick={() => setPlan("monthly")}><span className="pwbadge">Best value</span><b>$15</b><small>per month</small></button>
          <button type="button" className={`pwplan${plan === "weekly" ? " on" : ""}`} aria-pressed={plan === "weekly"} onClick={() => setPlan("weekly")}><b>$5</b><small>per week</small></button>
        </div>
      )}
      <h2 className="pw3h">{step === 0 ? "Your turn." : last ? `${c.name} Premium` : cur!.title}</h2>
      <div className="pw2act">
        {last
          ? <Link className="btn gold pwcta" href={`/checkout?product=${product}&plan=${plan}`}>{plan === "monthly" ? "Unlock · $15/month" : "Unlock · $5/week"}</Link>
          : <button type="button" className="btn gold pwcta" onClick={() => setStep(step + 1)}>Continue →</button>}
        {last && credits && <Link className="pwalt" href={`/checkout?product=${product}&credits=${credits.n}`}>Or {credits.label} · ${credits.price}</Link>}
        <p className="pwfine">{last ? "Cancel any time · Stripe" : `${step + 1} / 4`}{!signedIn ? <> · <Link href="/account">Sign in</Link></> : null}{step > 0 && <> · <button type="button" className="pwback" onClick={() => setStep(step - 1)}>Back</button></>}</p>
      </div>
    </div>
  );
}
