import type { Metadata } from "next";
import Link from "next/link";
import { productById } from "@/lib/products";

export const metadata: Metadata = { title: "Checkout", robots: { index: false } };

/** Phase 4 replaces this with a Stripe Checkout session created by the API. */
export default async function Checkout({ searchParams }: { searchParams: Promise<{ product?: string; plan?: string; credits?: string }> }) {
  const { product = "", plan, credits } = await searchParams;
  const p = productById(product);
  return (
    <div className="gutter page"><div className="wrap legal">
      <h1 style={{ fontSize: 36, margin: "28px 0 10px" }}>Checkout</h1>
      {p ? <p style={{ color: "var(--fg-2)" }}>{p.name}: {credits ? `${credits} credits` : plan === "weekly" ? "$5 a week" : "$15 a month"}. Secure card payment opens here once billing is connected.</p> : <p>Pick a product first.</p>}
      <Link className="btn gold" href={p ? `/pro/${p.id}` : "/pro"} style={{ marginTop: 16 }}>Back</Link>
    </div></div>
  );
}
