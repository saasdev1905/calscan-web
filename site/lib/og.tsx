import { ImageResponse } from "next/og";
import { readFile } from "node:fs/promises";
import { join } from "node:path";

export const OG_SIZE = { width: 1200, height: 630 };

/** Shared social card: dark green, lime accent, the mascot, a big number when there is one. */
export async function ogCard(opts: { eyebrow: string; title: string; big?: string; unit?: string; sub?: string }) {
  let mascot = "";
  try { mascot = `data:image/png;base64,${(await readFile(join(process.cwd(), "public", "mascot.png"))).toString("base64")}`; } catch {}
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", background: "linear-gradient(135deg,#012C1C 0%,#053A26 100%)", color: "#F3F7EE", fontFamily: "Helvetica, Arial, sans-serif", padding: 64, position: "relative" }}>
        <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", width: 740 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 18, fontSize: 28, color: "#D0DF43", letterSpacing: 1 }}>
            <span style={{ display: "flex", width: 14, height: 14, borderRadius: 7, background: "#D0DF43" }} />
            {opts.eyebrow}
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
            <div style={{ display: "flex", width: 740, fontSize: opts.title.length > 36 ? 48 : 60, fontWeight: 800, lineHeight: 1.08, letterSpacing: -1.5, flexWrap: "wrap" }}>{opts.title}</div>
            {opts.big && <div style={{ display: "flex", alignItems: "baseline", gap: 12 }}><span style={{ fontSize: 112, fontWeight: 800, color: "#D0DF43", letterSpacing: -4, lineHeight: 1 }}>{opts.big}</span><span style={{ fontSize: 34, color: "#B9C7B3" }}>{opts.unit ?? ""}</span></div>}
            {opts.sub && <div style={{ display: "flex", width: 740, fontSize: 26, color: "#B9C7B3", flexWrap: "wrap" }}>{opts.sub}</div>}
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 14, fontSize: 30, fontWeight: 700 }}>CalScan <span style={{ color: "#B9C7B3", fontWeight: 400, fontSize: 24 }}>calscanai.app</span></div>
        </div>
        {mascot && <img src={mascot} width={300} height={300} style={{ position: "absolute", right: 64, top: 165, borderRadius: 64 }} alt="" />}
      </div>
    ),
    { ...OG_SIZE },
  );
}
