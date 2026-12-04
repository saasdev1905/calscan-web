import Link from "next/link";
import { foodEmoji } from "@/lib/emoji";
import { APP_STORE_URL, PLAY_STORE_URL, type FoodLite, type Sector } from "@/lib/api";
import { Logo } from "./Logo";

const COL = (h: string, items: [string, string][]) => (
  <div className="fcol"><h3>{h}</h3><ul>{items.map(([l, href]) => <li key={href}><Link href={href}>{l}</Link></li>)}</ul></div>
);

export function Footer({ foods = [], sectors = [] }: { foods?: FoodLite[]; sectors?: Sector[] }) {
  const top = foods.slice(0, 12);
  return (
    <footer className="gutter">
      <div className="wrap">
        <div className="fgrid">
          <div className="fcol fbrand">
            <Link className="brand" href="/"><Logo /><span>CalScan</span></Link>
            <p>Calories and nutrition facts for whole foods, packaged products, restaurant meals and recipes. Free to read, with Pro tools for scanning, planning and coaching.</p>
          </div>
          {top.length > 0 && COL("Calories in", top.map((f) => [`${f.name} calories`, `/calories/${f.slug}`] as [string, string]))}
          {COL("Browse", [["All foods", "/calories"], ["Food groups", "/sectors"], ["Packaged products", "/nutrition"], ["Restaurant menus", "/restaurants"], ["Recipes", "/recipes"], ["Compare two foods", "/compare"], ["High protein foods", "/calories?goal=high-protein"], ["Low calorie foods", "/calories?goal=low-calorie"]])}
          {sectors.length > 0 && COL("Food groups", sectors.slice(0, 10).map((s) => [s.name, `/sectors/${s.id}`] as [string, string]))}
          {COL("Free tools", [["Calorie calculator", "/calculators/calorie-calculator"], ["Macro calculator", "/calculators/macro-calculator"], ["BMI calculator", "/calculators/bmi-calculator"], ["Protein calculator", "/calculators/protein-calculator"], ["Recipe calorie calculator", "/calculators/recipe-calorie-calculator"], ["Food diary", "/diary"]])}
          {COL("Pro", [["Photo Scan", "/pro/scan"], ["Meal Planner", "/pro/planner"], ["Adaptive Coach", "/pro/coach"], ["Recipe Pro", "/pro/recipes"], ["Weekly Report", "/pro/report"], ["Scan credits", "/pro/scan#credits"]])}
          {COL("CalScan", [["About", "/about"], ["Methodology & sources", "/methodology"], ["iPhone app", APP_STORE_URL], ["Android app", PLAY_STORE_URL], ["Contact", "/contact"], ["Terms", "/terms"], ["Privacy", "/privacy"]])}
        </div>
        <p className="disc">CalScan shows nutrition data for information only. Values are typical figures from public databases and can differ from the item in front of you. Nothing on this site is medical or dietary advice; talk to a qualified professional about your diet. Food composition data from <a href="https://fdc.nal.usda.gov/" target="_blank" rel="nofollow noopener" style={{ color: "var(--muted)", textDecoration: "underline" }}>USDA FoodData Central</a>; product data from <a href="https://world.openfoodfacts.org/" target="_blank" rel="nofollow noopener" style={{ color: "var(--muted)", textDecoration: "underline" }}>Open Food Facts</a> (ODbL).</p>
        <p className="disc" style={{ marginTop: 6 }}>© {new Date().getFullYear()} CalScan</p>
      </div>
    </footer>
  );
}

/** Paid band under free pages: one Pro product, pit-brown like every paid thing. */
export function ProBand({ product = "scan", title, text }: { product?: "scan" | "planner" | "coach" | "recipes" | "report"; title?: string; text?: string }) {
  const T: Record<string, [string, string]> = {
    scan: ["Scan your plate, get the numbers", "Upload a photo of any meal and CalScan Pro returns the foods, portions, calories and macros in seconds. Works on this site and in the apps with one account."],
    planner: ["A week of meals, planned for your targets", "Meal Planner builds a 7-day plan and a grocery list around your calories, macros and what you like to eat."],
    coach: ["Targets that adjust to your real progress", "Adaptive Coach reads your weight trend and nudges your calorie target every week, so a plateau never lasts."],
    recipes: ["Nutrition for any recipe, no daily cap", "Paste ingredients, get a full nutrition label per serving. Recipe Pro lifts the three-a-day limit and saves your recipes."],
    report: ["Your week, on one page", "Weekly Report turns your diary into a PDF with trends, averages and what changed, ready to share with a coach."],
  };
  const [h, p] = T[product];
  return (
    <div className="proband">
      <img src="/mascot.png" alt="" width={64} height={64} />
      <div><h3>{title ?? h}</h3><p>{text ?? p}</p></div>
      <Link className="btn pit" href={`/pro/${product}`}>Get Pro · from $5/week</Link>
    </div>
  );
}

export function AppBand() {
  return (
    <section className="blk gutter" id="app"><div className="wrap card app">
      <div className="icon"><Logo size={92} /></div>
      <div><h3>CalScan on your phone</h3><p>Photo calorie counting, a daily diary and your targets, in your pocket. Same account as the site.</p></div>
      <div className="appband">
        <a className="store" href={APP_STORE_URL} target="_blank" rel="noopener"><span><small>Download on the</small>App Store</span></a>
        <a className="store" href={PLAY_STORE_URL} target="_blank" rel="noopener"><span><small>Get it on</small>Google Play</span></a>
      </div>
    </div></section>
  );
}

export function Faq({ qa }: { qa: [string, string][] }) {
  return <div className="card faq">{qa.map(([q, a]) => <details key={q}><summary>{q}</summary><p>{a}</p></details>)}</div>;
}

export function FoodRows({ foods, showProtein = true }: { foods: FoodLite[]; showProtein?: boolean }) {
  return (
    <div className="card">
      {foods.map((f) => (
        <Link key={f.slug} className="foodrow" href={`/calories/${f.slug}`}>
          {f.image ? <img src={f.image} alt="" width={40} height={40} loading="lazy" /> : <span className="glyph emo">{foodEmoji(f.slug, f.sector)}</span>}
          <span><b>{f.name}</b><small>per 100 g</small></span>
          <span className="k">{f.kcal != null ? `${Math.round(f.kcal)} kcal` : "—"}</span>
          {showProtein && <span className="p">{f.protein != null ? `${f.protein.toFixed(1)} g protein` : ""}</span>}
        </Link>
      ))}
    </div>
  );
}

/** Four Premium products as one visual strip: emoji, name, one line, price. Shown high on the home page. */
export function PremiumStrip() {
  const P: [string, string, string, string][] = [
    ["scan", "📸", "Photo Scan", "Take a photo. Get the calories."],
    ["planner", "🗓️", "Meal Planner", "Your week, planned."],
    ["coach", "🎯", "Adaptive Coach", "Stop guessing your calories."],
    ["report", "📈", "Weekly Report", "Your week on one page."],
  ];
  return (
    <div className="pstrip">
      <div className="pstriphead"><span className="pw2prem">Premium</span><b>Pick one. $5 a week.</b><Link className="meta" href="/pro">All five →</Link></div>
      <div className="pstripgrid">{P.map(([id, e, n, t]) => <Link key={id} href={`/pro/${id}`} className="pscard"><span className="pse">{e}</span><b>{n}</b><small>{t}</small><em>$5/wk · $15/mo</em></Link>)}</div>
    </div>
  );
}
