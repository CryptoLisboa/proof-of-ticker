// Pure board rules shared by the UI and tests.
import type { TokenRow } from "./types";

type Rowish = Pick<TokenRow, "paused" | "halted" | "list">;

/** Only a listed, unpaused, not-halted token may ever be "Best". */
export function eligibleForBest(t: Rowish): boolean {
  return t.list.state === "on" && !t.paused && !t.halted;
}

/** Strong caution: paused, halted, or not on the issuer list. */
export function strongCaution(t: Rowish): boolean {
  return t.paused || t.halted || t.list.state === "off";
}

/** Best among visible rows only. `price` returns null when there is no quote. */
export function pickBest<T extends Rowish>(rows: T[], price: (t: T) => number | null): T | null {
  let b: T | null = null;
  let bp = Infinity;
  for (const t of rows) {
    if (!eligibleForBest(t)) continue;
    const p = price(t);
    if (p != null && p < bp) {
      b = t;
      bp = p;
    }
  }
  return b;
}
