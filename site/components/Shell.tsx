"use client";
import { foodEmoji } from "@/lib/emoji";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import type { FoodLite, Sector } from "@/lib/api";
import { APP_STORE_URL, PLAY_STORE_URL } from "@/lib/api";
import { Logo } from "./Logo";
import { Search } from "./Search";

/* ---------- icons (16px, stroke) ---------- */
const P: Record<string, string> = {
  home: "M2.5 7.2 8 2.8l5.5 4.4V13a.8.8 0 0 1-.8.8H9.8V10H6.2v3.8H3.3a.8.8 0 0 1-.8-.8Z",
  prices: "M2.5 12.5 6 8.5l2.5 2.5 5-6M10 5h3.5v3.5",
  heat: "M2.5 2.5h5v6h-5zM8.5 2.5h5v3.5h-5zM8.5 7h5v6.5h-5zM2.5 9.5h5v4h-5z",
  fire: "M8 14c2.8 0 4.5-1.8 4.5-4.3C12.5 6.5 9 5 9 2c-2 1.2-3 3-3 4.6C5 6 4.6 5 4.6 4 3.6 5.3 3.5 7.2 3.5 9.7 3.5 12.2 5.2 14 8 14Z",
  updown: "M5 13V3M2.5 5.5 5 3l2.5 2.5M11 3v10M8.5 10.5 11 13l2.5-2.5",
  news: "M3 3h8v10H4a1 1 0 0 1-1-1ZM11 6h2v6a1 1 0 0 1-2 0M5 5.5h4M5 8h4M5 10.5h2.5",
  star: "M8 1.8 9.9 5.7l4.2.6-3 3 .7 4.2L8 11.5l-3.8 2 .7-4.2-3-3 4.2-.6Z",
  gauge: "M2.5 11a5.5 5.5 0 1 1 11 0M8 11l2.6-3.4",
  season: "M8 2v12M2 8h12M3.8 3.8l8.4 8.4M12.2 3.8l-8.4 8.4",
  gas: "M3 14V3.5A1 1 0 0 1 4 2.5h5a1 1 0 0 1 1 1V14M2 14h9M4.5 5h4M10 6.5l2 1.5v4.5a1 1 0 0 0 2 0V6L12 4",
  grid: "M2.5 2.5h4.5V7H2.5zM9 2.5h4.5V7H9zM2.5 9h4.5v4.5H2.5zM9 9h4.5v4.5H9z",
  swap: "M3 5.5h9.5L10 3M13 10.5H3.5L6 13",
  scan: "M2.5 5.5v-3h3M10.5 2.5h3v3M13.5 10.5v3h-3M5.5 13.5h-3v-3M5 8h6",
  bolt: "M9 1.5 3.5 9H8l-1 5.5L12.5 7H8Z",
  pct: "M3.5 12.5l9-9M5 5.5a1 1 0 1 0 0-2 1 1 0 0 0 0 2ZM11 12.5a1 1 0 1 0 0-2 1 1 0 0 0 0 2Z",
  layers: "M8 2 2 5l6 3 6-3ZM2 8l6 3 6-3M2 11l6 3 6-3",
  whale: "M2 9c0 2.5 2.2 4 5 4 3.5 0 6-2 6.5-5.5L15 6l-1.6-.3C13 4 11.6 3 10 3c-2 0-3 1.4-3 3-2.5 0-5 .3-5 3Z",
  bell: "M4 11V7a4 4 0 0 1 8 0v4l1 1.5H3ZM6.5 14h3",
  book: "M2.5 3.5c2-1 4-1 5.5 0v10c-1.5-1-3.5-1-5.5 0ZM13.5 3.5c-2-1-4-1-5.5 0v10c1.5-1 3.5-1 5.5 0Z",
  info: "M8 14A6 6 0 1 0 8 2a6 6 0 0 0 0 12ZM8 7.2V11M8 5h.01",
  phone: "M5 1.5h6a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1v-11a1 1 0 0 1 1-1ZM7 12.5h2",
  menu: "M2.5 4h11M2.5 8h11M2.5 12h7",
  lock: "M4 7.5h8v6H4zM5.5 7.5V5.5a2.5 2.5 0 0 1 5 0v2",
  filter: "M2 3h12L9.5 8.5V13l-3 1.5V8.5Z",
  target: "M8 14A6 6 0 1 0 8 2a6 6 0 0 0 0 12ZM8 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM8 8h.01",
  calc: "M3.5 2h9a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1h-9a1 1 0 0 1-1-1V3a1 1 0 0 1 1-1ZM5 4.5h6M5.5 8h.01M8 8h.01M10.5 8h.01M5.5 10.5h.01M8 10.5h.01M10.5 10.5h.01",
  camera: "M2.5 5.5a1 1 0 0 1 1-1h2l1-1.5h3l1 1.5h2a1 1 0 0 1 1 1v6a1 1 0 0 1-1 1h-9a1 1 0 0 1-1-1ZM8 11a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z",
  apple: "M8 4.5c-1.5-1.5-4-.8-4 2 0 2.6 1.6 5.5 3 6 .6.2 1.4.2 2 0 1.4-.5 3-3.4 3-6 0-2.8-2.5-3.5-4-2ZM8 4.5c0-1.5.8-2.3 2-2.5",
  barcode: "M2.5 3v10M5 3v10M7 3v7M9 3v10M11.5 3v10M13.5 3v7",
  chef: "M5 6.5a2.5 2.5 0 0 1 2-4 2.5 2.5 0 0 1 4.5 1 2 2 0 0 1 0 4V13H5V7.5ZM5 10.5h6.5",
  store: "M2.5 6.5 3.5 3h9l1 3.5M2.5 6.5h11v6.5h-11zM6 13V9.5h4V13",
  plate: "M8 13A5 5 0 1 0 8 3a5 5 0 0 0 0 10ZM8 10.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5ZM1.5 8h1M13.5 8h1",
  cal: "M3 4.5h10v9H3zM3 7.5h10M5.5 2.5v3M10.5 2.5v3M6 10h1M9 10h1",
  compare: "M2.5 3h4v10h-4zM9.5 3h4v10h-4zM4.5 6v4M11.5 6v4",
  card: "M2 5a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v6a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1ZM2 7h12M4.5 9.5h3",
  diary: "M4 2.5h8a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1v-9a1 1 0 0 1 1-1ZM6 2.5v11M8.5 5.5h2.5M8.5 8h2.5",
};
export const Icon = ({ n, size = 16 }: { n: keyof typeof P; size?: number }) => (
  <svg viewBox="0 0 16 16" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={P[n]} /></svg>
);

