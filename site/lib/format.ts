export const fmt = (v: number, d = 1) => v.toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d });

/** Nutrient amount for display: whole kcal, sensible decimals for grams and milligrams. */
export function amt(v: number | undefined | null, unit: "kcal" | "g" | "mg" | "µg" = "g"): string {
  if (v == null || !Number.isFinite(v)) return "—";
  if (unit === "kcal") return fmt(Math.round(v), 0);
  const a = Math.abs(v);
  const d = a >= 100 ? 0 : a >= 10 ? 1 : a >= 1 ? 1 : a === 0 ? 0 : 2;
  return `${fmt(v, d)} ${unit}`;
}
export const kcal = (v: number | undefined | null) => (v == null ? "—" : `${fmt(Math.round(v), 0)} kcal`);
export const pct = (v: number) => (!Number.isFinite(v) ? "—" : `${fmt(v, 0)}%`);
export const grams = (g: number) => (g >= 100 ? `${fmt(g, 0)} g` : `${fmt(g, g % 1 ? 1 : 0)} g`);

/** Scale a per-100 g value to a portion. */
export const scale = (per100g: number | undefined, g: number) => (per100g == null ? undefined : (per100g * g) / 100);

/** Calories from macros (4/9/4). Used for the macro ring percentages. */
export function macroSplit(p = 0, f = 0, c = 0) {
  const kp = p * 4, kf = f * 9, kc = c * 4, t = kp + kf + kc || 1;
  return { protein: Math.round((kp / t) * 100), fat: Math.round((kf / t) * 100), carbs: Math.round((kc / t) * 100), total: t };
}
