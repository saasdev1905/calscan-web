"use client";
import Link from "next/link";
import { useState } from "react";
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
const COPY: Record<ProductId, { name: string; steps: [Step, Step]; unlock: [string, string, string] }> = {
  planner: { name: "Meal Planner", steps: [
    { kicker: "your week", title: "Seven days. Planned for you.", sub: "Built around your calories and protein from real recipes and whole foods.", points: ["Every day lands within 5% of target", "Breakfast, lunch, dinner, snack", "Leftovers planned on purpose"] },
    { kicker: "one tap", title: "Don't like it? Swap it.", sub: "Change any meal; the day re-balances. Shop from one list sorted by aisle.", points: ["Swap keeps calories on target", "Grocery list by aisle, tick as you go", "Add any meal to your diary"] },
  ], unlock: ["7-day plans, unlimited rebuilds", "Grocery lists and swaps", "Vegetarian, vegan, gluten-free, low-carb"] },
  coach: { name: "Adaptive Coach", steps: [
    { kicker: "measured on you", title: "Find what you really burn.", sub: "Your diary and weigh-ins become a measured expenditure, not a formula guess.", points: ["Regression on your weigh-ins, not daily noise", "Expenditure from intake vs weight change", "Updates every week"] },
    { kicker: "safe steps", title: "A target that moves with you.", sub: "Lose, maintain or gain: the coach nudges your target toward the goal, never more than 150 kcal at a time.", points: ["Clear reasoning for every change", "Calorie floor you set", "One tap to apply"] },
  ], unlock: ["Weekly target reviews", "Measured expenditure and trend weight", "Adjustment history"] },
  report: { name: "Weekly Report", steps: [
    { kicker: "every monday", title: "Your week on one page.", sub: "Averages, the days you hit target, trend weight and your biggest calorie sources.", points: ["Day-by-day chart against target", "Trend weight, water noise removed", "What changed since last week"] },
    { kicker: "share it", title: "Emailed to you. And your coach.", sub: "Every Monday morning, with a copy to a dietitian or coach if you add one. Printable as PDF.", points: ["Automatic Monday email", "Copy to one more address", "Full history kept"] },
  ], unlock: ["Every week's report, automatically", "Email delivery with coach copy", "Archive and PDF"] },
  scan: { name: "Photo Scan", steps: [
    { kicker: "ai vision", title: "Photograph it. Know the calories.", sub: "The AI names every food on the plate, judges the portion and writes the macros in seconds.", points: ["No barcode, no typing", "Mixed plates and restaurant meals", "Checked against USDA values"] },
    { kicker: "you stay in charge", title: "Every number is editable.", sub: "Each food shows its grams and confidence. Correct a line and the total updates, then save to your diary.", points: ["Tap a line to fix the portion", "Edits never cost a scan", "History with photos"] },
  ], unlock: ["Up to 100 scans a week or 400 a month", "Edits and history included", "Same account in the apps"] },
  recipes: { name: "Recipe Pro", steps: [
    { kicker: "any recipe", title: "A label for every recipe.", sub: "Paste the ingredients; get calories and macros per serving, no daily cap.", points: ["Up to 100 analyses a week", "Values from the pack for anything we lack", "Remembered next time"] },
    { kicker: "your cookbook", title: "Keep what you cook.", sub: "Every recipe saved with its label; change servings and the label updates.", points: ["Saved cookbook", "One tap to your diary", "Edit and re-save"] },
  ], unlock: ["No daily limit", "Custom ingredients from packaging", "Saved cookbook"] },
};

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const MENUS = [["Greek yogurt, berries, granola", "Chicken, rice & broccoli bowl", "Salmon, sweet potato, asparagus"], ["Scrambled eggs on sourdough", "Tuna salad wrap", "Turkey & black bean chili"], ["Oatmeal with banana", "Chickpea & quinoa salad", "Steak, potato, green beans"], ["Chia pudding with mango", "Shrimp stir-fry, jasmine rice", "Lentil curry, basmati"], ["Cottage cheese & pineapple", "Chicken Caesar", "Cod, couscous, roasted veg"], ["Tofu scramble & toast", "Beef tacos", "Pork tenderloin & quinoa"], ["Pancakes, yogurt, strawberries", "Hummus & grilled veg pita", "Egg fried rice with edamame"]];
const KCAL = [[480, 690, 720], [520, 640, 760], [430, 610, 850], [410, 700, 790], [360, 560, 720], [520, 640, 780], [540, 600, 720]];

