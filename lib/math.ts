// Pure price math. No I/O, so it can be unit tested with node:test.

export const USDC_DECIMALS = 6;

/** Token-2022 scaled UI amount state, as read from the mint account. */
export interface ScaledUi {
  multiplier: number;
  newMultiplier: number;
  /** Unix seconds; 0 when no change is scheduled. */
  newMultiplierEffectiveTimestamp: number;
}

/**
 * The multiplier that applies at `nowSec`. A scheduled `newMultiplier`
 * takes over once its timestamp has passed; reading `multiplier` alone
 * gives wrong prices around splits and dividend accruals.
 */
export function effectiveMultiplier(s: ScaledUi | null, nowSec: number): number {
  if (!s) return 1;
  const ts = s.newMultiplierEffectiveTimestamp;
  if (ts > 0 && nowSec >= ts && Number.isFinite(s.newMultiplier) && s.newMultiplier > 0) {
    return s.newMultiplier;
  }
  return Number.isFinite(s.multiplier) && s.multiplier > 0 ? s.multiplier : 1;
}

/** Raw base units (string or bigint) to a UI amount, applying the scaled UI multiplier. */
export function toUiAmount(raw: string | bigint, decimals: number, multiplier = 1): number {
  const n = typeof raw === "bigint" ? raw : BigInt(raw);
  const whole = Number(n) / 10 ** decimals;
  return whole * multiplier;
}

/** USDC amount in whole dollars to USDC base units. */
export function usdcToBaseUnits(usd: number): string {
  return BigInt(Math.round(usd * 10 ** USDC_DECIMALS)).toString();
}

/**
 * Effective price paid per token: USDC spent divided by tokens received.
 * Returns null when nothing would be received.
 */
export function effectivePrice(usdcIn: number, tokensOut: number): number | null {
  if (!(usdcIn > 0) || !(tokensOut > 0)) return null;
  return usdcIn / tokensOut;
}

/**
 * Premium (positive) or discount (negative) of `price` over `reference`,
 * as a fraction (0.01 = 1%). Null when either side is missing.
 */
export function premium(price: number | null, reference: number | null): number | null {
  if (price == null || reference == null || !(reference > 0) || !(price > 0)) return null;
  return price / reference - 1;
}

/** Dollars paid over the reference on an order of `size` dollars. */
export function extraCost(prem: number | null, size: number): number | null {
  if (prem == null) return null;
  return size * (prem / (1 + prem));
}

/** Index of the lowest positive number in `prices`, or -1 when there is none. */
export function cheapestIndex(prices: (number | null)[]): number {
  let best = -1;
  for (let i = 0; i < prices.length; i++) {
    const p = prices[i];
    if (p == null || !(p > 0)) continue;
    if (best === -1 || p < (prices[best] as number)) best = i;
  }
  return best;
}
