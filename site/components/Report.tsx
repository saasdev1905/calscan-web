"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";

interface Status { signedIn: boolean; allowed: boolean; subscribed: boolean; credits: number; loggedDays?: number; generated?: number; coachEmail?: string }
interface Week { weekStart: string; weekEnd: string; generated: boolean; loggedDays: number }
interface Report {
  weekStart: string; weekEnd: string; loggedDays: number; target: number;
  avg: { kcal: number; protein: number; fat: number; carbs: number };
  days: { day: string; kcal: number; protein: number; fat: number; carbs: number; target: number; weight: number | null; onTarget: boolean }[];
  adherence: { onTarget: number; over: number; under: number };
  weight: { first: number | null; last: number | null; change: number | null; trend: number | null };
  topFoods: { name: string; slug: string; times: number; kcal: number }[];
  swings: { day: string; kcal: number; diff: number }[];
  vsPrevious: { kcal: number | null; protein: number | null; weight: number | null };
  notes: string[];
}
const api = (p: string, init?: RequestInit) => fetch(`/api/v1/report${p}`, { credentials: "include", cache: "no-store", headers: { "content-type": "application/json" }, ...init });
const DOW = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const sign = (n: number | null, unit = "") => (n == null ? "—" : `${n > 0 ? "+" : ""}${n}${unit}`);