function Stage({ product, step }: { product: ProductId; step: number }) {
  const [day, setDay] = useState(0);
  const [swapped, setSwapped] = useState(false);
  const [grams, setGrams] = useState(150);
  if (product === "planner") {
    const meals = MENUS[day], k = KCAL[day], tot = k.reduce((a, b) => a + b, 0) + 190;
    return step === 0 ? (
      <div className="pst">
        <div className="psh"><b>Your week</b><span className="pspill">2,100 kcal · 130 g protein</span></div>
        <div className="psdays">{DAYS.map((d, i) => <button key={d} type="button" aria-pressed={i === day} onClick={() => setDay(i)}><b>{d}</b><small>{KCAL[i].reduce((a, b) => a + b, 0) + 190}</small></button>)}</div>
        {meals.map((m, i) => <div key={m} className="psrow"><span className="psic"><Icon n={i === 0 ? "plate" : "chef"} size={13} /></span><span><b>{m}</b><small>{["Breakfast", "Lunch", "Dinner"][i]}</small></span><em>{k[i]} kcal</em></div>)}
        <div className="psrow"><span className="psic"><Icon n="apple" size={13} /></span><span><b>Apple with almonds</b><small>Snack</small></span><em>190 kcal</em></div>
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
        <div className="psfoot">Weight slope −0.5 kg/week → your body used about <b>2,330 kcal/day</b></div>
      </div>
    ) : (
      <div className="pst">
        <div className="psh"><b>This week&apos;s read</b><span className="pspill">goal: lose 0.5 kg/wk</span></div>
        <div className="psmet"><div><small>Current target</small><b>2,000</b></div><div><small>Suggested</small><b style={{ color: "var(--gold)" }}>1,850</b></div><div><small>Change</small><b>−150</b></div></div>
        <ul className="psul"><li>Averaged 1,980 kcal; trend weight 83.8 → 82.5 kg.</li><li>Expenditure ≈ 2,330 kcal/day, measured on you.</li><li>Deficit for 0.5 kg/week → 1,780; capped at −150 per step; floor 1,500.</li></ul>
        <span className="btn gold" style={{ height: 36, fontSize: 13, justifyContent: "center" }}>Apply 1,850 kcal as my target</span>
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
  const last = step === 2;
  const cur = last ? null : c.steps[step];
  return (
    <div className="pw2">
      <div className="pw2stage">
        {last ? (
          <div className="pst"><div className="psh"><b>{c.name}</b><span className="pspill">what you unlock</span></div>{c.unlock.map((u) => <div key={u} className="psrow"><span className="psic" style={{ background: "var(--gold)", color: "#012C1C" }}><Icon n="target" size={13} /></span><span><b>{u}</b></span></div>)}<div className="psfoot">Sold on its own · cancel any time from your account</div></div>
        ) : <Stage key={`${product}-${step}`} product={product} step={step} />}
        <div className="pw2cap">{last ? "Your access" : "Live preview · sample data"}</div>
      </div>
      <div className="pw2copy">
        <div className="pw2prog" aria-label={`Step ${step + 1} of 3`}>{[0, 1, 2].map((i) => <i key={i} className={i <= step ? "on" : ""} />)}</div>
        <div className="eyebrow" style={{ color: "#E2914D" }}>{c.name.toLowerCase().replace(/ /g, "_")} · {last ? "choose_plan" : cur!.kicker.replace(/ /g, "_")}</div>
        <h2>{last ? `Unlock ${c.name}.` : cur!.title}</h2>
        {!last && <p className="pw2sub">{cur!.sub}</p>}
        <ul className="pwlist">{(last ? c.unlock : cur!.points).map((b) => <li key={b}><span className="pwtick"><Icon n="target" size={13} /></span>{b}</li>)}</ul>
        {last && (
          <div className="pwplans">
            <button type="button" className={`pwplan${plan === "monthly" ? " on" : ""}`} aria-pressed={plan === "monthly"} onClick={() => setPlan("monthly")}><span className="pwbadge">Best value · save 25%</span><b>$15</b><small>per month</small></button>
            <button type="button" className={`pwplan${plan === "weekly" ? " on" : ""}`} aria-pressed={plan === "weekly"} onClick={() => setPlan("weekly")}><b>$5</b><small>per week</small></button>
          </div>
        )}
        <div className="pw2act">
          {last
            ? <Link className="btn gold pwcta" href={`/checkout?product=${product}&plan=${plan}`}>{plan === "monthly" ? "Continue to payment · $15/month" : "Continue to payment · $5/week"}</Link>
            : <button type="button" className="btn gold pwcta" onClick={() => setStep(step + 1)}>Continue →</button>}
          {last && credits && <Link className="pwalt" href={`/checkout?product=${product}&credits=${credits.n}`}>Or {credits.label} for ${credits.price}, no subscription</Link>}
          <p className="pwfine">{last ? <>Cancel any time · Secure card payment by Stripe</> : <>{step + 1} of 3 · no payment yet</>}{!signedIn ? <> · <Link href="/account">Already subscribed? Sign in</Link></> : null}{step > 0 && <> · <button type="button" className="pwback" onClick={() => setStep(step - 1)}>Back</button></>}</p>
        </div>
      </div>
    </div>
  );
}
