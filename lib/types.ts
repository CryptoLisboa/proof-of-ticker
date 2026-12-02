// Shared view types (safe to import from client components).

export interface MarketFigures {
  priceUsd: number | null;
  liquidityUsd: number | null;
  volume24hUsd: number | null;
  /** "solana" = Solana pools only (onchain API); "all-chains" = CoinGecko aggregate. */
  scope: "solana" | "all-chains";
}

export type ListStatus =
  | { state: "on"; label: string; note?: string; halted?: boolean; checkedAt: number }
  | { state: "off"; label: string; note?: string; checkedAt: number }
  | { state: "unknown"; label: string; reason: string; checkedAt: number };

export const SIZES = [100, 1_000, 10_000] as const;
export type Size = (typeof SIZES)[number];

export interface IssuerView {
  key: string | null;
  name: string;
  color: string;
  sourceUrl: string | null;
  method: string | null;
  limitation: string | null;
}

export interface TokenRow {
  coinId: string;
  symbol: string;
  name: string;
  mint: string;
  issuer: IssuerView;
  market: MarketFigures | null;
  decimals: number | null;
  multiplier: number;
  paused: boolean;
  /** Issuer marks trading halted. */
  halted: boolean;
  list: ListStatus;
  /** CoinGecko price vs reference, fraction. */
  priceDiff: number | null;
}

export interface Reference {
  price: number;
  asOf: number;
  provider: string;
  providerUrl: string;
}

export interface TickerView {
  query: string;
  stock: { id: string; name: string; symbol: string } | null;
  error: string | null;
  /** "not-found" = no tokenized stock for the ticker; "upstream" = a data source failed. */
  errorKind: "not-found" | "upstream" | null;
  reference: Reference | null;
  referenceReason: string | null;
  coingecko: { plan: string; fetchedAt: number | null; stale: boolean; marketError: string | null };
  tokens: TokenRow[];
  generatedAt: number;
}

export type QuoteCell =
  | { ok: true; price: number; tokensOut: number; premium: number | null; route: string; at: number }
  | { ok: false; reason: string; at: number };

export type QuoteMap = Record<string, Partial<Record<Size, QuoteCell>>>;

