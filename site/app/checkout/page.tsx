import type { Metadata } from "next";
import Link from "next/link";
import { CheckoutRedirect } from "@/components/Checkout";
import { productById } from "@/lib/products";

export const metadata: Metadata = { title: "Checkout", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function Checkout({ searchParams }: { searchParams: Promise<{ product?: string; plan?: string; credits?: string }> }) {
  const { product = "", plan, credits } = await searchParams;
  const p = productById(product);
  const n = credits ? Number(credits) : undefined;
  const pack = n ? p?.credits?.find((c) => c.n === n) : undefined;
  const ok = p && (plan === "weekly" || plan === "monthly" || pack);
  return (
    <div className="gutter page"><div className="wrap">
      <nav className="crumbs" aria-label="Breadcrumb"><Link href="/">Home</Link><span>/</span><Link href="/pro">Pro</Link><span>/</span><span>Checkout</span></nav>
      <div style={{ marginTop: 18 }}>
        {ok ? <CheckoutRedirect product={p.id} plan={pack ? undefined : (plan as "weekly" | "monthly")} credits={pack?.n} label={pack ? `${p.name}: ${pack.label} for $${pack.price}` : `${p.name}: $${plan === "weekly" ? p.weekly : p.monthly} per ${plan === "weekly" ? "week" : "month"}`} />
          : <div className="card empty">Pick a product first. <Link href="/pro" style={{ color: "var(--gold)" }}>See Pro products</Link></div>}
      </div>
    </div></div>
  );
}
