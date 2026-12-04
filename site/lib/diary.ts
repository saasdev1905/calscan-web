"use client";
/**
 * The food diary lives in localStorage (today only, instant) and, when the
 * person is signed in, is mirrored to the server day by day, which gives the
 * Weekly Report and the Adaptive Coach their history.
 */
export interface Entry { slug: string; name: string; grams: number; kcal: number; protein: number; fat: number; carbs: number; t: number }
export interface DayState { day: string; entries: Entry[]; target: number; weight?: number | null }
const KEY = "cs.diary";
export const todayKey = () => new Date().toISOString().slice(0, 10);

export function readLocal(): DayState {
  const day = todayKey();
  try { const j = JSON.parse(localStorage.getItem(KEY) ?? "{}"); return { day, entries: j.day === day ? j.entries ?? [] : [], target: j.target ?? 2000, weight: j.day === day ? j.weight ?? null : null }; } catch { return { day, entries: [], target: 2000, weight: null }; }
}
let pushTimer: ReturnType<typeof setTimeout> | null = null;
export function writeLocal(s: DayState) {
  try { localStorage.setItem(KEY, JSON.stringify(s)); } catch {}
  // mirror to the account (ignored with 401 when signed out)
  if (pushTimer) clearTimeout(pushTimer);
  pushTimer = setTimeout(() => { fetch(`/api/v1/diary/${s.day}`, { method: "PUT", credentials: "include", headers: { "content-type": "application/json" }, body: JSON.stringify({ entries: s.entries, target: s.target, weight: s.weight ?? null }) }).catch(() => {}); }, 400);
}
/** Append entries to today (used by the scanner, planner, cookbook). */
export function addToToday(entries: Omit<Entry, "t">[]) {
  const s = readLocal();
  s.entries = [...s.entries, ...entries.map((e) => ({ ...e, t: Date.now() + Math.random() }))];
  writeLocal(s);
}
/** Pull today from the account and merge with the local copy (union by timestamp). */
export async function pullToday(): Promise<DayState | null> {
  const day = todayKey();
  try {
    const r = await fetch(`/api/v1/diary?from=${day}&to=${day}`, { credentials: "include", cache: "no-store" });
    if (!r.ok) return null;
    const remote = (await r.json()).data?.[day] as { entries: Entry[]; target: number; weight?: number | null } | undefined;
    const local = readLocal();
    if (!remote) { if (local.entries.length || local.weight) writeLocal(local); return local; }
    const seen = new Set(local.entries.map((e) => e.t));
    const merged: DayState = { day, entries: [...local.entries, ...remote.entries.filter((e) => !seen.has(e.t))].sort((a, b) => a.t - b.t), target: remote.target || local.target, weight: local.weight ?? remote.weight ?? null };
    try { localStorage.setItem(KEY, JSON.stringify(merged)); } catch {}
    return merged;
  } catch { return null; }
}
