import "server-only";
import { cached, fetchJson } from "./cache";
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

// Queue state lives on globalThis so every module instance in the
// process shares one rate limit.
const q = globalThis as typeof globalThis & { __potJup?: { chain: Promise<unknown>; lastCall: number } };
const state = (q.__potJup ??= { chain: Promise.resolve(), lastCall: 0 });

/** Run `fn` after the previous queued call, at most one call per `gapMs`. */
function throttled<T>(fn: () => Promise<T>): Promise<T> {
  const gapMs = key() ? 1_050 : 2_100;
  const run = async () => {
    const wait = state.lastCall + gapMs - Date.now();
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    state.lastCall = Date.now();
    return fn();
  };
  const p = state.chain.then(run, run);
  state.chain = p.catch(() => undefined);
  return p;
}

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

export async function quoteBuy(outputMint: string, usd: number): Promise<Quote> {
  try {
    const r = await cached(`jup:${outputMint}:${usd}`, QUOTE_TTL_MS, () =>
      throttled(async () => {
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
          outRaw: body.outAmount,
          route: labels.join(" + ") || body.swapType || "Jupiter",
          priceImpactPct: impact == null ? null : Number(impact),
        };
      }),
      0, // quotes must be live: never serve a stale one
    );
    return { ok: true, ...r.value, at: r.fetchedAt };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    const reason = /HTTP 429/.test(msg) ? "Rate limited, retry shortly" : "No route";
    return { ok: false, reason, at: Date.now() };
  }
}
