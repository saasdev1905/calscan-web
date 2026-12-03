import Link from "next/link";
import { Search } from "@/components/Search";

export default function NotFound() {
  return (
    <div className="gutter page"><div className="wrap" style={{ paddingBlock: "64px", maxWidth: 640 }}>
      <div className="eyebrow">error_404</div>
      <h1 style={{ fontSize: "clamp(32px,5vw,52px)" }}>We could not find that page.</h1>
      <p className="lead">That food, product or recipe may have been renamed or does not have a page yet. Search below, or browse all foods.</p>
      <Search hotkey={false} />
      <div className="hcta"><Link className="btn gold" href="/calories">All foods</Link><Link className="btn ghost" href="/">Home</Link></div>
    </div></div>
  );
}
