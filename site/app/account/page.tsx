import type { Metadata } from "next";
import Link from "next/link";
import { Account } from "@/components/Account";
export const metadata: Metadata = { title: "Your account", robots: { index: false }, alternates: { canonical: "/account" } };
export default function AccountPage() {
  return (
    <div className="gutter page"><div className="wrap">
      <nav className="crumbs" aria-label="Breadcrumb"><Link href="/">Home</Link><span>/</span><span>Account</span></nav>
      <div className="shead" style={{ marginTop: 18 }}><div><div className="eyebrow">account</div><h1 style={{ fontSize: "clamp(30px,4.5vw,44px)" }}>Your account</h1><p>Subscriptions, credits and sign-in. One account for the site and the apps.</p></div></div>
      <Account />
    </div></div>
  );
}
