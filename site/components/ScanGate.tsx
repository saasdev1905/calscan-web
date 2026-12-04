"use client";
import { type ReactNode, useEffect, useState } from "react";
import { Paywall } from "@/components/Paywall";

/** /scan: the sales hero and scanner for subscribers; only the paywall tour for everyone else. */
export function ScanGate({ children }: { children: ReactNode }) {
  const [st, setSt] = useState<{ signedIn: boolean; allowed: boolean } | null>(null);
  useEffect(() => { fetch("/api/v1/scan/status", { credentials: "include", cache: "no-store" }).then((r) => r.json()).then(setSt).catch(() => setSt({ signedIn: false, allowed: false })); }, []);
  if (!st) return <div className="pw2 pwload" aria-busy="true" />;
  if (!st.allowed) return <Paywall product="scan" signedIn={st.signedIn} credits={{ n: 50, price: 9.99, label: "50 scans" }} />;
  return <>{children}</>;
}
