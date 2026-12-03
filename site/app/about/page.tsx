import type { Metadata } from "next";
import Link from "next/link";
import { JsonLd, pageGraph } from "@/lib/seo";
import { APP_STORE_URL, PLAY_STORE_URL } from "@/lib/api";

export const metadata: Metadata = { title: "About CalScan", description: "CalScan puts calories and nutrition facts for whole foods, packaged products, restaurant meals and recipes in one place, with AI photo scanning on the web and in the apps.", alternates: { canonical: "/about" } };

export default function About() {
  return (
    <div className="gutter page"><div className="wrap legal">
      <JsonLd data={pageGraph({ path: "/about", title: "About CalScan", description: metadata.description as string, type: "AboutPage", crumbs: [{ name: "About", path: "/about" }] })} />
      <nav className="crumbs" aria-label="Breadcrumb"><Link href="/">Home</Link><span>/</span><span>About</span></nav>
      <div className="prose">
        <h1 style={{ color: "var(--fg)", fontSize: 44, letterSpacing: "-.04em", margin: "18px 0 10px" }}>About CalScan</h1>
        <p style={{ fontSize: 18, color: "var(--fg)" }}>CalScan is a nutrition reference and a set of tools. It answers one question fast, for anything you eat: how many calories, and what is in it.</p>
        <h2>Why we built it</h2>
        <p>Looking up a food usually means a database site for whole foods, another for packaged products, a PDF on a restaurant&apos;s website and a calculator somewhere else. CalScan brings those layers together, names the source of every number and keeps the same data behind the website and the iPhone and Android apps.</p>
        <h2>What is free and what is Pro</h2>
        <p>Every food, product, recipe and restaurant page is free, and so are the calculators and the browser diary. Pro products are sold one by one: Photo Scan, Meal Planner, Adaptive Coach, Recipe Pro and Weekly Report, each $5 a week or $15 a month, with one-off credits for scanning. There is no free trial; you pay only for the tool you want.</p>
        <h2>What we do not do</h2>
        <p>CalScan does not give medical or dietary advice, does not sell supplements or meal kits and does not run ads against your diary. We show data and explain what it means; what you eat is your decision, ideally with a professional if you have a health condition.</p>
        <h2>How we work</h2>
        <p>Every number comes from a named public source, and every explanation on a food page is written from that food&apos;s own data. Our <Link href="/methodology">methodology</Link> lists the sources, the quality rules a page has to pass and the known limits.</p>
        <h2>The apps</h2>
        <p>CalScan for <a href={APP_STORE_URL}>iPhone</a> and <a href={PLAY_STORE_URL}>Android</a> read the same database and the same account as this site.</p>
      </div>
    </div></div>
  );
}