export function Report({ initialWeek }: { initialWeek?: string }) {
  const [status, setStatus] = useState<Status | null>(null);
  const [weeks, setWeeks] = useState<Week[]>([]);
  const [report, setReport] = useState<Report | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [coachEmail, setCoachEmail] = useState("");

  const opened = useRef(false);
  const load = () => api("/status").then((r) => r.json()).then((s: Status) => { setStatus(s); setCoachEmail(s.coachEmail ?? ""); if (s.signedIn) api("/weeks").then((r) => (r.ok ? r.json() : { data: [] })).then((j) => { setWeeks(j.data ?? []); const w = initialWeek && /^\d{4}-\d{2}-\d{2}$/.test(initialWeek) ? initialWeek : j.data?.[0]?.weekStart; if (w && !opened.current) { opened.current = true; open(w); } }); }).catch(() => setStatus({ signedIn: false, allowed: false, subscribed: false, credits: 0 }));
  useEffect(() => { load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const open = async (week: string) => {
    setBusy(week); setMsg(null);
    const r = await api(`/${week}`);
    const j = await r.json();
    if (!r.ok) setMsg(j.error === "no_credits" ? "This week has not been generated yet and you have no report credit. Subscribe or buy a single report." : j.error === "quota_spent" ? "Report allowance used for this period." : "Could not open the report.");
    else { setReport(j.data); if (!j.cached) load(); }
    setBusy(null);
  };
  const email = async () => { if (!report) return; setBusy("email"); const r = await api(`/${report.weekStart}/email`, { method: "POST", body: "{}" }); const j = await r.json(); setMsg(r.ok ? `Sent to ${j.to} address${j.to === 1 ? "" : "es"}.` : "Could not send."); setBusy(null); };
  const saveCoach = async () => { await fetch("/api/v1/diary/settings", { method: "PUT", credentials: "include", headers: { "content-type": "application/json" }, body: JSON.stringify({ coachEmail }) }); setMsg(coachEmail ? `Reports will also go to ${coachEmail}.` : "Coach address removed."); };

  if (!status) return <div className="card" style={{ padding: 24, color: "var(--muted)" }}>Loading…</div>;
  if (!status.signedIn || (!status.allowed && !(status.generated ?? 0))) return (
    <div className="card" style={{ padding: 28, maxWidth: 640 }}>
      <div className="eyebrow" style={{ color: "#E2914D" }}>weekly_report · premium</div>
      <h2 style={{ margin: "8px 0 6px" }}>{status.signedIn ? "Weekly Report is not on your account yet" : "Sign in to see your reports"}</h2>
      <p style={{ margin: 0, color: "var(--muted)" }}>Every Monday: your averages, the days you hit target, your trend weight, your biggest calorie sources and what changed since last week. Emailed to you (and your coach, if you add one). $5 a week, $15 a month, or a single report for $2.99.</p>
      <div style={{ display: "flex", gap: 8, marginTop: 16, flexWrap: "wrap" }}><Link className="btn gold" href="/checkout?product=report&plan=monthly">Start monthly · $15</Link><Link className="btn pit" href="/checkout?product=report&credits=1">One report · $2.99</Link>{!status.signedIn && <Link className="btn ghost" href="/account">Sign in</Link>}</div>
    </div>
  );
  const r = report;
  const maxK = r ? Math.max(r.target * 1.2, ...r.days.map((d) => d.kcal)) : 1;
  return (
    <div className="plangrid">
      <aside className="card planprefs">
        <div className="eyebrow">weeks</div>
        {weeks.length === 0 && <p className="fine">Nothing logged yet. Use the <Link href="/diary" style={{ textDecoration: "underline" }}>diary</Link>, the scanner or the planner for a few days; weeks appear here.</p>}
        <div style={{ display: "grid", gap: 4 }}>{weeks.map((w) => <button key={w.weekStart} type="button" className="wkbtn" aria-pressed={r?.weekStart === w.weekStart} disabled={busy === w.weekStart} onClick={() => open(w.weekStart)}><b>{w.weekStart} → {w.weekEnd.slice(5)}</b><small>{w.loggedDays} day{w.loggedDays === 1 ? "" : "s"} logged{w.generated ? " · generated" : status.subscribed ? "" : " · 1 credit"}</small></button>)}</div>
        <div className="eyebrow" style={{ marginTop: 6 }}>send_to_coach</div>
        <label className="cf">Coach or dietitian email<input type="email" value={coachEmail} onChange={(e) => setCoachEmail(e.target.value)} placeholder="coach@example.com" /></label>
        <button type="button" className="btn ghost" onClick={saveCoach} style={{ justifyContent: "center" }}>Save address</button>
        {msg && <p className="fine" style={{ color: "var(--gold)" }}>{msg}</p>}
        <p className="fine">{status.subscribed ? "Subscribed: every Monday's report is generated and emailed automatically." : `${status.credits} report credit${status.credits === 1 ? "" : "s"} left.`}</p>
      </aside>
      <div>
        {!r ? <div className="card" style={{ padding: 28, color: "var(--muted)" }}>Pick a week.</div> : (
          <div className="card" style={{ padding: 24 }} id="report">
            <div className="planbar"><div><div className="eyebrow">weekly_report</div><h2 style={{ margin: "4px 0 0" }}>{r.weekStart} → {r.weekEnd}</h2></div><button type="button" className="btn ghost" onClick={email} disabled={busy === "email"}>Email it</button><button type="button" className="btn ghost" onClick={() => window.print()}>Print / PDF</button></div>
            <div className="hl" style={{ borderTop: 0, marginBottom: 16 }}>
              <div><small>Average calories</small><b>{r.avg.kcal}<span style={{ color: "var(--muted)", fontWeight: 500 }}> / {r.target}</span></b></div>
              <div><small>On target</small><b>{r.adherence.onTarget} of {r.loggedDays} days</b></div>
              <div><small>Protein / fat / carbs</small><b>{r.avg.protein} / {r.avg.fat} / {r.avg.carbs} g</b></div>
              <div><small>Trend weight</small><b>{r.weight.trend != null ? `${r.weight.trend} kg` : "—"}<span style={{ color: "var(--muted)", fontWeight: 500 }}>{r.weight.change != null ? ` (${sign(r.weight.change, " kg")})` : ""}</span></b></div>
            </div>
            <div className="bars">{r.days.map((d) => <div key={d.day} className="bar" title={`${d.day}: ${d.kcal} kcal`}><div className="barfill" style={{ height: `${(d.kcal / maxK) * 100}%`, background: d.onTarget ? "var(--gold)" : d.kcal > d.target * 1.1 ? "var(--down)" : "var(--raise-2)" }} /><div className="barline" style={{ bottom: `${(d.target / maxK) * 100}%` }} /><small>{DOW[(new Date(d.day + "T00:00:00Z").getUTCDay() + 6) % 7]}</small><span>{d.kcal || "—"}</span></div>)}</div>
            <div className="two" style={{ marginTop: 16 }}>
              <div><h4 className="panel-h" style={{ padding: "0 0 8px" }}>what_changed</h4>
                <div className="row"><span>Calories vs last week</span><span>{sign(r.vsPrevious.kcal, " kcal/day")}</span></div>
                <div className="row"><span>Protein vs last week</span><span>{sign(r.vsPrevious.protein, " g/day")}</span></div>
                <div className="row"><span>Weight vs last week</span><span>{sign(r.vsPrevious.weight, " kg")}</span></div>
                <div className="row"><span>Days over / under target</span><span>{r.adherence.over} / {r.adherence.under}</span></div>
                {r.swings.map((s) => <div key={s.day} className="row"><span>Biggest swing · {s.day}</span><span>{sign(s.diff, " kcal")}</span></div>)}
              </div>
              <div><h4 className="panel-h" style={{ padding: "0 0 8px" }}>top_calorie_sources</h4>
                {r.topFoods.map((f) => <div key={f.slug + f.name} className="row"><span>{f.slug ? <Link href={`/calories/${f.slug}`} style={{ color: "var(--fg)" }}>{f.name}</Link> : f.name} <small style={{ color: "var(--muted)" }}>×{f.times}</small></span><span>{f.kcal} kcal</span></div>)}
                {r.topFoods.length === 0 && <p className="fine">No foods logged this week.</p>}
              </div>
            </div>
            <div style={{ marginTop: 16 }}><h4 className="panel-h" style={{ padding: "0 0 8px" }}>notes</h4><ul className="ministeps" style={{ paddingLeft: 18 }}>{r.notes.map((n, i) => <li key={i}>{n}</li>)}</ul></div>
          </div>
        )}
      </div>
    </div>
  );
}
