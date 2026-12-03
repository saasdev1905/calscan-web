"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";

export function ComparePicker({ foods }: { foods: { slug: string; name: string }[] }) {
  const router = useRouter();
  const [a, setA] = useState(foods[0]?.slug ?? ""), [b, setB] = useState(foods[1]?.slug ?? "");
  const go = () => { if (a && b && a !== b) router.push(`/compare/${[a, b].sort().join("-vs-")}`); };
  const sel = (v: string, set: (s: string) => void, label: string) => (
    <label className="cf">{label}<select value={v} onChange={(e) => set(e.target.value)}>{foods.map((f) => <option key={f.slug} value={f.slug}>{f.name}</option>)}</select></label>
  );
  return (
    <div className="card cform" style={{ maxWidth: 720 }}>
      <div className="cpair">{sel(a, setA, "Food A")}{sel(b, setB, "Food B")}</div>
      <button type="button" className="btn gold" onClick={go} disabled={a === b} style={{ justifyContent: "center" }}>Compare →</button>
    </div>
  );
}
