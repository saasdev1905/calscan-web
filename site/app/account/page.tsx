import type { Metadata } from "next";
import Link from "next/link";
export const metadata: Metadata = { title: "Account", robots: { index: false } };
export default function Account() {
  return (
    <div className="gutter page"><div className="wrap legal">
      <h1 style={{ fontSize: 36, margin: "28px 0 10px" }}>Your account</h1>
      <p style={{ color: "var(--fg-2)" }}>Sign-in, subscriptions and credits appear here once billing is connected.</p>
      <Link className="btn gold" href="/pro" style={{ marginTop: 16 }}>See Pro products</Link>
    </div></div>
  );
}
