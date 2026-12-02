import "server-only";
import { cached, fetchJson, type Cached } from "./cache";
import { createLimiter } from "./limiter";
import type { MarketFigures } from "./types";

// CoinGecko API client (server-side only).
// COINGECKO_PLAN=demo|pro picks base URL and header. With no key the public
// keyless base URL is used; the onchain endpoints answer 401 keyless, so
// Solana price, liquidity and volume then fall back to /coins/markets.

type Plan = "demo" | "pro" | "public";

function config(): { plan: Plan; base: string; headers: Record<string, string> } {
  const key = process.env.COINGECKO_API_KEY?.trim() ?? "";
  const plan = (process.env.COINGECKO_PLAN?.trim().toLowerCase() ?? "") === "pro" ? "pro" : "demo";
  if (!key) return { plan: "public", base: "https://api.coingecko.com/api/v3", headers: {} };
  if (plan === "pro") {
    return { plan, base: "https://pro-api.coingecko.com/api/v3", headers: { "x-cg-pro-api-key": key } };
  }
  return { plan, base: "https://api.coingecko.com/api/v3", headers: { "x-cg-demo-api-key": key } };
}

// At most 2 CoinGecko calls at once, process-wide.
const gl = globalThis as typeof globalThis & { __potCgLimit?: ReturnType<typeof createLimiter> };
const limit = (gl.__potCgLimit ??= createLimiter(2));

/** Retry on 429 with a short backoff (max 2 retries): keyless limits are per IP and shared. */
async function withRetry<T>(fn: () => Promise<T>, delays = [2_000, 6_000]): Promise<T> {
  for (let i = 0; ; i++) {
    try {
      return await fn();
    } catch (err) {
      const is429 = err instanceof Error && /HTTP 429/.test(err.message);
      if (!is429 || i >= delays.length) throw err;
      await new Promise((r) => setTimeout(r, delays[i]));
    }
  }
}

export function coingeckoPlan(): Plan {
  return config().plan;
}

async function cg<T>(path: string, ttlMs: number): Promise<Cached<T>> {
  const { base, headers, plan } = config();
  return cached(`cg:${plan}:${path}`, ttlMs, () => withRetry(() =>
    limit(() => fetchJson<T>(`${base}${path}`, { headers: { accept: "application/json", ...headers } })),
  ));
}

export interface RwaMarket {
  id: string;
  symbol: string;
  name: string;
  asset_type: string;
  image?: string;
}

export interface RwaToken {
  id: string;
  symbol: string;
  name: string;
  platforms: Record<string, string>;
  issuer_details?: { id: string; name: string };
}

interface RwaDetail {
  id: string;
  symbol: string;
  name: string;
  tokens?: RwaToken[];
}

/** All tokenized stocks CoinGecko tracks (for the picker). Cached 1 h. */
export async function listStocks(): Promise<Cached<RwaMarket[]>> {
  return cg<RwaMarket[]>("/rwas/markets?asset_type=stock&per_page=250", 60 * 60_000);
}

/** Resolve a ticker to its RWA row. */
export async function findStock(symbol: string): Promise<Cached<RwaMarket | null>> {
  const sym = symbol.toUpperCase();
  // The picker list (cached 1 h) covers most tickers: reuse it to save a call.
  try {
    const all = await listStocks();
    const hit = all.value.find((m) => m.symbol?.toUpperCase() === sym);
    if (hit) return { ...all, value: hit };
  } catch {
    // fall through to the direct lookup
  }
  const r = await cg<RwaMarket[]>(`/rwas/markets?symbols=${encodeURIComponent(sym)}`, 10 * 60_000);
  const hit =
    r.value.find((m) => m.symbol?.toUpperCase() === sym && m.asset_type === "stock") ??
    r.value.find((m) => m.symbol?.toUpperCase() === sym) ??
    null;
  return { ...r, value: hit };
}

/** Tokenized copies of one stock that have a Solana mint. */
export async function solanaTokens(rwaId: string): Promise<Cached<RwaToken[]>> {
  const r = await cg<RwaDetail>(`/rwas/${encodeURIComponent(rwaId)}?tokens=true`, 10 * 60_000);
  return { ...r, value: (r.value.tokens ?? []).filter((t) => typeof t.platforms?.solana === "string") };
}


interface OnchainMulti {
  data: { attributes: { address: string; price_usd: string | null; total_reserve_in_usd: string | null; volume_usd?: { h24?: string | null } } }[];
}

interface CoinMarket {
  id: string;
  current_price: number | null;
  total_volume: number | null;
}

/** Batch size for market calls: CoinGecko caps multi-token requests at 30. */
const MARKET_BATCH = 30;
const chunk = <T,>(a: T[], n: number): T[][] => Array.from({ length: Math.ceil(a.length / n) }, (_, i) => a.slice(i * n, i * n + n));

const num = (v: unknown): number | null => {
  const n = typeof v === "string" ? Number(v) : typeof v === "number" ? v : NaN;
  return Number.isFinite(n) ? n : null;
};

/**
 * Price, liquidity and 24h volume per Solana mint.
 * With a key: /onchain/networks/solana/tokens/multi (Solana pools only).
 * Keyless: /coins/markets by coin id (price and volume across all chains, no liquidity).
 */
export async function marketFigures(
  tokens: { coinId: string; mint: string }[],
): Promise<Cached<Record<string, MarketFigures>>> {
  if (tokens.length === 0) return { value: {}, fetchedAt: Date.now(), stale: false };
  const out: Record<string, MarketFigures> = {};

  if (config().plan !== "public") {
    let keyedStale = false;
    let keyedFetchedAt = Infinity;
    for (const batch of chunk(tokens.map((t) => t.mint), MARKET_BATCH)) {
      const r = await cg<OnchainMulti>(`/onchain/networks/solana/tokens/multi/${batch.map(encodeURIComponent).join(",")}`, 60_000);
      keyedStale ||= r.stale;
      keyedFetchedAt = Math.min(keyedFetchedAt, r.fetchedAt);
      for (const t of r.value.data ?? []) {
        const a = t.attributes;
        out[a.address] = {
          priceUsd: num(a.price_usd),
          liquidityUsd: num(a.total_reserve_in_usd),
          volume24hUsd: num(a.volume_usd?.h24),
          scope: "solana",
        };
      }
    }
    return { value: out, fetchedAt: Number.isFinite(keyedFetchedAt) ? keyedFetchedAt : Date.now(), stale: keyedStale };
  }

  let stale = false;
  let fetchedAt = Infinity;
  for (const batch of chunk(tokens, MARKET_BATCH)) {
    const ids = batch.map((t) => t.coinId).join(",");
    const r = await cg<CoinMarket[]>(`/coins/markets?vs_currency=usd&ids=${encodeURIComponent(ids)}`, 60_000);
    stale ||= r.stale;
    fetchedAt = Math.min(fetchedAt, r.fetchedAt);
    for (const t of batch) {
      const m = r.value.find((c) => c.id === t.coinId);
      out[t.mint] = {
        priceUsd: num(m?.current_price),
        liquidityUsd: null,
        volume24hUsd: num(m?.total_volume),
        scope: "all-chains",
      };
    }
  }
  return { value: out, fetchedAt: Number.isFinite(fetchedAt) ? fetchedAt : Date.now(), stale };
}