type L = { href: string; label: string; icon?: keyof typeof P; pro?: boolean };
const MAIN: L[] = [
  { href: "/", label: "Home", icon: "home" },
  { href: "/scan", label: "Scan a meal", icon: "camera", pro: true },
  { href: "/calories", label: "Calories in foods", icon: "apple" },
  { href: "/nutrition", label: "Nutrition facts (products)", icon: "barcode" },
  { href: "/restaurants", label: "Restaurant calories", icon: "store" },
  { href: "/recipes", label: "Recipes with nutrition", icon: "chef" },
  { href: "/compare", label: "Compare two foods", icon: "compare" },
  { href: "/diary", label: "My food diary", icon: "diary" },
];
const TOOLS: L[] = [
  { href: "/calculators/calorie-calculator", label: "Calorie calculator (TDEE)", icon: "cal" },
  { href: "/calculators/macro-calculator", label: "Macro calculator", icon: "calc" },
  { href: "/calculators/bmi-calculator", label: "BMI calculator", icon: "gauge" },
  { href: "/calculators/recipe-calorie-calculator", label: "Recipe calorie calculator", icon: "chef" },
  { href: "/calculators/protein-calculator", label: "Protein calculator", icon: "target" },
];
const PRO: L[] = [
  { href: "/pro/scan", label: "Photo Scan", icon: "camera", pro: true },
  { href: "/pro/planner", label: "Meal Planner", icon: "cal", pro: true },
  { href: "/pro/coach", label: "Adaptive Coach", icon: "target", pro: true },
  { href: "/pro/recipes", label: "Recipe Pro", icon: "chef", pro: true },
  { href: "/pro/report", label: "Weekly Report", icon: "book", pro: true },
];
const TOPICS: [string, string][] = [["/calories?goal=high-protein", "High protein"], ["/calories?goal=low-calorie", "Low calorie"], ["/calories?goal=high-fiber", "High fiber"], ["/calories?goal=low-carb", "Low carb"], ["/calories?goal=low-fat", "Low fat"], ["/calories?goal=low-sugar", "Low sugar"]];
const ABOUT: L[] = [
  { href: APP_STORE_URL, label: "iPhone app", icon: "phone" },
  { href: PLAY_STORE_URL, label: "Android app", icon: "phone" },
  { href: "/about", label: "About CalScan", icon: "info" },
  { href: "/methodology", label: "Methodology & sources", icon: "book" },
];

