import type { Metadata } from "next";
import Link from "next/link";
import { JsonLd, pageGraph } from "@/lib/seo";

export const metadata: Metadata = { title: "Privacy Policy", description: "What CalScan collects on the website and in the apps, why, and how to delete it.", alternates: { canonical: "/privacy" } };

export default function Privacy() {
  return (
    <div className="gutter page"><div className="wrap legal">
      <JsonLd data={pageGraph({ path: "/privacy", title: "Privacy Policy", description: metadata.description as string, crumbs: [{ name: "Privacy", path: "/privacy" }] })} />
      <nav className="crumbs" aria-label="Breadcrumb"><Link href="/">Home</Link><span>/</span><span>Privacy</span></nav>
      <div className="prose">
        <h1 style={{ color: "var(--fg)", fontSize: 44, letterSpacing: "-.04em", margin: "18px 0 10px" }}>Privacy Policy</h1>
        <p className="meta">Last updated 3 December 2026</p>
        <p>CalScan (&quot;we&quot;) runs the website calscanai.app and the CalScan apps for iPhone, iPad and Android. This policy explains what we collect, why, and how to delete it.</p>
        <h2>Reading the site</h2>
        <p>You can read every page without an account. Our servers and Cloudflare keep standard access logs (IP address, user agent, page) for security, deleted within 30 days. Search terms typed into the site are counted in aggregate to rank popular foods; they are not linked to you.</p>
        <h2>Browser diary and calculators</h2>
        <p>The free diary and calculator inputs are stored only in your browser (local storage) and never sent to us.</p>
        <h2>Accounts and Pro</h2>
        <p><b>Account:</b> your email address and a sign-in token. <b>Payments:</b> handled by Stripe on the website and by Apple or Google in the apps; we never see your card number. We store what you bought, when, and your credit balance. <b>Diary and scans:</b> if you use Pro products, your entries, uploaded meal photos, weights and targets are stored on our servers so they sync between the site and the apps. Photos are sent to an AI vision provider only to produce your estimate and are not used to train models.</p>
        <h2>How we use data</h2>
        <p>Only to provide the service: show data, run your Pro products, process payments and keep the service secure. We do not sell data, do not use it for advertising and do not track you across other apps or websites. There are no ads on CalScan.</p>
        <h2>Providers</h2>
        <p>Cloudflare (network and security), Contabo (servers), Stripe (website payments), Apple and Google (app payments), Anthropic (AI text and vision estimates). Food data providers (USDA, Open Food Facts, TheMealDB) never receive your personal data.</p>
        <h2>Your rights and deletion</h2>
        <p>You can export or delete your account and all its data from the account page, or by writing to us (see <Link href="/contact">Contact</Link>). Deletion is completed within 30 days. UK and EU residents have the rights set out in the UK GDPR and GDPR, including the right to complain to the ICO or your local authority.</p>
        <h2>Children</h2>
        <p>CalScan is not intended for anyone under 18 and we do not knowingly collect their data.</p>
      </div>
    </div></div>
  );
}
