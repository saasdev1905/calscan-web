import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";

/**
 * Per-user food diary with history: one JSON per user, keyed by day
 * (YYYY-MM-DD). The browser keeps today's copy for speed; when the person is
 * signed in every change is also written here, which is what the Weekly
 * Report and the Adaptive Coach read.
 */
export interface DiaryEntry { slug: string; name: string; grams: number; kcal: number; protein: number; fat: number; carbs: number; t: number }
export interface DiaryDay { entries: DiaryEntry[]; target: number; weight?: number | null; updatedAt: number }
export interface DiaryFile { days: Record<string, DiaryDay>; settings: { sex?: "f" | "m"; goal?: "lose" | "maintain" | "gain"; floor?: number; coachEmail?: string; unit?: "kg" | "lb" } }

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const num = (v: unknown, lo: number, hi: number) => { const n = Number(v); return Number.isFinite(n) && n >= lo && n <= hi ? Math.round(n * 100) / 100 : null; };

export class DiaryStore {
  private dir: string;
  constructor(dataDir: string) { this.dir = join(dataDir, "diary"); mkdirSync(this.dir, { recursive: true }); }
  private file(uid: string) { return join(this.dir, `${uid}.json`); }
  read(uid: string): DiaryFile {
    try { if (existsSync(this.file(uid))) return JSON.parse(readFileSync(this.file(uid), "utf8")) as DiaryFile; } catch {}
    return { days: {}, settings: {} };
  }
  write(uid: string, d: DiaryFile) {
    // keep two years at most
    const keys = Object.keys(d.days).sort();
    for (const k of keys.slice(0, Math.max(0, keys.length - 740))) delete d.days[k];
    const p = this.file(uid);
    writeFileSync(p + ".tmp", JSON.stringify(d)); renameSync(p + ".tmp", p);
  }
  static cleanDay(raw: unknown): DiaryDay | null {
    const r = raw as Partial<DiaryDay>;
    if (!Array.isArray(r?.entries) || r.entries.length > 200) return null;
    const entries: DiaryEntry[] = [];
    for (const e of r.entries) {
      const grams = num(e?.grams, 0, 20000), kcal = num(e?.kcal, 0, 50000), protein = num(e?.protein, 0, 5000), fat = num(e?.fat, 0, 5000), carbs = num(e?.carbs, 0, 5000);
      if (grams == null || kcal == null || protein == null || fat == null || carbs == null) return null;
      entries.push({ slug: typeof e?.slug === "string" ? e.slug.slice(0, 80) : "", name: String(e?.name ?? "").slice(0, 100), grams, kcal, protein, fat, carbs, t: Number(e?.t) || Date.now() });
    }
    const target = num(r.target, 500, 10000) ?? 2000;
    const weight = r.weight == null ? null : num(r.weight, 20, 400);
    return { entries, target, weight, updatedAt: Date.now() };
  }
  static isDay(s: string) { return DAY.test(s); }
  /** Days in [from, to] inclusive, oldest first. */
  range(uid: string, from: string, to: string): [string, DiaryDay][] {
    return Object.entries(this.read(uid).days).filter(([k]) => k >= from && k <= to).sort(([a], [b]) => a.localeCompare(b));
  }
}
