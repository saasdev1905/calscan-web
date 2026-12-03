/**
 * The five Pro products. Each is sold on its own: $5 a week or $15 a month,
 * no free trial. Credits are one-off and never expire. Stripe price ids are
 * filled in by the server (config/products.json) in phase 4.
 */
export interface ProProduct { id: "scan" | "planner" | "coach" | "recipes" | "report"; name: string; tag: string; h1: string; pitch: string; bullets: string[]; weekly: number; monthly: number; credits?: { n: number; price: number; label: string }[]; faq: [string, string][] }

export const PRODUCTS: ProProduct[] = [
  { id: "scan", name: "Photo Scan", tag: "camera", h1: "Photo Scan: calories from a photo of your plate", pitch: "Upload a photo of any meal on this site or in the apps. Photo Scan names the foods, estimates the portions and returns calories, protein, fat and carbs you can correct with one tap and save to your diary.",
    bullets: ["Unlimited scans while subscribed", "Mixed plates, restaurant meals, packaged foods", "Edit any item or portion, no scan used", "Same account on web, iPhone and Android", "Every scan saved to your diary with the photo"], weekly: 5, monthly: 15,
    credits: [{ n: 50, price: 9.99, label: "50 scans" }, { n: 100, price: 14.99, label: "100 scans" }, { n: 250, price: 29.99, label: "250 scans" }],
    faq: [["How accurate is it?", "Expect typical estimates within 15–25% for common plates; mixed dishes and sauces are harder. You can correct any line before saving and the number updates."], ["Do unused credits expire?", "No. Credits are one-off purchases and stay on your account until used. A subscription gives unlimited scans while it is active."], ["Can I cancel any time?", "Yes, from your account page in one click. Access continues to the end of the paid period."]] },
  { id: "planner", name: "Meal Planner", tag: "cal", h1: "Meal Planner: a week of meals built around your targets", pitch: "Tell the planner your calories, macros, foods you like and avoid, and how much time you cook. It builds a 7-day plan from real recipes and foods, with a grocery list you can tick off, and swaps any meal in one click.",
    bullets: ["7-day plan matched to your calories and macros", "Grocery list grouped by aisle", "Swap a meal, the day re-balances", "Leftovers planned on purpose", "Export as PDF or send to your phone"], weekly: 5, monthly: 15,
    faq: [["Does it handle diets?", "Vegetarian, vegan, pescatarian, dairy-free, gluten-free, low-carb and high-protein presets, plus any food you exclude by name."], ["Can I keep my own recipes in it?", "Yes. Recipes you analyse with Recipe Pro or the free calculator can be added to the plan."]] },
  { id: "coach", name: "Adaptive Coach", tag: "target", h1: "Adaptive Coach: calorie targets that follow your real progress", pitch: "Static calculators guess once. Adaptive Coach reads your diary and weight trend every week, works out what your body actually burns, and moves your target by small steps so a plateau never lasts and a cut never goes too hard.",
    bullets: ["Weekly target update from your own data", "Expenditure estimate that beats any formula", "Trend weight, not daily noise", "Rate-of-change guard rails", "Works with scans, manual entries and the apps"], weekly: 5, monthly: 15,
    faq: [["How much data does it need?", "About two weeks of diary and weigh-ins before the first adjustment; after that it updates weekly."], ["Is it medical advice?", "No. It is arithmetic on your own logs. Talk to a clinician before any aggressive diet, and never go below the floor the coach sets."]] },
  { id: "recipes", name: "Recipe Pro", tag: "chef", h1: "Recipe Pro: unlimited recipe nutrition with a saved cookbook", pitch: "The free recipe calculator allows three analyses a day. Recipe Pro removes the limit, lets you fix any ingredient by hand (including values from a pack), saves your recipes with photos, and adds them to your diary or meal plan in one tap.",
    bullets: ["Unlimited recipe analyses", "Manual ingredient values from packaging", "Saved cookbook with per-serving labels", "Scale servings, label updates", "Share a recipe page with its nutrition"], weekly: 5, monthly: 15,
    credits: [{ n: 10, price: 4.99, label: "10 analyses" }],
    faq: [["What about ingredients CalScan does not have?", "Type the per-100 g values from the pack and Recipe Pro saves them as a custom ingredient for next time."]] },
  { id: "report", name: "Weekly Report", tag: "book", h1: "Weekly Report: your week of eating on one page", pitch: "Every Monday, a PDF of your week: average calories and macros, the days you hit your target, your weight trend, your most logged foods and what changed since last week. Made to share with a coach, a dietitian or just yourself.",
    bullets: ["Delivered every Monday by email and in the app", "Averages, adherence and trend charts", "Top foods and biggest swings", "Shareable PDF with your name on it", "Full history, every week kept"], weekly: 5, monthly: 15,
    credits: [{ n: 1, price: 2.99, label: "Single report" }],
    faq: [["Can my coach get it directly?", "Yes. Add an email address and each report is sent there as well."]] },
];

export const productById = (id: string) => PRODUCTS.find((p) => p.id === id) ?? null;
