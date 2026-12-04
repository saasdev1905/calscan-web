"use client";
import Link from "next/link";
import { useState } from "react";
import { Icon } from "@/components/Shell";
import type { ProductId } from "@/lib/me";

/**
 * One paywall for every Pro product. Scannable in a second: a face, an
 * outcome headline, three benefits, two plans with the better one marked,
 * one button, one line of trust. No paragraphs.
 */
export interface PaywallProps {
  product: ProductId;
  title: string;                       // outcome, five or six words
  benefits: [string, string, string];  // short, concrete
  signedIn: boolean;
  credits?: { n: number; price: number; label: string } | null;
}

export function Paywall({ product, title, benefits, signedIn, credits }: PaywallProps) {
  const [plan, setPlan] = useState<"monthly" | "weekly">("monthly");
  return (
    <div className="pw">
      <div className="pwhead">
        <img src="/mascot.png" alt="" width={72} height={72} />
        <div><div className="eyebrow" style={{ color: "#E2914D" }}>premium</div><h2>{title}</h2></div>
      </div>
      <ul className="pwlist">{benefits.map((b) => <li key={b}><span className="pwtick"><Icon n="target" size={13} /></span>{b}</li>)}</ul>
      <div className="pwplans">
        <button type="button" className={`pwplan${plan === "monthly" ? " on" : ""}`} aria-pressed={plan === "monthly"} onClick={() => setPlan("monthly")}>
          <span className="pwbadge">Best value · save 25%</span>
          <b>$15</b><small>per month</small>
        </button>
        <button type="button" className={`pwplan${plan === "weekly" ? " on" : ""}`} aria-pressed={plan === "weekly"} onClick={() => setPlan("weekly")}>
          <b>$5</b><small>per week</small>
        </button>
      </div>
      <Link className="btn gold pwcta" href={`/checkout?product=${product}&plan=${plan}`}>{plan === "monthly" ? "Continue · $15/month" : "Continue · $5/week"}</Link>
      {credits && <Link className="pwalt" href={`/checkout?product=${product}&credits=${credits.n}`}>Or {credits.label} for ${credits.price}, no subscription</Link>}
      <p className="pwfine">Cancel any time · Secure card payment by Stripe{!signedIn ? <> · <Link href="/account">Already subscribed? Sign in</Link></> : null}</p>
    </div>
  );
}
