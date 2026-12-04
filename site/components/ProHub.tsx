"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { COPY, Stage } from "@/components/Paywall";
import type { ProductId } from "@/lib/me";

/**
 * /pro hub: one headline, the journey animation, then a live showcase that
 * flips through the five products by itself (phone preview + one line +
 * unlock button). Nothing to read, the previews do the selling.
 */
const ORDER: { id: ProductId; emoji: string; line: string }[] = [
  { id: "scan", emoji: "📸", line: "Take a photo. Get the calories." },
  { id: "planner", emoji: "🗓️", line: "Your week of meals, done." },
  { id: "coach", emoji: "🎯", line: "Your real calorie number. Every week." },
  { id: "report", emoji: "📈", line: "Your week on one page. Every Monday." },
  { id: "recipes", emoji: "👨‍🍳", line: "Your recipes, with real numbers." },
];

export function ProHub() {
  const [i, setI] = useState(0);
  const [step, setStep] = useState(0);
  const [hold, setHold] = useState(false);
  useEffect(() => {
    if (hold) return;
    const t = setInterval(() => { setStep((s) => { if (s === 0) return 1; setI((x) => (x + 1) % ORDER.length); return 0; }); }, 3200);
    return () => clearInterval(t);
  }, [hold]);
  const cur = ORDER[i], c = COPY[cur.id], st = c.steps[step];
  const pick = (n: number) => { setI(n); setStep(0); setHold(true); };
  return (
    <div className="hub">
      <section className="hubhero">
        <div className="hubcopy">
          <span className="pw2prem">Premium</span>
          <h1>Build the body you want.</h1>
          <p>Five tools. Pick one.<br /><b>$5</b> a week · <b>$15</b> a month.</p>
          <div className="hubcta"><a className="btn gold pwcta" href="#tools">See the tools ↓</a><Link className="btn pit" href="/pro/scan">Start with Photo Scan</Link></div>
          <small className="pwfine">No free trial · Cancel any time · One account for web, iPhone and Android</small>
        </div>
        <div className="phone pwjourney hubgif"><img src="/pw/journey.webp" alt="" /></div>
      </section>

      <section className="hubshow" id="tools" onMouseEnter={() => setHold(true)} onMouseLeave={() => setHold(false)}>
        <div className="hubtabs" role="tablist">{ORDER.map((o, n) => <button key={o.id} type="button" role="tab" aria-selected={n === i} className={n === i ? "on" : ""} onClick={() => pick(n)}><span>{o.emoji}</span><b>{COPY[o.id].name}</b></button>)}</div>
        <div className="hubstage">
          <div className="phone" key={`${cur.id}-${step}`}>
            <div className="phonebar"><i /><i /><i /></div>
            <div className="phonebody"><Stage product={cur.id} step={step} /></div>
            <div className="phoneglow" />
          </div>
          <div className="hubtext" key={`t-${cur.id}-${step}`}>
            <span className="hubk">{cur.emoji} {c.name}</span>
            <h2>{st.title}</h2>
            <div className="pw3unlock" style={{ justifyContent: "flex-start" }}>{st.points.map((p) => <span key={p}>✓ {p}</span>)}</div>
            <div className="hubprice"><b>$5</b><small>/week</small><i /><b>$15</b><small>/month</small></div>
            <Link className="btn gold pwcta" href={`/pro/${cur.id}`}>Unlock {c.name} →</Link>
            <div className="pw3dots hubdots">{[0, 1].map((d) => <i key={d} className={d <= step ? "on" : ""} />)}</div>
          </div>
        </div>
      </section>

      <section className="hubgrid">{ORDER.map((o) => <Link key={o.id} href={`/pro/${o.id}`} className="pscard hubcard"><span className="pse">{o.emoji}</span><b>{COPY[o.id].name}</b><small>{o.line}</small><em>$5/wk · $15/mo</em></Link>)}</section>

      <section className="hubtrust">
        <div><span>🔒</span><b>Stripe</b><small>secure checkout</small></div>
        <div><span>🧪</span><b>USDA data</b><small>lab-measured values</small></div>
        <div><span>📱</span><b>Web + apps</b><small>one account everywhere</small></div>
        <div><span>✋</span><b>Cancel any time</b><small>keep access to period end</small></div>
      </section>
    </div>
  );
}
