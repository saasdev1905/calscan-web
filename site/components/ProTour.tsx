"use client";
import { useEffect, useState } from "react";
import { Paywall } from "@/components/Paywall";
import type { ProductId } from "@/lib/me";

/** Sales page body: the same visual tour as the gate; subscribers get a direct "Open" instead. */
export function ProTour({ product, app, credits }: { product: ProductId; app?: string; credits?: { n: number; price: number; label: string } | null }) {
  const [me, setMe] = useState<{ signedIn: boolean; active: boolean } | null>(null);
  useEffect(() => { fetch("/api/v1/me", { credentials: "include", cache: "no-store" }).then((r) => r.json()).then((j) => setMe({ signedIn: !!j.user, active: !!j.entitlements?.products?.[product]?.active })).catch(() => setMe({ signedIn: false, active: false })); }, [product]);
  if (me?.active && app) return <div className="card" style={{ padding: 28, textAlign: "center" }}><div className="eyebrow" style={{ color: "#E2914D" }}>premium · active</div><h2 style={{ margin: "8px 0 14px" }}>You already have this.</h2><a className="btn gold" href={app}>Open →</a></div>;
  return <Paywall product={product} signedIn={!!me?.signedIn} credits={credits} />;
}
