/** The CalScan mascot (public/mascot.png), rounded like an app icon. */
export function Logo({ size = 32, label = false }: { size?: number; label?: boolean }) {
  return <img src="/mascot.png" width={size} height={size} alt={label ? "CalScan" : ""} aria-hidden={label ? undefined : true} style={{ width: size, height: size, borderRadius: size * 0.28, boxShadow: "0 0 0 1px var(--gold-line)", flex: "none", display: "block" }} />;
}
