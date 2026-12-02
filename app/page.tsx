import Link from "next/link";
import { Suspense } from "react";
import { TokenBoard } from "@/components/TokenBoard";
import { Info, Mark } from "@/components/icons";
import { listStocks } from "@/lib/coingecko";
import { DEFAULT_SYMBOL } from "@/lib/symbol";
import { usd, utcStamp, utcTime } from "@/lib/format";
import { SIZES, getQuotes, getTicker, parseSymbol, type Size, type TickerView } from "@/lib/view";

export const dynamic = "force-dynamic";

type SP = Promise<{ [key: string]: string | string[] | undefined }>;

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

export default async function Page({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const parsed = parseSymbol(first(sp.symbol));
  const inputError = parsed.ok ? null : parsed.error;
  const symbol = parsed.ok ? parsed.symbol : DEFAULT_SYMBOL;
  const sizeParam = Number(first(sp.size));
  const initialSize: Size = (SIZES as readonly number[]).includes(sizeParam) ? (sizeParam as Size) : 1_000;

  const [view, stocks] = await Promise.all([
    inputError ? Promise.resolve(emptyView(first(sp.symbol) ?? "")) : getTicker(symbol),
    listStocks()
      .then((r) => r.value)
      .catch(() => []),
  ]);
  const sym = inputError ? (first(sp.symbol) ?? "").trim().slice(0, 10) : (view.stock?.symbol ?? view.query);

  return (
    <main className="wrap">
      <header className="topbar">
        <Link className="brandmark" href="/">
          <Mark size={20} />
          Proof of Ticker
        </Link>
        <form className="picker" action="/" method="get" role="search">
          <label className="sr" htmlFor="symbol">
            US stock ticker
          </label>
          <input
            id="symbol"
            name="symbol"
            list="stock-list"
            defaultValue={sym}
            placeholder="Ticker, e.g. NVDA"
            autoComplete="off"
            spellCheck={false}
          />
          <datalist id="stock-list">
            {stocks.map((s) => (
              <option key={s.id} value={s.symbol.toUpperCase()}>
                {s.name}
              </option>
            ))}
          </datalist>
          <button type="submit">Show</button>
        </form>
      </header>

      <div className="hero">
        <div className="hero-l">
          <div className="title">
            <span className="avatar">{sym.slice(0, 2)}</span>
            {view.stock?.name ?? sym} <span className="tk">{sym}</span> <span className="chip">Stock</span>
          </div>
          {view.reference ? (
            <>
              <div className="big">{usd(view.reference.price)}</div>
              <div className="stamp">
                <span className="live" />
                Reference price from{" "}
                <a href={view.reference.providerUrl} target="_blank" rel="noopener noreferrer">
                  {view.reference.provider}
                </a>
                , as of {utcStamp(view.reference.asOf)}
              </div>
            </>
          ) : (
            <>
              <div className="big na">Reference price unavailable</div>
              <div className="stamp">
                <span className="live off" />
                {view.referenceReason ?? "Provider error"}. Premium and discount are hidden.
              </div>
            </>
          )}
        </div>
      </div>

      {inputError ? (
        <div className="notice">
          <Info />
          <span>{inputError}.</span>
        </div>
      ) : view.error ? (
        <div className="notice">
          <Info />
          <span>
            {view.errorKind === "not-found"
              ? `No tokenized copies of ${sym} found on CoinGecko. Try another ticker.`
              : `${view.error}. Try again in a minute, or pick another ticker.`}
          </span>
        </div>
      ) : (
        <Suspense key={sym} fallback={<Loading sym={sym} count={view.tokens.length} />}>
          <Quotes view={view} initialSize={initialSize} />
        </Suspense>
      )}

      <footer className="foot">
        <span>
          <a href="https://www.coingecko.com" target="_blank" rel="noopener noreferrer">
            Data provided by CoinGecko
          </a>{" "}
          · Quotes: Jupiter · Issuer checks: xStocks, Backpack, Ondo · Page built {utcTime(view.generatedAt)}
        </span>
        <span>Read-only. No wallet, no orders. Not investment advice.</span>
      </footer>
    </main>
  );
}

function emptyView(query: string): TickerView {
  return {
    query,
    stock: null,
    error: null,
    errorKind: null,
    reference: null,
    referenceReason: "Invalid ticker",
    coingecko: { plan: "", fetchedAt: null, stale: false, marketError: null },
    tokens: [],
    generatedAt: Date.now(),
  };
}

async function Quotes({ view, initialSize }: { view: TickerView; initialSize: Size }) {
  const quotes = await getQuotes(view);
  return <TokenBoard view={view} quotes={quotes} quotedAt={latestQuoteAt(quotes)} initialSize={initialSize} />;
}

function latestQuoteAt(quotes: Awaited<ReturnType<typeof getQuotes>>): number | null {
  let at: number | null = null;
  for (const bySize of Object.values(quotes)) {
    for (const c of Object.values(bySize)) if (c && (at == null || c.at > at)) at = c.at;
  }
  return at;
}

function Loading({ sym, count }: { sym: string; count: number }) {
  return (
    <section className="board" aria-busy="true">
      <div className="board-h">
        <div>
          <h2>What you pay for {sym} on Solana</h2>
          <p>
            Fetching live Jupiter quotes for {count} token{count === 1 ? "" : "s"} at three sizes. Quotes run one at a time to stay
            within the rate limit, so this can take a few seconds.
          </p>
        </div>
      </div>
      <div className="skeleton">
        {Array.from({ length: Math.max(count, 1) + 1 }, (_, i) => (
          <div key={i} />
        ))}
      </div>
    </section>
  );
}
