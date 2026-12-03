import Link from "next/link";

/** Compact pager: ‹ Prev  1 … 4 5 6 … 30  Next ›, plus "101-200 of 3,000". Never a row of 30 buttons. */
export function Pager({ page, pages, total, per, href }: { page: number; pages: number; total: number; per: number; href: (p: number) => string }) {
  if (pages <= 1) return null;
  const set = new Set([1, pages, page - 1, page, page + 1].filter((p) => p >= 1 && p <= pages));
  const nums = [...set].sort((a, b) => a - b);
  const items: (number | "gap")[] = [];
  nums.forEach((n, i) => { if (i && n - nums[i - 1] > 1) items.push("gap"); items.push(n); });
  const from = (page - 1) * per + 1, to = Math.min(total, page * per);
  return (
    <div className="pagerwrap">
      <span className="pagerinfo">{from.toLocaleString("en-US")}–{to.toLocaleString("en-US")} of {total.toLocaleString("en-US")} coins</span>
      <nav className="pager" aria-label="Pages">
        {page > 1 ? <Link href={href(page - 1)} rel="prev" className="pnav">‹ Prev</Link> : <span className="pnav off" aria-hidden="true">‹ Prev</span>}
        {items.map((it, i) => it === "gap" ? <span key={`g${i}`} className="pgap" aria-hidden="true">…</span>
          : <Link key={it} href={href(it)} aria-current={it === page ? "page" : undefined} aria-label={`Page ${it}`}>{it}</Link>)}
        {page < pages ? <Link href={href(page + 1)} rel="next" className="pnav">Next ›</Link> : <span className="pnav off" aria-hidden="true">Next ›</span>}
      </nav>
    </div>
  );
}
