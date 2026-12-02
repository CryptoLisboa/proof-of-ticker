// Display formatting shared by server and client components.

export function usd(n: number | null | undefined, digits = 2): string {
  if (n == null || !Number.isFinite(n)) return "—";
  return "$" + n.toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

export function usdCompact(n: number | null | undefined): string {
  if (n == null || !Number.isFinite(n)) return "—";
  if (Math.abs(n) >= 1e9) return "$" + (n / 1e9).toFixed(2) + "B";
  if (Math.abs(n) >= 1e6) return "$" + (n / 1e6).toFixed(2) + "M";
  if (Math.abs(n) >= 1e3) return "$" + (n / 1e3).toFixed(2) + "K";
  return "$" + n.toFixed(2);
}

export function sizeLabel(n: number): string {
  return "$" + n.toLocaleString("en-US");
}

/** Signed percent from a fraction: 0.0123 -> "+1.23%". */
export function pct(f: number | null | undefined, digits = 2): string {
  if (f == null || !Number.isFinite(f)) return "—";
  const v = f * 100;
  const s = Math.abs(v).toFixed(digits);
  if (Number(s) === 0) return (0).toFixed(digits) + "%";
  return (v > 0 ? "+" : "−") + s + "%";
}

/** "14:45:07 UTC" */
export function utcTime(ms: number | null | undefined): string {
  if (ms == null) return "—";
  return new Date(ms).toISOString().slice(11, 19) + " UTC";
}

/** "2026-12-02 14:45 UTC" */
export function utcStamp(ms: number | null | undefined): string {
  if (ms == null) return "—";
  const iso = new Date(ms).toISOString();
  return iso.slice(0, 10) + " " + iso.slice(11, 16) + " UTC";
}

export function shortMint(m: string): string {
  return m.length > 10 ? `${m.slice(0, 4)}…${m.slice(-4)}` : m;
}
