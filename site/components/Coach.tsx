"use client";
import Link from "next/link";
import { useEffect, useState } from "react";

interface Advice { ready: boolean; reason?: string; window: { from: string; to: string; loggedDays: number; weighIns: number }; avgIntake: number | null; weightStart: number | null; weightEnd: number | null; weeklyChange: number | null; expenditure: number | null; goalRate: number; currentTarget: number; suggestedTarget: number | null; delta: number | null; floor: number; explanation: string[] }
interface State { signedIn: boolean; allowed: boolean; settings?: { sex: "f" | "m"; goal: "lose" | "maintain" | "gain"; floor?: number }; currentTarget?: number; advice?: Advice; history?: { day: string; from: number; to: number }[] }

export function Coach() {
  const [st, setSt] = useState<State | null>(null);
  const [sex, setSex] = useState<"f" | "m">("m"), [goal, setGoal] = useState<"lose" | "maintain" | "gain">("maintain"), [floor, setFloor] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const load = () => fetch("/api/v1/coach", { credentials: "include", cache: "no-store" }).then((r) => r.json()).then((s: State) => { setSt(s); if (s.settings) { setSex(s.settings.sex); setGoal(s.settings.goal); setFloor(s.settings.floor ? String(s.settings.floor) : ""); } }).catch(() => setSt({ signedIn: false, allowed: false }));
  useEffect(() => { load(); }, []);
  const save = async () => { await fetch("/api/v1/diary/settings", { method: "PUT", credentials: "include", headers: { "content-type": "application/json" }, body: JSON.stringify({ sex, goal, floor: floor ? Number(floor) : undefined }) }); setMsg("Saved."); load(); };
  const apply = async (target: number) => { const r = await fetch("/api/v1/coach/apply", { method: "POST", credentials: "include", headers: { "content-type": "application/json" }, body: JSON.stringify({ target }) }); if (r.ok) { setMsg(`Target set to ${target} kcal. The diary uses it from today.`); try { const j = JSON.parse(localStorage.getItem("cs.diary") ?? "{}"); localStorage.setItem("cs.diary", JSON.stringify({ ...j, target })); } catch {} load(); } };

  if (!st) return <div className="card" style={{ padding: 24, color: "var(--muted)" }}>Loading…</div>;
  if (!st.allowed) return (
    <div className="card" style={{ padding: 28, maxWidth: 640 }}>
      <div className="eyebrow" style={{ color: "#E2914D" }}>adaptive_coach · premium</div>
      <h2 style={{ margin: "8px 0 6px" }}>{st.signedIn ? "Adaptive Coach is not on your account yet" : "Sign in to use the Adaptive Coach"}</h2>
      <p style={{ margin: 0, color: "var(--muted)" }}>Calculators guess once. The coach reads your diary and weigh-ins every week, works out what your body actually burns, and moves your target in small, safe steps. $5 a week or $15 a month.</p>
      <div style={{ display: "flex", gap: 8, marginTop: 16, flexWrap: "wrap" }}><Link className="btn gold" href="/checkout?product=coach&plan=monthly">Start monthly · $15</Link><Link className="btn pit" href="/checkout?product=coach&plan=weekly">Weekly · $5</Link>{!st.signedIn && <Link className="btn ghost" href="/account">Sign in</Link>}</div>
    </div>
  );
  const a = st.advice!;
  return (
    <div className="plangrid">
      <aside className="card planprefs">
        <div className="eyebrow">your_goal</div>
        <label className="cf">Goal<select value={goal} onChange={(e) => setGoal(e.target.value as typeof goal)}><option value="lose">Lose fat (−0.5 kg/week)</option><option value="maintain">Maintain</option><option value="gain">Gain (+0.25 kg/week)</option></select></label>
        <label className="cf">Sex (for the calorie floor)<div className="seg2"><button type="button" aria-pressed={sex === "f"} onClick={() => setSex("f")}>Female</button><button type="button" aria-pressed={sex === "m"} onClick={() => setSex("m")}>Male</button></div></label>
        <label className="cf">Calorie floor (optional)<input type="number" min={1000} max={3000} step={50} value={floor} placeholder={sex === "f" ? "1200" : "1500"} onChange={(e) => setFloor(e.target.value)} /></label>
        <button type="button" className="btn gold" style={{ justifyContent: "center" }} onClick={save}>Save</button>
        {msg && <p className="fine" style={{ color: "var(--gold)" }}>{msg}</p>}
        <p className="fine">Current target: <b>{st.currentTarget} kcal</b>. Log food and weigh in on the <Link href="/diary" style={{ textDecoration: "underline" }}>diary</Link>; the coach checks the last three weeks.</p>
      </aside>
      <div style={{ display: "grid", gap: 14 }}>
        <div className="card" style={{ padding: 24 }}>
          <div className="eyebrow">this_week_s_read</div>
          {!a.ready ? <><h3 style={{ margin: "8px 0 6px" }}>Not enough data yet</h3><p style={{ margin: 0, color: "var(--muted)" }}>{a.reason}</p>
            <div className="hl" style={{ borderTop: 0, marginTop: 14 }}><div><small>Logged days (21-day window)</small><b>{a.window.loggedDays} / 10</b></div><div><small>Weigh-ins</small><b>{a.window.weighIns} / 3</b></div><div><small>Window</small><b>{a.window.from.slice(5)} → {a.window.to.slice(5)}</b></div><div><small>Floor</small><b>{a.floor} kcal</b></div></div></>
          : <>
            <h3 style={{ margin: "8px 0 10px" }}>{a.delta != null && Math.abs(a.delta) >= 40 ? `Move your target to ${a.suggestedTarget} kcal (${a.delta! > 0 ? "+" : ""}${a.delta})` : `Keep ${a.currentTarget} kcal`}</h3>
            <div className="hl" style={{ borderTop: 0, marginBottom: 14 }}><div><small>Average intake</small><b>{a.avgIntake} kcal</b></div><div><small>Trend weight</small><b>{a.weightStart} → {a.weightEnd} kg</b></div><div><small>Weekly change</small><b>{a.weeklyChange! > 0 ? "+" : ""}{a.weeklyChange} kg</b></div><div><small>Measured expenditure</small><b>{a.expenditure} kcal/day</b></div></div>
            <ul className="ministeps" style={{ paddingLeft: 18 }}>{a.explanation.map((e, i) => <li key={i}>{e}</li>)}</ul>
            {a.delta != null && Math.abs(a.delta) >= 40 && <button type="button" className="btn gold" style={{ marginTop: 14 }} onClick={() => apply(a.suggestedTarget!)}>Apply {a.suggestedTarget} kcal as my target</button>}
          </>}
        </div>
        {st.history && st.history.length > 0 && <div className="card"><h4 className="panel-h">adjustments</h4><div style={{ padding: "0 20px 12px" }}>{st.history.slice().reverse().map((h, i) => <div key={i} className="row"><span>{h.day}</span><span>{h.from} → {h.to} kcal</span></div>)}</div></div>}
        <p className="fine">Arithmetic on your own logs, not medical advice. Talk to a clinician before any aggressive diet; the coach never goes below the floor.</p>
      </div>
    </div>
  );
}
