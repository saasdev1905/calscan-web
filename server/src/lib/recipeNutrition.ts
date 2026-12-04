import type { Food, Nutrients, NutrientKey, Recipe } from "./types.js";

/**
 * Estimate a recipe's nutrition from its ingredient lines by matching each
 * line to one of our tier-1 foods and converting its measure to grams.
 * Honest by design: the estimate is only published when at least 70% of
 * the ingredients (by count) could be matched, and the page shows "x of y
 * ingredients matched".
 */
const UNITS: Record<string, number> = {
  g: 1, gram: 1, grams: 1, kg: 1000, oz: 28.35, ounce: 28.35, ounces: 28.35, lb: 453.6, lbs: 453.6, pound: 453.6, pounds: 453.6,
  ml: 1, l: 1000, cup: 240, cups: 240, tbsp: 15, tbs: 15, tablespoon: 15, tablespoons: 15, tsp: 5, teaspoon: 5, teaspoons: 5,
};
const FRACTIONS: Record<string, number> = { "½": 0.5, "¼": 0.25, "¾": 0.75, "⅓": 1 / 3, "⅔": 2 / 3, "1/2": 0.5, "1/4": 0.25, "3/4": 0.75, "1/3": 1 / 3, "2/3": 2 / 3, "1/8": 0.125 };

export function parseMeasure(m: string): { qty: number; unit: string | null } {
  let s = m.toLowerCase().replace(/\(.*?\)/g, " ").replace(/(\d)([a-z])/g, "$1 $2").trim();
  for (const [f, v] of Object.entries(FRACTIONS)) s = s.replace(f, ` ${v} `);
  const nums = s.match(/\d+(\.\d+)?/g)?.map(Number) ?? [];
  const qty = nums.length === 2 && nums[1] < 1 ? nums[0] + nums[1] : nums[0] ?? 1;
  const unit = Object.keys(UNITS).find((u) => new RegExp(`\\b${u}\\b`).test(s)) ?? null;
  return { qty: Number.isFinite(qty) && qty > 0 ? qty : 1, unit };
}

const norm = (s: string) => s.toLowerCase().replace(/[^a-z ]/g, " ").replace(/\s+/g, " ").trim();

/** Seasonings, water, leavening, herbs: counted as matched at ~0 kcal so they do not sink the match ratio. */
export const NEGLIGIBLE = /^(salt|sea salt|kosher salt|pepper|black pepper|white pepper|water|hot water|cold water|ice|boiling water|baking powder|baking soda|bicarbonate of soda|yeast|vanilla|vanilla extract|vinegar|white wine vinegar|red wine vinegar|rice vinegar|apple cider vinegar|balsamic vinegar|lemon juice|lime juice|lemon zest|lime zest|parsley|coriander|cilantro|basil|thyme|rosemary|oregano|dill|mint|chives|sage|bay leaf|bay leaves|cumin|paprika|turmeric|cinnamon|nutmeg|cloves|cardamom|garam masala|curry powder|chilli powder|chili powder|cayenne|cayenne pepper|ground ginger|ginger|garlic clove|garlic cloves|mustard|dijon mustard|stock|chicken stock|beef stock|vegetable stock|fish stock|stock cube|bouillon|worcestershire sauce|fish sauce|hot sauce|tabasco|saffron|star anise|fennel seeds|mustard seeds|cumin seeds|coriander seeds|sesame seeds|poppy seeds|caraway|allspice|five spice|chinese five spice|mixed spice|italian seasoning|herbs|mixed herbs|spring onions|spring onion|scallions|green onions|shallots|shallot|chillies|chilli|red chilli|green chilli|jalapeno|jalapenos|lemongrass|kaffir lime leaves|tomato puree|tomato paste|capers|gherkins|cornflour|corn flour|cornstarch|gelatin|gelatine|food colouring|food coloring|olive|olives|harissa|miso|sriracha|soy sauce|dark soy sauce|light soy sauce|oyster sauce|wine|white wine|red wine|dry white wine|sherry|brandy|rum|beer|vodka)$/;

