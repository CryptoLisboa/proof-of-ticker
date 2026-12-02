"use client";

import { useState } from "react";
import { Caret, Check, Info, SolanaDot, Warn } from "./icons";
import { pct, shortMint, sizeLabel, usd, usdCompact, utcTime } from "@/lib/format";
import { pickBest, strongCaution } from "@/lib/board-logic";
import { extraCost } from "@/lib/math";
import { SIZES, type QuoteCell, type QuoteMap, type Size, type TickerView, type TokenRow } from "@/lib/types";

type Filter = "all" | "on" | "off";

const CG_LINK = (
  <a href="https://www.coingecko.com" target="_blank" rel="noopener noreferrer">
    Data provided by CoinGecko
  </a>
);

function initials(name: string): string {
  const parts = name.replace(/[^A-Za-z ]/g, " ").split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? "?") + (parts[1]?.[0] ?? parts[0]?.[1] ?? "")).toUpperCase();
}

function Direction({ f }: { f: number | null }) {
  if (f == null) return <span className="muted">—</span>;
  const down = f < 0;
  return (
    <span className={`dir ${down ? "down" : "up"}`}>
      <Caret down={down} />
      {pct(Math.abs(f)).replace(/^[+−]/, "")}
    </span>
  );
}

function ListChip({ row }: { row: TokenRow }) {
  const l = row.list;
  if (l.state === "on") {
    const tip = [row.issuer.method, l.note].filter(Boolean).join(" ");
    return (
      <span className="chip ok" data-tip={tip || undefined} tabIndex={tip ? 0 : undefined}>
        <Check />
        {l.label}
      </span>
    );
  }
  if (l.state === "off") {
    return (
      <span className="chip caution" data-tip={row.issuer.method ?? undefined} tabIndex={0}>
        <Warn />
        {l.label}
      </span>
    );
  }
  return (
    <span className="chip" data-tip={l.reason} tabIndex={0}>
      {l.label}
    </span>
  );
}

function PayCell({ cell, size, hasRef }: { cell: QuoteCell | undefined; size: number; hasRef: boolean }) {
  if (!cell) return <span className="muted">—</span>;
  if (!cell.ok) {
    return (
      <span className="pay">
        <b className="muted">{cell.reason}</b>
        <small>Jupiter, {utcTime(cell.at)}</small>
      </span>
    );
  }
  const extra = extraCost(cell.premium, size);
  return (
    <span className="pay" data-tip={`Route: ${cell.route}. ${cell.tokensOut.toFixed(4)} tokens for ${sizeLabel(size)} USDC.`} tabIndex={0}>
      {hasRef && cell.premium != null ? (
        <>
          <b>{pct(cell.premium)}</b>
          <small>
            {usd(cell.price)} each · {extra != null && extra >= 0 ? `${usd(extra)} extra` : `${usd(Math.abs(extra ?? 0))} saved`}
          </small>
        </>
      ) : (
        <>
          <b>{usd(cell.price)}</b>
          <small>per share, all in</small>
        </>
      )}
    </span>
  );
}

