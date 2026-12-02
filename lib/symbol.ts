// Ticker input handling (pure).
export const DEFAULT_SYMBOL = "NVDA";

export type ParsedSymbol =
  | { ok: true; symbol: string; defaulted: boolean }
  | { ok: false; error: string };

/** Empty input falls back to the default; anything else must be a valid ticker. */
export function parseSymbol(raw: string | null | undefined): ParsedSymbol {
  const s = (raw ?? "").trim().toUpperCase();
  if (s === "") return { ok: true, symbol: DEFAULT_SYMBOL, defaulted: true };
  if (/^[A-Z][A-Z0-9.\-]{0,9}$/.test(s)) return { ok: true, symbol: s, defaulted: false };
  return { ok: false, error: "Invalid ticker: use 1 to 10 letters, digits, dots or dashes, starting with a letter" };
}
