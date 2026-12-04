import type { DiaryDay, DiaryFile } from "./diary.js";

/**
 * Weekly Report and Adaptive Coach arithmetic. Pure functions over diary days.
 * No model calls: the value is in the person's own numbers, read carefully.
 */

export interface WeekReport {
  weekStart: string; weekEnd: string; generatedAt: number;
  loggedDays: number; target: number;
  avg: { kcal: number; protein: number; fat: number; carbs: number };
  days: { day: string; kcal: number; protein: number; fat: number; carbs: number; target: number; weight: number | null; onTarget: boolean }[];
  adherence: { onTarget: number; over: number; under: number };
  weight: { first: number | null; last: number | null; change: number | null; trend: number | null };
  topFoods: { name: string; slug: string; times: number; kcal: number }[];
  swings: { day: string; kcal: number; diff: number }[];
  vsPrevious: { kcal: number | null; protein: number | null; weight: number | null };
  notes: string[];
}

export const addDays = (day: string, n: number) => { const d = new Date(day + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
/** Monday of the week containing `day`. */
export const mondayOf = (day: string) => { const d = new Date(day + "T00:00:00Z"); const wd = (d.getUTCDay() + 6) % 7; return addDays(day, -wd); };

const sum = (d: DiaryDay) => d.entries.reduce((a, e) => ({ kcal: a.kcal + e.kcal, protein: a.protein + e.protein, fat: a.fat + e.fat, carbs: a.carbs + e.carbs }), { kcal: 0, protein: 0, fat: 0, carbs: 0 });
const r0 = (n: number) => Math.round(n);
const r1 = (n: number) => Math.round(n * 10) / 10;

/** Exponentially weighted trend weight (noise-free), like the apps that do this well. */
export function trendWeight(points: { day: string; weight: number }[], alpha = 0.3): number | null {
  if (!points.length) return null;
  let t = points[0].weight;
  for (const p of points.slice(1)) t = t + alpha * (p.weight - t);
  return r1(t);
}

export function weeklyReport(file: DiaryFile, weekStart: string): WeekReport {
  const weekEnd = addDays(weekStart, 6);
  const pick = (from: string, to: string) => Object.entries(file.days).filter(([k, d]) => k >= from && k <= to && (d.entries.length > 0 || d.weight != null)).sort(([a], [b]) => a.localeCompare(b));
  const week = pick(weekStart, weekEnd), prev = pick(addDays(weekStart, -7), addDays(weekStart, -1));
  const logged = week.filter(([, d]) => d.entries.length > 0);
  const avgOf = (rows: [string, DiaryDay][]) => { const n = rows.length || 1; const t = rows.reduce((a, [, d]) => { const s = sum(d); return { kcal: a.kcal + s.kcal, protein: a.protein + s.protein, fat: a.fat + s.fat, carbs: a.carbs + s.carbs }; }, { kcal: 0, protein: 0, fat: 0, carbs: 0 }); return { kcal: r0(t.kcal / n), protein: r0(t.protein / n), fat: r0(t.fat / n), carbs: r0(t.carbs / n) }; };
  const avg = avgOf(logged), prevAvg = prev.filter(([, d]) => d.entries.length > 0);
  const target = logged.length ? r0(logged.reduce((a, [, d]) => a + d.target, 0) / logged.length) : (week[0]?.[1].target ?? 2000);
  const days = week.map(([day, d]) => { const s = sum(d); return { day, kcal: r0(s.kcal), protein: r0(s.protein), fat: r0(s.fat), carbs: r0(s.carbs), target: d.target, weight: d.weight ?? null, onTarget: d.entries.length > 0 && Math.abs(s.kcal - d.target) <= d.target * 0.1 }; });
  const adherence = { onTarget: days.filter((d) => d.onTarget).length, over: days.filter((d) => d.kcal > d.target * 1.1).length, under: days.filter((d) => d.kcal > 0 && d.kcal < d.target * 0.9).length };
  const weights = week.filter(([, d]) => d.weight != null).map(([day, d]) => ({ day, weight: d.weight! }));
  const allWeights = Object.entries(file.days).filter(([k, d]) => k <= weekEnd && d.weight != null).sort(([a], [b]) => a.localeCompare(b)).map(([day, d]) => ({ day, weight: d.weight! }));
  const trend = trendWeight(allWeights.slice(-28));
  const prevWeights = prev.filter(([, d]) => d.weight != null).map(([, d]) => d.weight!);
  const foods = new Map<string, { name: string; slug: string; times: number; kcal: number }>();
  for (const [, d] of logged) for (const e of d.entries) { const k = (e.slug || e.name).toLowerCase(); const f = foods.get(k) ?? { name: e.name, slug: e.slug, times: 0, kcal: 0 }; f.times++; f.kcal += e.kcal; foods.set(k, f); }
  const topFoods = [...foods.values()].sort((a, b) => b.kcal - a.kcal).slice(0, 8).map((f) => ({ ...f, kcal: r0(f.kcal) }));
  const swings = days.filter((d) => d.kcal > 0).map((d) => ({ day: d.day, kcal: d.kcal, diff: d.kcal - d.target })).sort((a, b) => Math.abs(b.diff) - Math.abs(a.diff)).slice(0, 3);
  const notes: string[] = [];
  if (logged.length < 4) notes.push(`Only ${logged.length} day${logged.length === 1 ? "" : "s"} logged; averages are rough. Four or more days make the picture reliable.`);
  if (logged.length >= 4 && avg.kcal > target * 1.1) notes.push(`You averaged ${avg.kcal - target} kcal a day over target. Over a week that is about ${r1(((avg.kcal - target) * 7) / 7700)} kg of stored energy.`);
  if (logged.length >= 4 && avg.kcal < target * 0.85) notes.push(`You averaged ${target - avg.kcal} kcal a day under target; if that was not the plan, under-logging is the usual cause.`);
  if (avg.protein && target && avg.protein < (target * 0.2) / 4) notes.push(`Protein averaged ${avg.protein} g a day, below 20 % of calories. A protein-forward breakfast is the easiest fix.`);
  if (weights.length >= 2 && trend != null) notes.push(`Trend weight ${trend} kg (noise-filtered). Day-to-day scale moves of 0.5–1.5 kg are water, not fat.`);
  if (topFoods[0] && logged.length) notes.push(`${topFoods[0].name} was your biggest calorie source this week: ${topFoods[0].kcal} kcal over ${topFoods[0].times} entr${topFoods[0].times === 1 ? "y" : "ies"}.`);
  return {
    weekStart, weekEnd, generatedAt: Date.now(), loggedDays: logged.length, target, avg, days, adherence,
    weight: { first: weights[0]?.weight ?? null, last: weights.at(-1)?.weight ?? null, change: weights.length >= 2 ? r1(weights.at(-1)!.weight - weights[0].weight) : null, trend },
    topFoods, swings,
    vsPrevious: { kcal: prevAvg.length ? avg.kcal - avgOf(prevAvg).kcal : null, protein: prevAvg.length ? avg.protein - avgOf(prevAvg).protein : null, weight: prevWeights.length && weights.length ? r1(weights.at(-1)!.weight - prevWeights.at(-1)!) : null },
    notes,
  };
}

// ---------- adaptive coach ----------
export interface CoachSettings { sex: "f" | "m"; goal: "lose" | "maintain" | "gain"; floor?: number }
export interface CoachAdvice {
  ready: boolean; reason?: string;
  window: { from: string; to: string; loggedDays: number; weighIns: number };
  avgIntake: number | null; weightStart: number | null; weightEnd: number | null; weeklyChange: number | null;
  expenditure: number | null;           // estimated kcal/day the body actually used
  goalRate: number;                      // kg/week, negative = loss
  currentTarget: number; suggestedTarget: number | null; delta: number | null; floor: number;
  explanation: string[];
}

/**
 * Energy balance, honestly: expenditure ≈ average intake − (weight change × 7700 kcal/kg) / days.
 * Needs 10 logged days and 3 weigh-ins over the last 21 days. Moves the target
 * by at most 150 kcal per adjustment, never below the floor.
 */
export function coachAdvice(file: DiaryFile, settings: CoachSettings, today: string, currentTarget: number): CoachAdvice {
  const from = addDays(today, -20), to = today;
  const rows = Object.entries(file.days).filter(([k]) => k >= from && k <= to).sort(([a], [b]) => a.localeCompare(b));
  const logged = rows.filter(([, d]) => d.entries.length > 0);
  const weights = rows.filter(([, d]) => d.weight != null).map(([day, d]) => ({ day, weight: d.weight! }));
  const floor = settings.floor ?? (settings.sex === "f" ? 1200 : 1500);
  const goalRate = settings.goal === "lose" ? -0.5 : settings.goal === "gain" ? 0.25 : 0;
  const base = { window: { from, to, loggedDays: logged.length, weighIns: weights.length }, goalRate, currentTarget, floor };
  if (logged.length < 10 || weights.length < 3) {
    return { ready: false, reason: `Needs 10 logged days and 3 weigh-ins in the last three weeks (you have ${logged.length} and ${weights.length}).`, ...base, avgIntake: null, weightStart: null, weightEnd: null, weeklyChange: null, expenditure: null, suggestedTarget: null, delta: null, explanation: [] };
  }
  const avgIntake = r0(logged.reduce((a, [, d]) => a + sum(d).kcal, 0) / logged.length);
  // least-squares line through the weigh-ins: unbiased slope, immune to single-day water swings
  const t0 = Date.parse(weights[0].day);
  const xs = weights.map((w) => (Date.parse(w.day) - t0) / 86_400_000), ys = weights.map((w) => w.weight);
  const mx = xs.reduce((a, b) => a + b, 0) / xs.length, my = ys.reduce((a, b) => a + b, 0) / ys.length;
  const slope = xs.reduce((a, x, i) => a + (x - mx) * (ys[i] - my), 0) / Math.max(1e-9, xs.reduce((a, x) => a + (x - mx) ** 2, 0)); // kg/day
  const spanDays = Math.max(7, xs[xs.length - 1]);
  const wStart = r1(my - slope * mx), wEnd = r1(my + slope * (spanDays - mx));
  const weeklyChange = r1(slope * 7);
  const expenditure = r0(avgIntake - slope * 7700);
  let suggested = r0(expenditure + (goalRate * 7700) / 7);
  const explanation: string[] = [];
  explanation.push(`Over ${logged.length} logged days you averaged ${avgIntake} kcal; trend weight went ${wStart} → ${wEnd} kg (${weeklyChange > 0 ? "+" : ""}${weeklyChange} kg/week).`);
  explanation.push(`That means your body used about ${expenditure} kcal a day, which beats any formula because it is measured on you.`);
  explanation.push(settings.goal === "maintain" ? "Goal: maintain, so the target equals expenditure." : `Goal: ${settings.goal === "lose" ? "lose 0.5 kg/week" : "gain 0.25 kg/week"} → ${goalRate < 0 ? "a deficit" : "a surplus"} of ${Math.abs(r0((goalRate * 7700) / 7))} kcal a day.`);
  const maxStep = 150;
  if (Math.abs(suggested - currentTarget) > maxStep) { suggested = currentTarget + Math.sign(suggested - currentTarget) * maxStep; explanation.push(`Changes are capped at ${maxStep} kcal per adjustment, so this week moves part of the way.`); }
  if (suggested < floor) { suggested = floor; explanation.push(`Held at the ${floor} kcal floor. Going lower is where diets fail.`); }
  suggested = Math.round(suggested / 10) * 10;
  const delta = suggested - currentTarget;
  if (Math.abs(delta) < 40) explanation.push("Within 40 kcal of your current target: keep it as it is.");
  return { ready: true, ...base, avgIntake, weightStart: wStart, weightEnd: wEnd, weeklyChange, expenditure, suggestedTarget: suggested, delta, explanation };
}