export function TokenBoard({
  view,
  quotes,
  quotedAt,
  initialSize,
}: {
  view: TickerView;
  quotes: QuoteMap;
  quotedAt: number | null;
  initialSize: Size;
}) {
  const [size, setSize] = useState<Size>(initialSize);
  const [filter, setFilter] = useState<Filter>("all");
  const sym = view.stock?.symbol ?? view.query;
  const hasRef = view.reference != null;

  const listed = view.tokens.filter((t) => t.list.state === "on");
  const notListed = view.tokens.filter((t) => t.list.state !== "on");

  const priceAt = (t: TokenRow, s: Size) => {
    const c = quotes[t.mint]?.[s];
    return c && c.ok ? c.price : null;
  };
  // "Best" only goes to a token on its issuer's list that is not paused or
  // halted, and only among the rows in view.
  const bestAmong = (rows: TokenRow[], s: Size): TokenRow | null => pickBest(rows, (t) => priceAt(t, s));
  const bestAt = (s: Size): TokenRow | null => bestAmong(listed, s);

  const shown = filter === "off" ? [] : listed;
  const shownOff = filter === "on" ? [] : notListed;
  const best = bestAmong(shown, size);
  const bestCell = best ? (quotes[best.mint]?.[size] as Extract<QuoteCell, { ok: true }>) : null;
  const scope = view.tokens.find((t) => t.market)?.market?.scope ?? null;

  const colCount = hasRef ? 10 : 9;

  return (
    <section className="board" aria-labelledby="board-h">
      <div className="board-h">
        <div>
          <h2 id="board-h">What you pay for {sym} on Solana</h2>
          <p>
            Live Jupiter quotes at your order size{hasRef ? `, compared with the ${view.reference!.provider} price of the stock` : ""}, and
            each mint checked against its issuer&apos;s own source.
          </p>
        </div>
        <div className="controls">
          <span className="lab" id="size-lab">
            You buy
          </span>
          <div className="seg" role="group" aria-labelledby="size-lab">
            {SIZES.map((s) => (
              <button key={s} type="button" aria-pressed={s === size} onClick={() => setSize(s)}>
                {sizeLabel(s)}
              </button>
            ))}
          </div>
          <div className="seg" role="group" aria-label="Filter by issuer list">
            {(
              [
                ["all", "All"],
                ["on", "On issuer list"],
                ["off", "Not on list"],
              ] as const
            ).map(([k, label]) => (
              <button key={k} type="button" aria-pressed={filter === k} onClick={() => setFilter(k)}>
                {label}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="summary" aria-live="polite">
        {best && bestCell ? (
          <>
            <span className="lab">Best buy at {sizeLabel(size)}</span>
            <span className="tok">
              <span className="avatar sm" style={{ background: best.issuer.color }}>
                {initials(best.issuer.name)}
              </span>
              <b>{best.symbol}</b>
              <small>{best.issuer.name}</small>
            </span>
            <span className="chip ok">
              <Check />
              On issuer list
            </span>
            <span className="bar" />
            {hasRef && bestCell.premium != null ? (
              <span>
                <b>{pct(bestCell.premium)}</b> vs the stock, {usd(bestCell.price)} per share
                {(() => {
                  const e = extraCost(bestCell.premium, size);
                  return e == null ? null : (
                    <>
                      , about <b>{usd(Math.abs(e))}</b> {e >= 0 ? "extra" : "saved"} on {sizeLabel(size)}
                    </>
                  );
                })()}
              </span>
            ) : (
              <span>
                <b>{usd(bestCell.price)}</b> per share, all in
              </span>
            )}
            <span className="bar" />
            <span className="muted">Quoted {utcTime(bestCell.at)}</span>
          </>
        ) : (
          <span className="muted">
            {view.tokens.length === 0
              ? `No Solana copies of ${sym} found.`
              : filter === "off"
              ? "No listed token in view."
              : `No quote at ${sizeLabel(size)} for a token on its issuer's list right now.`}
          </span>
        )}
      </div>

      <div className="scroller">
        <table className="grid">
          <caption>
            Token list, prices, liquidity and volume: {CG_LINK}
            {scope === "all-chains" ? " (keyless mode: price and volume across all chains, no liquidity)" : " (Solana pools)"}, as
            of {utcTime(view.coingecko.fetchedAt)}
            {view.coingecko.stale ? " (cached, refresh failed)" : ""}. Quotes: Jupiter, as of {utcTime(quotedAt)}.
          </caption>
          <thead>
            <tr>
              <th style={{ width: 28 }}>#</th>
              <th>Token</th>
              <th>Chain</th>
              <th>Issuer</th>
              <th className="num">Price</th>
              {hasRef && <th className="num">Diff vs stock</th>}
              <th className="num focus">
                <span
                  className="hint"
                  tabIndex={0}
                  data-tip={
                    hasRef
                      ? "Jupiter quote to buy with this much USDC: USDC in divided by tokens out, against the stock price. Fees and spread included."
                      : "Jupiter quote to buy with this much USDC: USDC in divided by tokens out. Fees and spread included."
                  }
                >
                  You pay at {sizeLabel(size)}
                  <Info />
                </span>
              </th>
              <th className="num">Liquidity</th>
              <th className="num">24h Volume</th>
              <th>On issuer list</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((t, i) => (
              <Row key={t.mint} t={t} n={i + 1} size={size} quotes={quotes} hasRef={hasRef} isBest={t === best} />
            ))}
            {filter === "on" && shown.length === 0 && (
              <tr className="quiet">
                <td />
                <td className="empty" colSpan={colCount - 1}>
                  No token here passed its issuer check.
                </td>
              </tr>
            )}
            {filter !== "on" && (
              <tr className="band">
                <td />
                <td colSpan={colCount - 1}>Not on an issuer list, or the check could not run</td>
              </tr>
            )}
            {shownOff.map((t, i) => (
              <Row key={t.mint} t={t} n={shown.length + i + 1} size={size} quotes={quotes} hasRef={hasRef} isBest={false} />
            ))}
            {filter !== "on" && shownOff.length === 0 && (
              <tr className="quiet">
                <td />
                <td className="empty" colSpan={colCount - 1}>
                  Every Solana copy of {sym} that CoinGecko maps passed its issuer check.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <div className="lower">
        <div>
          <div className="lower-h">
            <b>Cost at each size</b>
            <span className="muted">{hasRef ? "vs the stock price" : "price per share, all in"}</span>
          </div>
          <table className="grid compact">
            <thead>
              <tr>
                <th>Token</th>
                {SIZES.map((s) => (
                  <th key={s} className={`num${s === size ? " sel" : ""}`}>
                    {sizeLabel(s)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {view.tokens.map((t) => (
                <tr key={t.mint}>
                  <td>
                    <span className="tok">
                      <span className="avatar sm" style={{ background: t.issuer.color }}>
                        {initials(t.issuer.name)}
                      </span>
                      <b>{t.symbol}</b>
                      <small>{t.issuer.name}</small>
                    </span>
                  </td>
                  {SIZES.map((s) => {
                    const c = quotes[t.mint]?.[s];
                    const win = bestAt(s) === t;
                    return (
                      <td key={s} className={`num${s === size ? " sel" : ""}${win ? " win" : ""}`}>
                        {!c ? "—" : !c.ok ? <span className="muted">{c.reason}</span> : hasRef && c.premium != null ? pct(c.premium) : usd(c.price)}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div>
          {view.tokens.filter(strongCaution).map((t) => (
            <div className="caution-box" key={t.mint}>
              <Warn />
              <span>
                <b>{t.symbol}</b> ({shortMint(t.mint)}) {cautionText(t)} It never gets a &ldquo;Best&rdquo; tag here. Check the mint before
                you buy.
              </span>
            </div>
          ))}
          {view.tokens
            .filter((t) => !strongCaution(t) && t.list.state === "unknown")
            .map((t) => (
              <div className="notice" key={t.mint} style={{ marginBottom: 16 }}>
                <Info />
                <span>
                  <b>{t.symbol}</b> ({shortMint(t.mint)}): the {t.issuer.name} check could not run{t.list.state === "unknown" ? ` (${t.list.reason})` : ""}.
                  It never gets a &ldquo;Best&rdquo; tag until it passes.
                </span>
              </div>
            ))}
          {!hasRef && (
            <div className="notice" style={{ marginBottom: 16 }}>
              <Info />
              <span>
                Reference price unavailable{view.referenceReason ? ` (${view.referenceReason})` : ""}, so premium and discount columns are
                hidden. Prices shown are what you pay per share.
              </span>
            </div>
          )}
          <ul className="method">
            {dedupeIssuers(view.tokens).map((iss) => (
              <li key={iss.name}>
                <b>{iss.name}:</b> {iss.method ?? "No official list source configured for this issuer."}{" "}
                {iss.limitation ? <span>{iss.limitation} </span> : null}
                {iss.sourceUrl ? (
                  <a href={iss.sourceUrl} target="_blank" rel="noopener noreferrer">
                    Source
                  </a>
                ) : null}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}

function cautionText(t: TokenRow): string {
  const parts: string[] = [];
  if (t.paused) parts.push("is paused");
  if (t.halted) parts.push("is marked trading halted by its issuer");
  if (t.list.state === "off") parts.push(`is labelled ${t.issuer.name} but is not on the issuer's list`);
  return parts.join(", and ") + ".";
}

function dedupeIssuers(rows: TokenRow[]) {
  const seen = new Map<string, TokenRow["issuer"]>();
  for (const r of rows) if (!seen.has(r.issuer.name)) seen.set(r.issuer.name, r.issuer);
  return [...seen.values()];
}

function Row({
  t,
  n,
  size,
  quotes,
  hasRef,
  isBest,
}: {
  t: TokenRow;
  n: number;
  size: Size;
  quotes: QuoteMap;
  hasRef: boolean;
  isBest: boolean;
}) {
  const m = t.market;
  return (
    <tr>
      <td>{n}</td>
      <td>
        <span className="tok">
          <span className="avatar sm" style={{ background: t.issuer.color }}>
            {initials(t.issuer.name)}
          </span>
          <b title={t.name}>{t.symbol}</b>
          <small className="dotted left" data-tip={`Mint ${t.mint}`} tabIndex={0}>
            {shortMint(t.mint)}
          </small>
          {isBest && <span className="best">Best at {sizeLabel(size)}</span>}
          {t.paused && <span className="chip caution">Paused</span>}
          {t.halted && <span className="chip caution">Trading halted</span>}
        </span>
      </td>
      <td>
        <span className="chip">
          <SolanaDot />
          Solana
        </span>
      </td>
      <td>
        <span className="tok">
          <span className="swatch" style={{ background: t.issuer.color }} />
          {t.issuer.name}
        </span>
      </td>
      <td className="num">{usd(m?.priceUsd)}</td>
      {hasRef && (
        <td className="num">
          <Direction f={t.priceDiff} />
        </td>
      )}
      <td className="num focus">
        <PayCell cell={quotes[t.mint]?.[size]} size={size} hasRef={hasRef} />
      </td>
      <td className="num">{m?.scope === "solana" ? usdCompact(m.liquidityUsd) : <span className="muted" title="Needs a CoinGecko API key">—</span>}</td>
      <td className="num">{usdCompact(m?.volume24hUsd)}</td>
      <td>
        <ListChip row={t} />
      </td>
    </tr>
  );
}