/** Three bars that turn into an X when the menu is open. */
function Burger({ open }: { open: boolean }) {
  return <span className={`burger${open ? " x" : ""}`} aria-hidden="true"><i /><i /><i /></span>;
}

const SIDE_KEY = "cs.side"; // desktop: remember if the menu was closed

function Sidebar({ foods, sectors, path, onNavigate }: { foods: FoodLite[]; sectors: Sector[]; path: string; onNavigate: () => void }) {
  const cur = (h: string) => (h === path ? "page" : undefined);
  const item = (l: L) => (
    <Link key={l.href} href={l.href} aria-current={cur(l.href)} onClick={onNavigate} className={l.pro ? "vipi" : undefined} {...(l.href.startsWith("http") ? { target: "_blank", rel: "noopener" } : {})}>
      {l.icon && <Icon n={l.icon} />}<span>{l.label}</span>{l.pro && <span className="lk"><Icon n="lock" size={12} /></span>}
    </Link>
  );
  return (
    <nav className="sidenav" aria-label="Site">
      <div className="sgrp">{MAIN.map(item)}</div>
      <div className="sgrp"><h2>Free tools</h2>{TOOLS.map(item)}</div>
      <div className="sgrp"><h2>Premium</h2>{PRO.map(item)}</div>
      {foods.length > 0 && (
        <div className="sgrp"><h2>Most searched</h2>
          {foods.slice(0, 10).map((f) => (
            <Link key={f.slug} href={`/calories/${f.slug}`} aria-current={cur(`/calories/${f.slug}`)} onClick={onNavigate} className="coinl">
              {f.image ? <img src={f.image} alt="" width={18} height={18} loading="lazy" /> : <i className="emo">{foodEmoji(f.slug, f.sector)}</i>}
              <span>{f.name}</span><b>{f.kcal != null ? `${Math.round(f.kcal)}` : "—"}</b>
            </Link>
          ))}
          <Link href="/calories" onClick={onNavigate} className="more">All foods →</Link>
        </div>
      )}
      <div className="sgrp"><h2>Food groups</h2><div className="pills">{sectors.map((s) => <Link key={s.id} href={`/sectors/${s.id}`} aria-current={cur(`/sectors/${s.id}`)} onClick={onNavigate}>{s.name}</Link>)}</div>
        <Link href="/sectors" onClick={onNavigate} className="more">All groups →</Link></div>
      <div className="sgrp"><h2>By goal</h2><div className="pills">{TOPICS.map(([h, l]) => <Link key={h} href={h} onClick={onNavigate}>{l}</Link>)}</div></div>
      <div className="sgrp">{ABOUT.map(item)}</div>
    </nav>
  );
}

