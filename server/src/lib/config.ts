import { readFileSync } from "node:fs";
import { resolve } from "node:path";

export interface LayerConfig {
  tier: "free" | "pro";
  enabled: boolean;
  provider: string;
  fallback?: string;
  refreshSec?: number;
  cacheSec?: Record<string, number>;
  options?: Record<string, any>;
}

export const CONFIG_DIR = process.env.CONFIG_DIR ?? resolve(process.cwd(), "config");

export function readJson<T>(file: string): T {
  return JSON.parse(readFileSync(resolve(CONFIG_DIR, file), "utf8")) as T;
}

export function loadLayers(): Record<string, LayerConfig> {
  const raw = readJson<Record<string, any>>("layers.json");
  const out: Record<string, LayerConfig> = {};
  for (const [k, v] of Object.entries(raw)) if (!k.startsWith("_")) out[k] = v;
  // DATA_MODE=demo forces every layer onto example data (development, screenshots, tests).
  if (env.dataMode === "demo") for (const l of Object.values(out)) { l.provider = "demo"; l.fallback = undefined; l.enabled = true; }
  return out;
}

export const env = {
  port: Number(process.env.PORT ?? 8788),
  host: process.env.HOST ?? "127.0.0.1",
  dataMode: (process.env.DATA_MODE ?? "live") as "live" | "demo",
  dataDir: process.env.DATA_DIR ?? resolve(process.cwd(), "data"),
  siteOrigin: process.env.SITE_ORIGIN ?? "https://calscanai.app",
  /** USDA FoodData Central key (free, api.nal.usda.gov). DEMO_KEY works for a few calls an hour. */
  usdaKey: process.env.USDA_API_KEY || "DEMO_KEY",
  /** Spoonacular (optional, recipes layer upgrade) */
  spoonacularKey: process.env.SPOONACULAR_API_KEY ?? "",
  anthropicKey: process.env.ANTHROPIC_API_KEY ?? "",
  /** Most briefs written per day, a hard cost cap (Haiku: about $0.001 each) */
  briefsPerDay: Number(process.env.BRIEFS_PER_DAY ?? 300),
  // IndexNow keys are public by design (served as a file), so a default can live in code
  indexNowKey: process.env.INDEXNOW_KEY || "c4b1d0e2f7a94e3c8b6d5a1f2e3c4d5b",
  indexNowEnabled: process.env.INDEXNOW_ENABLED ? process.env.INDEXNOW_ENABLED === "true" : (process.env.DATA_MODE ?? "live") === "live",
  adminToken: process.env.ADMIN_TOKEN ?? "",
  // Stripe (phase 4): secret key, webhook signing secret, price ids live in config/products.json
  stripeSecret: process.env.STRIPE_SECRET_KEY ?? "",
  stripeWebhookSecret: process.env.STRIPE_WEBHOOK_SECRET ?? "",
  /** Signs session cookies / tokens. Long random string. */
  sessionSecret: process.env.SESSION_SECRET ?? "",
  /** Magic sign-in links. Resend (resend.com) key and the verified sender. */
  resendKey: process.env.RESEND_API_KEY ?? "",
  mailFrom: process.env.MAIL_FROM ?? "CalScan <hello@calscanai.app>",
};
