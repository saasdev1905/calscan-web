import type { Metadata } from "next";
import Link from "next/link";
import { JsonLd, pageGraph } from "@/lib/seo";

export const metadata: Metadata = { title: "Terms of Use", description: "Terms for using calscanai.app and the CalScan apps, including Pro subscriptions and credits.", alternates: { canonical: "/terms" } };

export default function Terms() {
  return (
    <div className="gutter page"><div className="wrap legal">
      <JsonLd data={pageGraph({ path: "/terms", title: "Terms of Use", description: metadata.description as string, crumbs: [{ name: "Terms", path: "/terms" }] })} />
      <nav className="crumbs" aria-label="Breadcrumb"><Link href="/">Home</Link><span>/</span><span>Terms</span></nav>
      <div className="prose">
        <h1 style={{ color: "var(--fg)", fontSize: 44, letterSpacing: "-.04em", margin: "18px 0 10px" }}>Terms of Use</h1>
        <p className="meta">Last updated 3 December 2026</p>
        <p>These terms apply to calscanai.app and the CalScan apps for iPhone, iPad and Android. By using them you agree to these terms.</p>
        <h2>Information, not advice</h2>
        <p>CalScan shows nutrition data from public sources, estimates computed from that data and AI-generated estimates from photos. None of it is medical, dietary or health advice and nothing on the service diagnoses or treats any condition. Values are typical figures and can differ from the item you eat. Consult a qualified professional before changing your diet, especially if you are pregnant, under 18, have a medical condition or a history of disordered eating.</p>
        <h2>Pro subscriptions</h2>
        <p>Each Pro product (Photo Scan, Meal Planner, Adaptive Coach, Recipe Pro, Weekly Report) is a separate auto-renewing subscription, offered weekly or monthly at the price shown before you buy. There is no free trial. On the website, payment is taken by card through Stripe at confirmation and at each renewal until you cancel from your account page; access continues to the end of the paid period and renewals are not refunded. Inside the apps, payment is taken by Apple or Google under their terms, and cancellations and refunds are handled by them.</p>
        <h2>Credits</h2>
        <p>Credits are one-off purchases, do not expire and are not refundable once any of them has been used. Credits and subscriptions are tied to your account and cannot be transferred.</p>
        <h2>Your content</h2>
        <p>Photos you upload are used only to produce your scan result and are stored with your diary entry until you delete it. You keep ownership of your photos and recipes.</p>
        <h2>Acceptable use</h2>
        <p>Do not scrape, resell or republish our data, overload the service, share an account, or try to bypass Pro access controls or credit limits.</p>
        <h2>Data sources and licences</h2>
        <p>Food composition data from USDA FoodData Central (public domain). Product data from Open Food Facts under the Open Database License; its re-use is subject to that licence. Recipes from TheMealDB and other named sources.</p>
        <h2>Liability</h2>
        <p>The service is provided as is. To the extent allowed by law we are not liable for any loss arising from reliance on the data or estimates shown.</p>
        <h2>Changes and contact</h2>
        <p>We may update these terms; the date above changes when we do. Questions: see <Link href="/contact">Contact</Link>.</p>
      </div>
    </div></div>
  );
}
