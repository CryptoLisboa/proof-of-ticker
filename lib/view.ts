import "server-only";
import { coingeckoPlan, findStock, marketFigures, solanaTokens } from "./coingecko";
import { checkListed, issuerFor } from "./issuers";
import { busyQuote, quoteBuy } from "./jupiter";
import { effectiveMultiplier, effectivePrice, premium, toUiAmount } from "./math";
import { mintInfos, type MintInfo } from "./solana";
import { DEFAULT_SYMBOL, parseSymbol } from "./symbol";
import { referencePrice } from "./stock-price";
import { SIZES, type QuoteMap, type TickerView, type TokenRow } from "./types";

export * from "./types";

// Assembles everything the page shows for one ticker. Split in two:
// `getTicker` (CoinGecko, RPC, lists, reference: fast) and `getQuotes`
// (Jupiter at three sizes per token: slow under the keyless rate limit).

export { parseSymbol } from "./symbol";

/** Lenient form for callers that already validated: invalid input becomes the default. */
export function normaliseSymbol(raw: string | null | undefined): string {
  const p = parseSymbol(raw);
  return p.ok ? p.symbol : DEFAULT_SYMBOL;
}

export async function getTicker(query: string): Promise<TickerView> {
  const symbol = normaliseSymbol(query);
  const base: TickerView = {
    query: symbol,
    stock: null,
    error: null,
    errorKind: null,
    reference: null,
    referenceReason: null,
    coingecko: { plan: coingeckoPlan(), fetchedAt: null, stale: false, marketError: null },
    tokens: [],
    generatedAt: Date.now(),
  };

  const refP = referencePrice(symbol);

  let stock;
  try {
    stock = await findStock(symbol);
  } catch (err) {
    const ref = await refP;
    return { ...base, ...refFields(ref), error: `CoinGecko unavailable (${errMsg(err)})`, errorKind: "upstream" };
  }
  if (!stock.value) {
    const ref = await refP;
    return { ...base, ...refFields(ref), error: `CoinGecko lists no tokenized stock for ${symbol}`, errorKind: "not-found" };
  }
  base.stock = { id: stock.value.id, name: stock.value.name, symbol: stock.value.symbol.toUpperCase() };

  let tokens;
  try {
    tokens = await solanaTokens(stock.value.id);
  } catch (err) {
    const ref = await refP;
    return { ...base, ...refFields(ref), error: `CoinGecko unavailable (${errMsg(err)})`, errorKind: "upstream" };
  }
  const list = tokens.value.map((t) => ({ t, mint: t.platforms.solana }));
  base.coingecko.fetchedAt = tokens.fetchedAt;
  base.coingecko.stale = stock.stale || tokens.stale;

  const [marketR, infoR, ref] = await Promise.all([
    marketFigures(list.map(({ t, mint }) => ({ coinId: t.id, mint })))
      .then((r) => ({ ok: true as const, r }))
      .catch((err) => ({ ok: false as const, err: errMsg(err) })),
    mintInfos(list.map((x) => x.mint))
      .then((r) => r.value)
      .catch(() => ({}) as Record<string, MintInfo | null>),
    refP,
  ]);
  Object.assign(base, refFields(ref));
  if (marketR.ok) {
    base.coingecko.fetchedAt = marketR.r.fetchedAt;
    base.coingecko.stale ||= marketR.r.stale;
  } else {
    base.coingecko.marketError = marketR.err;
  }

  const nowSec = Date.now() / 1000;
  base.tokens = await Promise.all(
    list.map(async ({ t, mint }): Promise<TokenRow> => {
      const issuer = issuerFor(t.issuer_details?.id);
      const info = infoR[mint] ?? null;
      const list = await checkListed(issuer, mint, info);
      const market = marketR.ok ? (marketR.r.value[mint] ?? null) : null;
      return {
        coinId: t.id,
        symbol: displaySymbol(t.symbol, issuer?.key ?? null),
        name: t.name,
        mint,
        issuer: issuer
          ? {
              key: issuer.key,
              name: issuer.name,
              color: issuer.color,
              sourceUrl: issuer.sourceUrl,
              method: issuer.method,
              limitation: issuer.limitation ?? null,
            }
          : {
              key: null,
              name: t.issuer_details?.name ?? "Unknown issuer",
              color: "#64748b",
              sourceUrl: null,
              method: null,
              limitation: null,
            },
        market,
        decimals: info?.decimals ?? null,
        multiplier: effectiveMultiplier(info?.scaledUi ?? null, nowSec),
        paused: info?.paused ?? false,
        halted: list.state === "on" && list.halted === true,
        list,
        priceDiff: premium(market?.priceUsd ?? null, base.reference?.price ?? null),
      };
    }),
  );
  base.generatedAt = Date.now();
  return base;
}

/** Jupiter quotes for every token at every size, one at a time. */
export async function getQuotes(view: TickerView): Promise<QuoteMap> {
  const out: QuoteMap = {};
  // One call never enqueues more than 3 quotes per token.
  let budget = SIZES.length * view.tokens.length;
  for (const size of SIZES) {
    for (const row of view.tokens) {
      out[row.mint] ??= {};
      if (row.decimals == null) {
        out[row.mint][size] = { ok: false, reason: "Mint unreadable", at: Date.now() };
        continue;
      }
      const q = budget-- > 0 ? await quoteBuy(row.mint, size) : busyQuote();
      if (!q.ok) {
        out[row.mint][size] = { ok: false, reason: q.reason, at: q.at };
        continue;
      }
      const tokensOut = toUiAmount(q.outRaw, row.decimals, row.multiplier);
      const price = effectivePrice(size, tokensOut);
      out[row.mint][size] =
        price == null
          ? { ok: false, reason: "No route", at: q.at }
          : {
              ok: true,
              price,
              tokensOut,
              premium: premium(price, view.reference?.price ?? null),
              route: q.route,
              at: q.at,
            };
    }
  }
  return out;
}

function refFields(ref: Awaited<ReturnType<typeof referencePrice>>) {
  return ref.ok
    ? { reference: ref.ref, referenceReason: null }
    : { reference: null, referenceReason: ref.reason };
}

/** CoinGecko lower-cases symbols; restore the issuer suffix style (NVDAx, NVDAon). */
function displaySymbol(sym: string, issuer: string | null): string {
  const up = sym.toUpperCase();
  if (issuer === "xstocks" && up.endsWith("X")) return up.slice(0, -1) + "x";
  if (issuer === "ondo" && up.endsWith("ON")) return up.slice(0, -2) + "on";
  return up;
}

function errMsg(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}
