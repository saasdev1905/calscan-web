"use client";
import { foodEmoji } from "@/lib/emoji";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { SearchHit as Hit } from "@/lib/api";

function Mark({ text, term }: { text: string; term: string }) {
  const i = text.toLowerCase().indexOf(term);
  if (i < 0) return <>{text}</>;
  return <>{text.slice(0, i)}<mark>{text.slice(i, i + term.length)}</mark>{text.slice(i + term.length)}</>;
}

/** Site search over foods, recipes and restaurant items. Enter opens the top hit; "/" focuses it from anywhere. */
export function Search({ placeholder = "search any food: banana, chicken breast, oatmeal", compact = false, hotkey = !compact }: { placeholder?: string; compact?: boolean; hotkey?: boolean }) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<Hit[]>([]);
  const [open, setOpen] = useState(false);
  const [idx, setIdx] = useState(0);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!hotkey) return;
    const onKey = (e: KeyboardEvent) => {
      const t = (document.activeElement?.tagName ?? "").toLowerCase();
      if (e.key === "/" && t !== "input" && t !== "textarea") { e.preventDefault(); input.current?.focus(); }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [hotkey]);

  useEffect(() => {
    const term = q.trim();
    if (!term) { setHits([]); return; }
    const ctrl = new AbortController();
    const t = setTimeout(async () => {
      try {
        const r = await fetch(`/api/v1/search?q=${encodeURIComponent(term)}`, { signal: ctrl.signal });
        const j = await r.json();
        setHits(j.data ?? []); setIdx(0);
      } catch { /* typing faster than the network */ }
    }, 120);
    return () => { clearTimeout(t); ctrl.abort(); };
  }, [q]);

  const go = (href: string) => { setQ(""); setOpen(false); input.current?.blur(); router.push(href); };
  const term = q.trim().toLowerCase();

  return (
    <div className={`cmd${compact ? " compact" : ""}${q ? " typed" : ""}`} role="search">
      <b>&gt;</b><span className="caret" />
      <input ref={input} id={compact ? "hq" : "q"} type="search" autoComplete="off" spellCheck={false} placeholder={placeholder} aria-label="Search foods"
        aria-controls={compact ? "hsres" : "sres"} aria-expanded={open && !!term} value={q}
        onChange={(e) => { setQ(e.target.value); setOpen(true); }}
        onFocus={() => setOpen(true)} onBlur={() => setTimeout(() => setOpen(false), 120)}
        onKeyDown={(e) => {
          if (e.key === "Escape") { setQ(""); input.current?.blur(); return; }
          if (!hits.length) return;
          if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); setIdx((i) => (i + (e.key === "ArrowDown" ? 1 : -1) + hits.length) % hits.length); }
          if (e.key === "Enter") { e.preventDefault(); go(hits[idx].href); }
        }} />
      {hotkey && <kbd>/</kbd>}
      {open && term && (
        <div className="sres" id={compact ? "hsres" : "sres"} role="listbox">
          {hits.length ? hits.map((h, k) => (
            <button key={h.kind + h.id} type="button" role="option" aria-selected={k === idx} className={k === idx ? "act" : ""} onMouseDown={(e) => { e.preventDefault(); go(h.href); }}>
              {h.image ? <img className="coinlogo" src={h.image} alt="" width={32} height={32} /> : <span className="glyph emo">{h.kind === "food" ? foodEmoji(h.id) : h.name[0]}</span>}
              <span style={{ minWidth: 0 }}><b><Mark text={h.name} term={term} /></b><small>{h.sub}</small></span>
              <span className="r">{h.kcal != null ? `${Math.round(h.kcal)} kcal` : ""}<br /><span style={{ color: "var(--muted)" }}>{h.kind === "food" ? "per 100 g" : h.kind === "recipe" ? "per serving" : ""}</span></span>
            </button>
          )) : <div className="empty" style={{ textAlign: "left" }}>No food matches “{q.trim()}”. Try a simpler name like “rice” or “egg”.</div>}
        </div>
      )}
    </div>
  );
}