const TABS: { href: string; label: string; icon: keyof typeof P; match: (p: string) => boolean }[] = [
  { href: "/calories", label: "Foods", icon: "apple", match: (p) => p.startsWith("/calories") || p.startsWith("/sectors") },
  { href: "/scan", label: "Scan", icon: "camera", match: (p) => p.startsWith("/scan") || p.startsWith("/pro") },
  { href: "/recipes", label: "Recipes", icon: "chef", match: (p) => p.startsWith("/recipes") },
  { href: "/diary", label: "Diary", icon: "diary", match: (p) => p === "/diary" },
];

/**
 * Site frame: top bar, a left menu that stays open on desktop (every page one
 * click away), a slide-in menu on tablets and phones, and a 4-tab bar on phones.
 */
export function Shell({ foods, sectors, children }: { foods: FoodLite[]; sectors: Sector[]; children: React.ReactNode }) {
  const path = usePathname();
  const [drawer, setDrawer] = useState(false);       // tablet / phone
  const [collapsed, setCollapsed] = useState(false); // desktop

  useEffect(() => { try { setCollapsed(localStorage.getItem(SIDE_KEY) === "closed"); } catch {} }, []);
  useEffect(() => { setDrawer(false); }, [path]);
  useEffect(() => {
    if (!drawer) return;
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") setDrawer(false); };
    document.addEventListener("keydown", key);
    document.body.classList.add("noscroll");
    return () => { document.removeEventListener("keydown", key); document.body.classList.remove("noscroll"); };
  }, [drawer]);

  const toggle = () => {
    if (window.matchMedia("(min-width: 1180px)").matches) {
      const next = !collapsed; setCollapsed(next);
      try { localStorage.setItem(SIDE_KEY, next ? "closed" : "open"); } catch {}
    } else setDrawer(!drawer);
  };

  return (
    <div className={`frame${collapsed ? " collapsed" : ""}${drawer ? " drawer-open" : ""}`}>
      <header className="topbar">
        <a className="skip" href="#main">Skip to content</a>
        <div className="toprow">
          <button type="button" className="menutoggle" aria-label={collapsed ? "Open menu" : "Close menu"} aria-controls="sidebar" aria-expanded={!collapsed} onClick={toggle}>
            <Burger open={drawer} />
          </button>
          <Link className="brand" href="/" aria-label="CalScan home"><Logo /><span>CalScan<span className="cur" /></span></Link>
          <div className="topsearch"><Search compact hotkey placeholder="Search any food, product or recipe" /></div>
          <div className="navcta">
            <Link className="btn ghost" href="/calculators/calorie-calculator"><Icon n="cal" />Calorie calculator</Link>
            <Link className="btn gold" href="/scan"><Icon n="camera" />Scan a meal</Link>
            <button type="button" className="menuright" aria-label={drawer ? "Close menu" : "Open menu"} aria-controls="sidebar" aria-expanded={drawer} onClick={() => setDrawer(!drawer)}>
              <Burger open={drawer} />
            </button>
          </div>
        </div>
      </header>
      <div className="backdrop" onClick={() => setDrawer(false)} aria-hidden="true" />
      <aside id="sidebar" className="sidebar" aria-label="Menu">
        <div className="sidesearch"><Search compact hotkey={false} placeholder="Search foods" /></div>
        <Sidebar foods={foods} sectors={sectors} path={path} onNavigate={() => setDrawer(false)} />
      </aside>
      <div className="content">{children}</div>
      <nav className="tabbar" aria-label="Quick links">
        {TABS.map((t) => (
          <Link key={t.href} href={t.href} aria-current={t.match(path) ? "page" : undefined}><Icon n={t.icon} size={21} /><span>{t.label}</span></Link>
        ))}
      </nav>
    </div>
  );
}
