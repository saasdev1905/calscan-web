import type { FastifyInstance, FastifyReply } from "fastify";
import { DiaryStore, type DiaryFile } from "../lib/diary.js";
import { addDays, coachAdvice, mondayOf, weeklyReport, type WeekReport } from "../lib/insights.js";
import type { Mailer } from "../lib/mail.js";
import { UserStore } from "../lib/users.js";
import { currentUserOf } from "./billing.js";

/**
 * Diary (free with an account; the browser mirrors it):
 *   GET  /v1/diary?from&to              PUT /v1/diary/:day {entries, target, weight}
 *   GET  /v1/diary/settings             PUT /v1/diary/settings {sex, goal, floor, coachEmail, unit}
 * Weekly Report (subscription or one-off report credit; a generated week is free to re-open):
 *   GET  /v1/report/status  GET /v1/report/weeks  GET /v1/report/:weekStart  POST /v1/report/:weekStart/email
 * Adaptive Coach (subscription):
 *   GET  /v1/coach   POST /v1/coach/apply {target}
 */
export async function insightRoutes(app: FastifyInstance, opts: { users: UserStore; diary: DiaryStore; mailer: Mailer; siteOrigin: string }) {
  const { users, diary, mailer } = opts;
  const noStore = (reply: FastifyReply) => reply.header("cache-control", "no-store");
  const signed = (req: Parameters<typeof currentUserOf>[1], reply: FastifyReply) => { const u = currentUserOf(users, req); if (!u) reply.code(401).send({ error: "sign_in" }); return u; };
  const today = () => new Date().toISOString().slice(0, 10);

  // ---------- diary ----------
  app.get("/v1/diary", async (req, reply) => {
    noStore(reply); const u = signed(req, reply); if (!u) return;
    const q = req.query as { from?: string; to?: string };
    const to = DiaryStore.isDay(q.to ?? "") ? q.to! : today(), from = DiaryStore.isDay(q.from ?? "") ? q.from! : addDays(to, -34);
    return { data: Object.fromEntries(diary.range(u.id, from, to)) };
  });
  app.put("/v1/diary/:day", async (req, reply) => {
    noStore(reply); const u = signed(req, reply); if (!u) return;
    const { day } = req.params as { day: string };
    if (!DiaryStore.isDay(day) || day > addDays(today(), 1)) return reply.code(400).send({ error: "bad_day" });
    const d = DiaryStore.cleanDay(req.body);
    if (!d) return reply.code(400).send({ error: "bad_day" });
    const f = diary.read(u.id);
    f.days[day] = d; diary.write(u.id, f);
    return { ok: true };
  });
  app.get("/v1/diary/settings", async (req, reply) => { noStore(reply); const u = signed(req, reply); if (!u) return; return { data: diary.read(u.id).settings }; });
  app.put("/v1/diary/settings", async (req, reply) => {
    noStore(reply); const u = signed(req, reply); if (!u) return;
    const b = (req.body ?? {}) as DiaryFile["settings"];
    const f = diary.read(u.id);
    const s = f.settings;
    if (b.sex === "f" || b.sex === "m") s.sex = b.sex;
    if (b.goal === "lose" || b.goal === "maintain" || b.goal === "gain") s.goal = b.goal;
    if (b.floor != null) { const n = Number(b.floor); if (n >= 1000 && n <= 3000) s.floor = Math.round(n); }
    if (typeof b.coachEmail === "string") s.coachEmail = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(b.coachEmail) ? b.coachEmail.slice(0, 120) : "";
    if (b.unit === "kg" || b.unit === "lb") s.unit = b.unit;
    diary.write(u.id, f);
    return { data: s };
  });

  // ---------- weekly report ----------
  const reportsOf = (uid: string) => { const f = diary.read(uid); return (f as DiaryFile & { reports?: Record<string, WeekReport> }).reports ?? {}; };
  const saveReport = (uid: string, r: WeekReport) => { const f = diary.read(uid) as DiaryFile & { reports?: Record<string, WeekReport> }; f.reports = { ...(f.reports ?? {}), [r.weekStart]: r }; diary.write(uid, f); };

  app.get("/v1/report/status", async (req, reply) => {
    noStore(reply);
    const u = currentUserOf(users, req);
    if (!u) return { signedIn: false, allowed: false, credits: 0, subscribed: false };
    const e = users.entitlements(u).products.report;
    const f = diary.read(u.id);
    const logged = Object.values(f.days).filter((d) => d.entries.length > 0).length;
    return { signedIn: true, allowed: e.active || e.credits > 0, subscribed: e.active, credits: e.credits, loggedDays: logged, generated: Object.keys(reportsOf(u.id)).length, coachEmail: f.settings.coachEmail ?? "" };
  });
  app.get("/v1/report/weeks", async (req, reply) => {
    noStore(reply); const u = signed(req, reply); if (!u) return;
    const f = diary.read(u.id); const gen = reportsOf(u.id);
    const weeks = new Set<string>();
    for (const [k, d] of Object.entries(f.days)) if (d.entries.length > 0 || d.weight != null) weeks.add(mondayOf(k));
    for (const k of Object.keys(gen)) weeks.add(k);
    const list = [...weeks].sort().reverse().map((w) => ({ weekStart: w, weekEnd: addDays(w, 6), generated: !!gen[w], loggedDays: Object.entries(f.days).filter(([k, d]) => k >= w && k <= addDays(w, 6) && d.entries.length > 0).length }));
    return { data: list };
  });
  app.get("/v1/report/:weekStart", async (req, reply) => {
    noStore(reply); const u = signed(req, reply); if (!u) return;
    const { weekStart } = req.params as { weekStart: string };
    if (!DiaryStore.isDay(weekStart) || mondayOf(weekStart) !== weekStart) return reply.code(400).send({ error: "bad_week" });
    const gen = reportsOf(u.id);
    const current = weekStart >= mondayOf(today());
    // a week is paid for once: past weeks come back as stored, the current week is re-computed free after the first open
    if (gen[weekStart]) { if (!current) return { data: gen[weekStart], cached: true }; const r = weeklyReport(diary.read(u.id), weekStart); saveReport(u.id, r); return { data: r, cached: true }; }
    if (!users.spendCredit(u, "report")) { const e = users.entitlements(u).products.report; return reply.code(402).send({ error: e.active ? "quota_spent" : "no_credits", product: "report" }); }
    users.flush();
    const r = weeklyReport(diary.read(u.id), weekStart);
    saveReport(u.id, r);
    return { data: r, cached: false };
  });
  app.post("/v1/report/:weekStart/email", async (req, reply) => {
    noStore(reply); const u = signed(req, reply); if (!u) return;
    const { weekStart } = req.params as { weekStart: string };
    const r = reportsOf(u.id)[weekStart] ?? (users.entitlements(u).products.report.active ? weeklyReport(diary.read(u.id), weekStart) : null);
    if (!r) return reply.code(402).send({ error: "no_report" });
    const to = [u.email]; const cc = diary.read(u.id).settings.coachEmail; if (cc) to.push(cc);
    const { subject, text, html } = reportMail(r, opts.siteOrigin, u.email);
    const ok = (await Promise.all(to.map((t) => mailer.send(t, subject, text, html)))).every(Boolean);
    return { ok, to: to.length };
  });

  // ---------- adaptive coach ----------
  app.get("/v1/coach", async (req, reply) => {
    noStore(reply);
    const u = currentUserOf(users, req);
    if (!u) return { signedIn: false, allowed: false };
    const e = users.entitlements(u).products.coach;
    const f = diary.read(u.id);
    const t = today();
    const currentTarget = f.days[t]?.target ?? Object.entries(f.days).sort(([a], [b]) => b.localeCompare(a))[0]?.[1].target ?? 2000;
    const settings = { sex: f.settings.sex ?? "m", goal: f.settings.goal ?? "maintain", floor: f.settings.floor };
    if (!e.active) return { signedIn: true, allowed: false, settings, currentTarget };
    const advice = coachAdvice(f, settings, t, currentTarget);
    const history = ((f as DiaryFile & { coach?: { day: string; from: number; to: number }[] }).coach ?? []).slice(-12);
    return { signedIn: true, allowed: true, settings, currentTarget, advice, history };
  });
  app.post("/v1/coach/apply", async (req, reply) => {
    noStore(reply); const u = signed(req, reply); if (!u) return;
    if (!users.entitlements(u).products.coach.active) return reply.code(402).send({ error: "subscribe", product: "coach" });
    const target = Math.round(Number((req.body as { target?: number })?.target));
    if (!(target >= 1000 && target <= 6000)) return reply.code(400).send({ error: "bad_target" });
    const f = diary.read(u.id) as DiaryFile & { coach?: { day: string; from: number; to: number }[] };
    const t = today();
    const from = f.days[t]?.target ?? 2000;
    f.days[t] = f.days[t] ?? { entries: [], target, weight: null, updatedAt: Date.now() };
    f.days[t].target = target;
    f.coach = [...(f.coach ?? []), { day: t, from, to: target }].slice(-52);
    diary.write(u.id, f);
    return { ok: true, target };
  });

  /** Every Monday morning (UTC), email last week's report to every active Weekly Report subscriber. */
  const tick = async () => {
    const now = new Date();
    if (now.getUTCDay() !== 1 || now.getUTCHours() !== 7) return;
    const weekStart = addDays(mondayOf(now.toISOString().slice(0, 10)), -7);
    for (const u of users.all()) {
      try {
        if (!users.entitlements(u).products.report.active) continue;
        if (reportsOf(u.id)[weekStart]) continue; // already sent/generated
        const f = diary.read(u.id);
        const r = weeklyReport(f, weekStart);
        if (r.loggedDays === 0 && r.weight.first == null) continue;
        saveReport(u.id, r);
        const to = [u.email]; if (f.settings.coachEmail) to.push(f.settings.coachEmail);
        const { subject, text, html } = reportMail(r, opts.siteOrigin, u.email);
        for (const t of to) await mailer.send(t, subject, text, html);
      } catch (e) { app.log.warn({ uid: u.id, err: String(e) }, "weekly report mail failed"); }
    }
  };
  const timer = setInterval(() => tick().catch(() => {}), 50 * 60_000); timer.unref();
}