/** UK and recipe-speak to the names in our food table. */
const SYNONYMS: [RegExp, string][] = [
  [/\bprawns?\b|\bking prawns?\b/, "shrimp"], [/\bminced beef\b|\bbeef mince\b|\bground chuck\b/, "ground beef"], [/\bminced pork\b|\bpork mince\b/, "pork sausage"], [/\bminced lamb\b|\blamb mince\b/, "lamb chop"], [/\bminced chicken\b|\bchicken mince\b/, "ground turkey"],
  [/\baubergines?\b/, "eggplant"], [/\bcourgettes?\b/, "zucchini"], [/\brocket\b/, "arugula"], [/\bcoriander leaves\b/, "parsley"], [/\bplain flour\b|\bself raising flour\b|\bself-raising flour\b|\ball purpose flour\b|\bbread flour\b|^flour$/, "white bread"],
  [/\bcaster sugar\b|\bgranulated sugar\b|\bbrown sugar\b|\bicing sugar\b|\bdemerara sugar\b|\bmuscovado sugar\b|\bpowdered sugar\b/, "sugar"], [/\bdouble cream\b|\bsingle cream\b|\bwhipping cream\b|\bcream\b/, "heavy cream"], [/\bcreme fraiche\b/, "sour cream"],
  [/\bvegetable oil\b|\bsunflower oil\b|\brapeseed oil\b|\bcanola oil\b|\bpeanut oil\b|\bsesame oil\b|\bgroundnut oil\b|^oil$/, "olive oil"], [/\bchicken thighs?\b/, "chicken thigh"], [/\bchicken breasts?\b|\bchicken fillets?\b/, "chicken breast"], [/\bwhole chicken\b|^chicken$/, "rotisserie chicken"],
  [/\bbeef brisket\b|\bstewing beef\b|\bbraising steak\b|\bbeef\b/, "steak"], [/\bpork belly\b|\bpork shoulder\b|\bpork loin\b|^pork$/, "pork chop"], [/\blamb\b/, "lamb chop"], [/\bsalmon fillets?\b/, "salmon"], [/\bwhite fish\b|\bhaddock\b|\bpollock\b/, "cod"],
  [/\bpasta\b|\bspaghetti\b|\bpenne\b|\blinguine\b|\bfettuccine\b|\bmacaroni\b|\btagliatelle\b|\blasagne sheets\b|\bnoodles\b|\brice noodles\b|\begg noodles\b/, "pasta"], [/\brice\b|\bbasmati\b|\barborio\b|\blong grain rice\b/, "white rice"],
  [/\bchopped tomatoes\b|\btinned tomatoes\b|\bcanned tomatoes\b|\bplum tomatoes\b|\bcherry tomatoes\b|\btomatoes\b/, "tomato"], [/\bred onions?\b|\bwhite onions?\b|\bonions\b/, "onion"], [/\bred pepper\b|\bgreen pepper\b|\byellow pepper\b|\bbell peppers?\b|\bcapsicum\b/, "bell pepper"],
  [/\bpotatoes\b|\bnew potatoes\b|\bbaby potatoes\b/, "potato"], [/\bcarrots\b/, "carrot"], [/\bmushrooms?\b|\bchestnut mushrooms\b|\bbutton mushrooms\b/, "mushrooms"], [/\bfrozen peas\b|\bgarden peas\b/, "peas"], [/\bsweetcorn\b|\bcorn kernels\b/, "corn"],
  [/\bcoconut milk\b|\bcoconut cream\b/, "coconut"], [/\bbutter\b|\bunsalted butter\b|\bsalted butter\b|\bghee\b/, "butter"], [/\bcheddar\b|\bcheddar cheese\b|\bgrated cheese\b|\bcheese\b/, "cheddar cheese"], [/\bparmesan\b|\bparmigiano\b|\bpecorino\b/, "parmesan"], [/\bfeta cheese\b/, "feta"], [/\bgreek yoghurt\b|\byoghurt\b|\bnatural yogurt\b|\bplain yogurt\b/, "greek yogurt"],
  [/\bwhole milk\b|\bsemi-skimmed milk\b|\bsemi skimmed milk\b|^milk$/, "milk"], [/\beggs\b|\blarge eggs\b|\bfree-range eggs\b|\bmedium eggs\b|^egg$/, "egg"], [/\begg yolks?\b/, "egg yolk"], [/\begg whites?\b/, "egg white"], [/\bbreadcrumbs\b|\bpanko\b/, "white bread"], [/\bbread\b|\bbaguette\b|\bbuns?\b|\brolls?\b/, "white bread"],
  [/\bchickpeas\b|\bgarbanzo\b/, "chickpeas"], [/\bred lentils\b|\bgreen lentils\b|\blentils\b/, "lentils"], [/\bblack eyed peas\b|\bblack-eyed peas\b|\bbutter beans\b|\bcannellini beans\b|\bharicot beans\b/, "kidney beans"], [/\bhoney\b/, "honey"], [/\bmaple syrup\b|\bgolden syrup\b/, "maple syrup"],
  [/\bdark chocolate\b|\bplain chocolate\b|\bcocoa powder\b|\bcocoa\b/, "dark chocolate"], [/\bmilk chocolate\b|\bchocolate chips\b/, "milk chocolate"], [/\bpeanuts\b|\broasted peanuts\b/, "peanuts"], [/\bground almonds\b|\bflaked almonds\b|\balmonds\b/, "almonds"], [/\bcashew nuts\b/, "cashews"], [/\bpine nuts\b/, "walnuts"],
  [/\bbacon rashers\b|\bstreaky bacon\b|\bbacon\b|\bpancetta\b/, "bacon"], [/\bchorizo\b|\bsausages\b|\bsausage\b/, "pork sausage"], [/\bham\b|\bprosciutto\b/, "ham"], [/\btofu\b/, "tofu"], [/\bavocados?\b/, "avocado"], [/\bspinach leaves\b|\bbaby spinach\b/, "spinach"], [/\blettuce\b|\biceberg\b|\blittle gem\b/, "lettuce"],
  [/\bcucumber\b/, "cucumber"], [/\bcelery sticks?\b/, "celery"], [/\bleeks?\b/, "onion"], [/\bcabbage\b|\bsavoy cabbage\b|\bred cabbage\b/, "cabbage"], [/\bsquash\b|\bbutternut\b/, "butternut squash"], [/\bsweet potatoes\b/, "sweet potato"], [/\bmango\b/, "mango"], [/\bbananas\b/, "banana"], [/\bapples\b/, "apple"], [/\blemon\b|\blemons\b/, "lemon"], [/\blime\b|\blimes\b/, "lime"],
  [/\boats\b|\brolled oats\b|\bporridge oats\b/, "oats"], [/\bquinoa\b/, "quinoa"], [/\bcouscous\b/, "couscous"], [/\btortillas?\b|\bwraps?\b/, "tortilla"], [/\bmayonnaise\b|\bmayo\b/, "mayonnaise"], [/\bketchup\b|\btomato ketchup\b/, "ketchup"], [/\bpeanut butter\b/, "peanut butter"],
];
export function canonicalIngredient(name: string): string {
  const q = norm(name);
  for (const [re, to] of SYNONYMS) if (re.test(q)) return to;
  return q;
}

