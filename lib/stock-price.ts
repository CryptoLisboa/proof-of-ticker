import "server-only";
import { cached, fetchJson } from "./cache";

// Reference price of the underlying stock. CoinGecko has no endpoint for
// it, so this is a pluggable provider. Finnhub /quote is implemented; it
// needs STOCK_PRICE_API_KEY. Without a key or on failure the page shows
// "Reference price unavailable" and hides the premium columns.

export interface ReferencePrice {
  price: number;
  /** Epoch ms of the provider's quote time. */
  asOf: number;
  provider: string;
  providerUrl: string;
}

export interface StockPriceProvider {
  name: string;
  configured(): boolean;
  quote(symbol: string): Promise<ReferencePrice>;
}

interface FinnhubQuote {
  c?: number;
  t?: number;
}

export const finnhub: StockPriceProvider = {
  name: "Finnhub",
  configured: () => Boolean(process.env.STOCK_PRICE_API_KEY?.trim()),
  async quote(symbol) {
    const token = process.env.STOCK_PRICE_API_KEY?.trim() ?? "";
    const r = await cached(`finnhub:${symbol}`, 30_000, async () => {
      const body = await fetchJson<FinnhubQuote>(
        `https://finnhub.io/api/v1/quote?symbol=${encodeURIComponent(symbol)}`,
        { headers: { "X-Finnhub-Token": token } },
      );
      // Finnhub answers c=0 for unknown symbols.
      if (!body.c || body.c <= 0) throw new Error("No quote for symbol");
      return { price: body.c, asOf: body.t ? body.t * 1000 : Date.now() };
    }, 0);
    return { ...r.value, provider: "Finnhub", providerUrl: "https://finnhub.io" };
  },
};

export type ReferenceResult =
  | { ok: true; ref: ReferencePrice }
  | { ok: false; reason: string };

export async function referencePrice(symbol: string, provider: StockPriceProvider = finnhub): Promise<ReferenceResult> {
  if (!provider.configured()) return { ok: false, reason: "No stock price key configured" };
  try {
    return { ok: true, ref: await provider.quote(symbol) };
  } catch (err) {
    return { ok: false, reason: err instanceof Error ? err.message : "Provider error" };
  }
}
