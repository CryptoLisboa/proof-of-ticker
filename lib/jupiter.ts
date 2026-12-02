import "server-only";
import { fetchJson } from "./cache";
import { evictLru, touch } from "./lru";
import { BUSY, createBoundedQueue } from "./quote-queue";
import { usdcToBaseUnits } from "./math";

// Jupiter Swap V2 quote (no taker = quote only, no transaction).
// Keyless works at 0.5 req/s; a free key gives 1 req/s. Calls go through
// one queue spaced to that rate, and each quote is cached for 15 s.

export const USDC_MINT = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
const ORDER_URL = "https://api.jup.ag/swap/v2/order";
const QUOTE_TTL_MS = 15_000;

function key(): string {
  return process.env.JUPITER_API_KEY?.trim() ?? "";
}

// Queue and quote cache live on globalThis so every module instance in the
// process shares one rate limit. The queue is bounded: when MAX_PENDING
// quotes already wait, new requests get a "busy" cell instead of piling up.
const MAX_PENDING = 30;
const MAX_CACHED = 200;
const BUSY_REASON = "Busy, try again shortly";
const g = globalThis as typeof globalThis & {
  __potJupQueue?: ReturnType<typeof createBoundedQueue>;
  __potJupQuotes?: Map<string, { quote: Quote & { ok: true }; at: number }>;
};
const queue = (g.__potJupQueue ??= createBoundedQueue(MAX_PENDING, () => (key() ? 1_050 : 2_100)));
const recent = (g.__potJupQuotes ??= new Map());

interface OrderResponse {
  outAmount?: string;
  priceImpact?: number | string;
  priceImpactPct?: string;
  swapType?: string;
  routePlan?: { swapInfo?: { label?: string } }[];
  error?: string;
  errorMessage?: string;
}

export type Quote =
  | { ok: true; outRaw: string; route: string; priceImpactPct: number | null; at: number }
  | { ok: false; reason: string; at: number };

async function fetchQuote(outputMint: string, usd: number): Promise<Quote & { ok: true }> {
  const qs = new URLSearchParams({ inputMint: USDC_MINT, outputMint, amount: usdcToBaseUnits(usd) });
  const headers: Record<string, string> = { accept: "application/json" };
  if (key()) headers["x-api-key"] = key();
  const body = await fetchJson<OrderResponse>(`${ORDER_URL}?${qs}`, { headers }, 12_000);
  if (!body.outAmount || body.outAmount === "0") {
    throw new Error(body.errorMessage || body.error || "No route");
  }
  const labels = [...new Set((body.routePlan ?? []).map((p) => p.swapInfo?.label).filter(Boolean))];
  const impact = body.priceImpact ?? body.priceImpactPct;
  return {
    ok: true,
    outRaw: body.outAmount,
    route: labels.join(" + ") || body.swapType || "Jupiter",
    priceImpactPct: impact == null ? null : Number(impact),
    at: Date.now(),
  };
}

export function busyQuote(): Quote {
  return { ok: false, reason: BUSY_REASON, at: Date.now() };
}

/**
 * Order: fresh cached quote (15 s) -> coalesce with an identical in-flight
 * request -> bounded queue (busy cell when full). Never throws.
 */
export async function quoteBuy(outputMint: string, usd: number): Promise<Quote> {
  const k = `${outputMint}:${usd}`;
  const hit = touch(recent, k);
  if (hit && Date.now() - hit.at < QUOTE_TTL_MS) return hit.quote;
  try {
    const r = await queue.run(k, () => fetchQuote(outputMint, usd));
    if (r === BUSY) return busyQuote();
    evictLru(recent, MAX_CACHED);
    recent.set(k, { quote: r, at: r.at });
    return r;
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    const reason = /HTTP 429/.test(msg) ? "Rate limited, retry shortly" : "No route";
    return { ok: false, reason, at: Date.now() };
  }
}
