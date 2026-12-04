import type { Metadata } from "next";
import { foodEmoji } from "@/lib/emoji";
import Link from "next/link";
import { Search } from "@/components/Search";
import { AppBand, Faq, FoodRows, ProBand, PremiumStrip } from "@/components/Blocks";
import { getFoods, getRecipes, getSectors, getTrending, soft } from "@/lib/api";
import { faqNode, JsonLd, pageGraph } from "@/lib/seo";

export const metadata: Metadata = {
  title: "CalScan: Calories, nutrition facts and AI meal scanning",
  description: "Look up calories and nutrition facts for any food, product, restaurant meal or recipe. Free calculators, a food diary, and Pro photo scanning that reads your plate.",
  alternates: { canonical: "/" },
};
export const revalidate = 300;

const FAQ: [string, string][] = [
  ["Where does CalScan's nutrition data come from?", "Whole foods come from USDA FoodData Central (laboratory-analysed Foundation and SR Legacy records). Packaged products come from Open Food Facts, and only when the record has a photo, a full nutrition table and recent edits. Restaurant items come from the chains' own published nutrition documents. Every page names its source."],
  ["Is CalScan free?", "Reading any food, product, recipe or restaurant page and using the calculators is free, with no account. Photo scanning, the meal planner, adaptive coaching, recipe analysis beyond the free daily limit, and weekly reports are Pro products, each sold separately by the week or month, plus one-off scan credits."],
  ["How accurate is photo calorie scanning?", "It is an estimate: the model recognises the foods and judges portions from the photo, then looks each food up in the same USDA database you see on this site. Treat it as a fast first number you can correct, not a laboratory measurement."],
  ["Does the site work with the CalScan apps?", "Yes. The iPhone and Android apps read the same database and the same account, so a Pro subscription bought here works in the apps and the other way round."],
];

export default async function Home() {
  const [t, all, s, r] = await Promise.all([soft(getTrending()), soft(getFoods()), soft(getSectors()), soft(getRecipes())]);
  const trending = t?.data ?? [], foods = all?.data ?? [], sectors = s?.data ?? [], recipes = (r?.data ?? []).filter((x) => x.nutrition).slice(0, 6);
  const hiPro = [...foods].filter((f) => f.protein != null && f.kcal).sort((a, b) => (b.protein! / b.kcal!) - (a.protein! / a.kcal!)).slice(0, 6);
  const lowCal = [...foods].filter((f) => f.kcal != null).sort((a, b) => a.kcal! - b.kcal!).slice(0, 6);
  return (
    <>
      <JsonLd data={pageGraph({ path: "/", title: "CalScan", description: metadata.description as string, extra: [faqNode("/", FAQ)] })} />
      <section className="hero gutter"><div className="wrap hgrid">
        <div>
          <div className="eyebrow">calories_and_nutrition_for_everything_you_eat</div>
          <h1>Know what&apos;s on <em>your plate</em>.</h1>
          <p className="lead">Calories, macros and the full nutrition label for {foods.length >= 150 ? `${foods.length.toLocaleString("en-US")} whole foods` : "whole foods"}, packaged products, restaurant menus and recipes. Scan a photo and let Pro do the counting.</p>
          <Search placeholder="search any food: banana, chicken breast, oatmeal" />
          <div className="chips">{trending.slice(0, 8).map((f) => <Link key={f.slug} href={`/calories/${f.slug}`}>{f.name} · {f.kcal != null ? Math.round(f.kcal) : "—"} kcal</Link>)}</div>
        </div>
        <div className="hcard">
          <div className="eyebrow">most_searched</div>
          {trending.slice(0, 6).map((f) => (
            <Link key={f.slug} className="hrow" href={`/calories/${f.slug}`}>
              {f.image ? <img src={f.image} alt="" width={40} height={40} /> : <span className="glyph emo">{foodEmoji(f.slug, f.sector)}</span>}
              <span><b>{f.name}</b><small>{f.protein != null ? `${f.protein.toFixed(1)} g protein per 100 g` : "per 100 g"}</small></span>
              <span className="k">{f.kcal != null ? Math.round(f.kcal) : "—"}</span>
            </Link>
          ))}
          <Link className="btn gold" href="/scan" style={{ justifyContent: "center" }}>Scan a meal photo →</Link>
        </div>
      </div></section>

      <section className="blk gutter" style={{ paddingTop: 0 }}><div className="wrap"><PremiumStrip /></div></section>
      <section className="blk gutter" style={{ paddingTop: 0 }}><div className="wrap">
        <div className="shead"><div><div className="eyebrow">food_groups</div><h2>Browse by food group</h2></div><Link className="meta" href="/sectors">All groups →</Link></div>
        <div className="sectors">{sectors.filter((x) => (x.count ?? 0) > 0).slice(0, 8).map((x) => <Link key={x.id} className="sector" href={`/sectors/${x.id}`}><b>{x.name}</b><p>{x.blurb}</p><small>{x.count ?? 0} foods →</small></Link>)}</div>
      </div></section>

      <section className="blk gutter" style={{ paddingTop: 0 }}><div className="wrap two">
        <div><div className="shead"><div><div className="eyebrow">most_protein_per_calorie</div><h2>High-protein foods</h2></div><Link className="meta" href="/calories?goal=high-protein">See all →</Link></div><FoodRows foods={hiPro} /></div>
        <div><div className="shead"><div><div className="eyebrow">fewest_calories_per_100g</div><h2>Lowest-calorie foods</h2></div><Link className="meta" href="/calories?goal=low-calorie">See all →</Link></div><FoodRows foods={lowCal} /></div>
      </div></section>


      {recipes.length > 0 && (
        <section className="blk gutter" style={{ paddingTop: 0 }}><div className="wrap">
          <div className="shead"><div><div className="eyebrow">recipes_with_nutrition</div><h2>Recipes with nutrition per serving</h2></div><Link className="meta" href="/recipes">All recipes →</Link></div>
          <div className="rgrid">{recipes.map((x) => (
            <Link key={x.slug} className="rcard" href={`/recipes/${x.slug}`}>{x.image ? <img src={x.image} alt="" loading="lazy" /> : <div className="ph">{x.name[0]}</div>}<div><b>{x.name}</b><small>{x.area} · {x.category}{x.nutrition ? ` · ${Math.round(x.nutrition.perServing.kcal ?? 0)} kcal/serving` : ""}</small></div></Link>
          ))}</div>
        </div></section>
      )}

      <section className="blk gutter" style={{ paddingTop: 0 }}><div className="wrap">
        <div className="shead"><div><div className="eyebrow">faq</div><h2>Questions people ask</h2></div></div>
        <Faq qa={FAQ} />
      </div></section>
      <AppBand />
    </>
  );
}