export function reportMail(r: WeekReport, origin: string, forEmail: string) {
  const pct = r.days.length ? Math.round((r.adherence.onTarget / Math.max(1, r.loggedDays)) * 100) : 0;
  const subject = `Your week of eating: ${r.weekStart} to ${r.weekEnd} · ${r.avg.kcal} kcal/day`;
  const rows = r.days.map((d) => `${d.day}  ${d.kcal} kcal  P${d.protein} F${d.fat} C${d.carbs}${d.weight != null ? `  ${d.weight} kg` : ""}${d.onTarget ? "  ✓" : ""}`).join("\n");
  const text = `CalScan Weekly Report for ${forEmail}\n${r.weekStart} – ${r.weekEnd}\n\nAverage: ${r.avg.kcal} kcal, ${r.avg.protein} g protein, ${r.avg.fat} g fat, ${r.avg.carbs} g carbs (target ${r.target})\nOn target ${r.adherence.onTarget} of ${r.loggedDays} logged days (${pct}%)\n${r.weight.trend != null ? `Trend weight ${r.weight.trend} kg${r.weight.change != null ? `, ${r.weight.change > 0 ? "+" : ""}${r.weight.change} kg this week` : ""}\n` : ""}\n${rows}\n\n${r.notes.join("\n")}\n\nOpen the full report: ${origin}/report?week=${r.weekStart}`;
  const tr = r.days.map((d) => `<tr><td>${d.day}</td><td align="right">${d.kcal}</td><td align="right">${d.protein}</td><td align="right">${d.fat}</td><td align="right">${d.carbs}</td><td align="right">${d.weight ?? ""}</td><td>${d.onTarget ? "✓" : ""}</td></tr>`).join("");
  const html = `<div style="font:15px/1.6 -apple-system,Segoe UI,Helvetica,Arial,sans-serif;color:#111;max-width:600px"><p style="color:#666;font-size:13px">CalScan Weekly Report · ${forEmail}</p><h2 style="margin:0 0 6px">${r.weekStart} – ${r.weekEnd}</h2><p><b>${r.avg.kcal} kcal/day</b> · ${r.avg.protein} g protein · ${r.avg.fat} g fat · ${r.avg.carbs} g carbs · target ${r.target}<br>On target ${r.adherence.onTarget} of ${r.loggedDays} logged days (${pct}%)${r.weight.trend != null ? `<br>Trend weight <b>${r.weight.trend} kg</b>${r.weight.change != null ? ` (${r.weight.change > 0 ? "+" : ""}${r.weight.change} kg this week)` : ""}` : ""}</p><table cellpadding="6" style="border-collapse:collapse;font-size:13px;width:100%"><tr style="background:#eef3ee"><th align="left">Day</th><th>kcal</th><th>P</th><th>F</th><th>C</th><th>kg</th><th></th></tr>${tr}</table><ul>${r.notes.map((n) => `<li>${n}</li>`).join("")}</ul><p><a href="${origin}/report?week=${r.weekStart}" style="display:inline-block;background:#012C1C;color:#D0DF43;text-decoration:none;padding:12px 20px;border-radius:10px;font-weight:600">Open the full report</a></p></div>`;
  return { subject, text, html };
}