/** Find our food for an ingredient line ("chicken breasts" -> chicken-breast). */
export function matchFood(ingredient: string, foods: Food[]): Food | null {
  const q = canonicalIngredient(ingredient);
  if (!q) return null;
  let best: { f: Food; score: number } | null = null;
  for (const f of foods) {
    const names = [f.name, ...f.aliases].map(norm);
    for (const n of names) {
      let score = 0;
      if (n === q) score = 100;
      else if (q === n + "s" || q + "s" === n) score = 95;
      else if (q.includes(n) && n.split(" ").length >= 1 && n.length >= 4) score = 60 + n.length;
      else if (n.includes(q) && q.length >= 4) score = 50 + q.length;
      if (score && (!best || score > best.score)) best = { f, score };
    }
  }
  return best && best.score >= 55 ? best.f : null;
}

export function gramsFor(measure: string, food: Food): number | null {
  const { qty, unit } = parseMeasure(measure);
  if (unit) return qty * UNITS[unit];
  // "2" with no unit: use the food's first piece-like portion (1 medium, 1 clove, 1 large)
  const piece = food.portions.find((p) => /^(1 |one )/.test(p.label) && !/cup|tbsp|tsp|oz/.test(p.label)) ?? food.portions[0];
  return piece ? qty * piece.grams : null;
}

const KEYS: NutrientKey[] = ["kcal", "protein", "fat", "carbs", "fiber", "sugar", "satFat", "sodium"];

/** An unmatched ingredient that is calorie-dense would make the estimate badly wrong, so the recipe gets no label. */
const DENSE = /\b(oil|butter|margarine|lard|ghee|sugar|flour|cream|cheese|nuts?|chocolate|syrup|honey|mayonnaise|pastry|dough|coconut milk|condensed milk|peanut|tahini|sesame paste|shortening|suet|dripping)\b/;

export function estimateRecipe(r: Recipe, foods: Food[], servings = 4): Recipe["nutrition"] {
  const total: Nutrients = {};
  let matched = 0;
  for (const ing of r.ingredients) {
    if (NEGLIGIBLE.test(norm(ing.name))) { matched++; continue; }
    const f = matchFood(ing.name, foods);
    if (!f) { if (DENSE.test(norm(ing.name))) return null; continue; }
    const g = gramsFor(ing.measure, f);
    if (g == null || g > 5000) continue;
    matched++;
    for (const k of KEYS) { const v = f.per100g[k]; if (v != null) total[k] = (total[k] ?? 0) + (v * g) / 100; }
  }
  const of = r.ingredients.length;
  if (!of || matched / of < 0.7 || !total.kcal) return null;
  const perServing: Nutrients = {};
  for (const k of KEYS) if (total[k] != null) perServing[k] = Math.round(((total[k] as number) / servings) * 10) / 10;
  return { perServing, servings, matched, of };
}
