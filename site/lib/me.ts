"use client";
import { useEffect, useState } from "react";

export type ProductId = "scan" | "planner" | "coach" | "recipes" | "report";
export interface Me { user: { email: string; since: number; hasBilling: boolean } | null; entitlements?: { products: Record<ProductId, { active: boolean; until: number | null; plan: string | null; cancelAtPeriodEnd: boolean; credits: number; quota?: number | null; used?: number; resetAt?: number | null }> } }

/** Reads /api/v1/me once on the client. Same-origin, cookie session. */
export function useMe() {
  const [me, setMe] = useState<Me | null>(null);
  const [loading, setLoading] = useState(true);
  const reload = () => fetch("/api/v1/me", { credentials: "include", cache: "no-store" }).then((r) => r.json()).then((j: Me) => { setMe(j); setLoading(false); }).catch(() => { setMe({ user: null }); setLoading(false); });
  useEffect(() => { reload(); }, []);
  return { me, loading, reload };
}

export async function startCheckout(product: ProductId, opts: { plan?: "weekly" | "monthly"; credits?: number }): Promise<string | null> {
  const r = await fetch("/api/v1/billing/checkout", { method: "POST", credentials: "include", headers: { "content-type": "application/json" }, body: JSON.stringify({ product, ...opts }) });
  if (!r.ok) return null;
  const j = (await r.json()) as { url?: string };
  return j.url ?? null;
}
