import type { Metadata } from "next";
import Link from "next/link";
import { JsonLd, pageGraph } from "@/lib/seo";

export const metadata: Metadata = { title: "Contact CalScan", description: "Contact CalScan for support, data corrections, partnerships and press.", alternates: { canonical: "/contact" } };
const EMAIL = process.env.NEXT_PUBLIC_CONTACT_EMAIL ?? "hello@calscanai.app";

export default function Contact() {
  return (
    <div className="gutter page"><div className="wrap legal">
      <JsonLd data={pageGraph({ path: "/contact", title: "Contact CalScan", description: "How to reach CalScan.", type: "ContactPage", crumbs: [{ name: "Contact", path: "/contact" }] })} />
      <nav className="crumbs" aria-label="Breadcrumb"><Link href="/">Home</Link><span>/</span><span>Contact</span></nav>
      <div className="prose">
        <h1 style={{ color: "var(--fg)", fontSize: 44, letterSpacing: "-.04em", margin: "18px 0 10px" }}>Contact</h1>
        <p style={{ fontSize: 18, color: "var(--fg)" }}>For app support, data corrections, partnerships or press, email us. We usually reply within two working days.</p>
        <p className="num" style={{ fontSize: 22, color: "var(--gold)", userSelect: "all" }}>{EMAIL}</p>
        <h2>Subscriptions</h2>
        <p>Pro subscriptions and credits bought on this site are billed by Stripe; cancel or change them from your account page. Purchases made inside the iPhone or Android app are billed by Apple or Google and are managed in their subscription settings.</p>
        <h2>Data corrections</h2>
        <p>Tell us the page, the number you believe is wrong and, if you can, a source. See our <Link href="/methodology">methodology</Link> for how data is collected.</p>
      </div>
    </div></div>
  );
}
