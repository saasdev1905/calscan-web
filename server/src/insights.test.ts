import { test } from "node:test";
import assert from "node:assert/strict";
import { addDays, coachAdvice, mondayOf, trendWeight, weeklyReport } from "./lib/insights.js";
import type { DiaryFile } from "./lib/diary.js";

const entry = (kcal: number) => ({ slug: "x", name: "Food", grams: 100, kcal, protein: kcal * 0.25 / 4, fat: kcal * 0.3 / 9, carbs: kcal * 0.45 / 4, t: 1 });
const file = (from: string, days: number, kcal: (i: number) => number, weight: (i: number) => number | null, target = 2000): DiaryFile => {
  const f: DiaryFile = { days: {}, settings: {} };
  for (let i = 0; i < days; i++) f.days[addDays(from, i)] = { entries: [entry(kcal(i))], target, weight: weight(i), updatedAt: 1 };
  return f;
};

test("dates: monday of week, add days", () => {
  assert.equal(mondayOf("2026-12-04"), "2026-11-30"); // Friday -> Monday
  assert.equal(mondayOf("2026-11-30"), "2026-11-30");
  assert.equal(addDays("2026-12-31", 1), "2027-01-01");
});

test("trend weight smooths noise", () => {
  const t = trendWeight([{ day: "a", weight: 80 }, { day: "b", weight: 81.5 }, { day: "c", weight: 79.8 }, { day: "d", weight: 80.2 }]);
  assert.ok(t! > 79.9 && t! < 80.6, String(t));
});

test("weekly report: averages, adherence, weight change, notes, previous week comparison", () => {
  const f = file("2026-11-23", 14, (i) => (i < 7 ? 2000 : 2300), (i) => 80 - i * 0.1);
  const r = weeklyReport(f, "2026-11-30");
  assert.equal(r.loggedDays, 7);
  assert.equal(r.avg.kcal, 2300);
  assert.equal(r.adherence.over, 7);
  assert.equal(r.weight.change, -0.6);
  assert.equal(r.vsPrevious.kcal, 300);
  assert.ok(r.notes.some((n) => n.includes("over target")));
  assert.equal(r.topFoods[0].times, 7);
});

test("coach: not ready without data; with data estimates expenditure and caps the step", () => {
  const empty: DiaryFile = { days: {}, settings: {} };
  assert.equal(coachAdvice(empty, { sex: "m", goal: "lose" }, "2026-12-04", 2000).ready, false);
  // 21 days at 2200 kcal, weight falling 0.1 kg/day (~0.7 kg/week) => expenditure ≈ 2200 + 770 ≈ 2970
  const f = file("2026-11-14", 21, () => 2200, (i) => 85 - i * 0.1);
  const a = coachAdvice(f, { sex: "m", goal: "lose" }, "2026-12-04", 2200);
  assert.equal(a.ready, true);
  assert.ok(a.expenditure! > 2800 && a.expenditure! < 3100, String(a.expenditure));
  assert.ok(a.weeklyChange! < -0.5);
  assert.equal(a.suggestedTarget, 2350, "lose 0.5 kg/wk from ~2970 = ~2420, capped to +150 from 2200");
  const m = coachAdvice(f, { sex: "f", goal: "lose", floor: 2500 }, "2026-12-04", 2200);
  assert.equal(m.suggestedTarget, 2500, "floor wins");
});
