"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { startCheckout, type ProductId } from "@/lib/me";
import { productById } from "@/lib/products";

/** Sends the visitor to Stripe Checkout. Shows a plain fallback if billing is not connected. */
export function CheckoutRedirect({ product, plan, credits, label }: { product: ProductId; plan?: "weekly" | "monthly"; credits?: number; label: string }) {
  const [state, setState] = useState<"working" | "failed">("working");
  useEffect(() => {
    if (!productById(product)?.available) { setState("failed"); return; }
    startCheckout(product, plan ? { plan } : { credits }).then((url) => { if (url) location.href = url; else setState("failed"); });
  }, [product, plan, credits]);
  return (
    <div className="card" style={{ padding: 28, maxWidth: 560 }}>
      <div className="eyebrow">secure_checkout</div>
      <h2 style={{ margin: "8px 0 6px" }}>{label}</h2>
      {state === "working" ? <p style={{ color: "var(--fg-2)" }}>Opening the secure payment page…</p>
        : <><p style={{ color: "var(--fg-2)" }}>Payments are not available right now. Nothing was charged. Please try again in a few minutes.</p><Link className="btn gold" href={`/pro/${product}`} style={{ marginTop: 12 }}>Back</Link></>}
      <p className="fine">Card payment by Stripe. No free trial; cancel any time from your account page.</p>
    </div>
  );
}
