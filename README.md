# Proof of Ticker

Proof of Ticker is a one-page, read-only web app. You pick a US stock, and it lists the tokenized copies of that stock on Solana, found through the CoinGecko API. For each token it shows price, liquidity and 24h volume, live Jupiter quotes for $100, $1k and $10k buys, the premium or discount against the real stock reference price, and whether the token is on its issuer's official list. There is no wallet, no database and no auth. CoinGecko calls run server-side only.

Live: https://proof-of-ticker.vercel.app

Stack: Next.js (App Router, TypeScript), deployed on Vercel.

Status: live, hackathon build from 2026-12-01. Without the optional API keys the page runs on public endpoints: the first load of a ticker can take about 20 seconds while Jupiter quotes queue.

Built for the CoinGecko x Superteam "Long Tail" hackathon.

## Screenshots

NVDA, live page (light):

![NVDA on Proof of Ticker, light](docs/screenshots/desktop.png)

Dark mode and mobile:

<img src="docs/screenshots/desktop-dark.png" alt="NVDA, dark" width="68%"> <img src="docs/screenshots/mobile.png" alt="NVDA, mobile" width="28%">

## Setup

```bash
npm install
cp .env.example .env.local   # fill in what you have; every key is optional
npm run dev                  # http://localhost:3000/?symbol=NVDA
```

Scripts: `npm run typecheck`, `npm run lint`, `npm run build`, `npm test` (price math unit tests).

| Variable | Without it |
|---|---|
| `COINGECKO_API_KEY` + `COINGECKO_PLAN` (`demo` or `pro`) | Keyless public API. Token discovery works; the onchain endpoints answer 401, so price and 24h volume come from `/coins/markets` (all chains) and liquidity shows "—". |
| `JUPITER_API_KEY` | Keyless Jupiter (0.5 req/s). Quotes still load, one every ~2 s. |
| `STOCK_PRICE_API_KEY` (Finnhub) | "Reference price unavailable"; premium and discount columns are hidden. |
| `SOLANA_RPC_URL` | Public mainnet RPC. |

All keys are read on the server only. `.env.local` is gitignored.

## How CoinGecko API is used

All calls run server-side (`lib/coingecko.ts`) with at most 2 in flight and at most 2 retries on HTTP 429, through one in-process LRU cache that serves the last good value if a refresh fails.

1. `GET /rwas/markets?symbols=NVDA` resolves the ticker to an RWA id (cached 10 min).
2. `GET /rwas/{id}?tokens=true` lists every tokenized copy; the app keeps those with a `platforms.solana` mint (cached 10 min).
3. With a key: `GET /onchain/networks/solana/tokens/multi/{mints}` gives Solana price, total reserve (liquidity) and 24h volume (cached 60 s; mints are requested in batches of 30). Keyless: `GET /coins/markets?ids=...` gives price and volume across all chains.
4. `GET /rwas/markets?asset_type=stock&per_page=250` fills the ticker picker (cached 1 h).

The table caption and the footer link to CoinGecko with "Data provided by CoinGecko".

## How Solana is used

- **Quotes:** Jupiter Swap V2 `GET /swap/v2/order` (no taker, so quote only) buys each mint with $100, $1,000 and $10,000 USDC. Effective price = USDC in / tokens out. Calls run one at a time at the documented rate, are cached 15 s, and identical in-flight requests share one call. The queue holds at most 30 pending quotes; beyond that a cell shows "Busy, try again shortly". One page or API call asks for at most 3 quotes per token.
- **Mint accounts:** one `getMultipleAccounts` RPC call reads decimals, the Token-2022 scaled UI multiplier (the scheduled `newMultiplier` once its timestamp passes) and the pause flag. Tokens out = raw amount / 10^decimals x multiplier.
- **Issuer checks** (`lib/issuers.ts`):
  - xStocks: mint appears as a Solana deployment in `https://api.xstocks.fi/api/v1/token`.
  - Backpack: mint appears as a Solana contract in `https://api.backpack.exchange/api/v1/assets`.
  - Ondo: mint appears in the Solana column of the mint list that docs.ondo.finance/addresses links (a CSV hosted on Dropbox, not an Ondo API, not versioned). If that file cannot be fetched, the app falls back to an on-chain check: Token-2022 mint whose mint, scaled-amount and pause authorities are all present and equal to the `mint_authority` PDA of Ondo's Global Markets program `XzTT4XB8m7sLD2xi6snefSasaswsKCxx5Tifjondogm` (`lib/pda.ts`). The fallback is weaker (a mint creator can assign any authority), and the chip then reads "Ondo on-chain match" instead of "Ondo list" (a failed fallback shows the "list unavailable" note on the off chip).
- "Best" goes to the cheapest effective price at the selected size among tokens in view that pass their issuer check and are neither paused nor marked trading-halted. A token that fails, is paused or is halted gets a caution chip and never gets "Best"; an unknown check gets a softer note.
- Reference price: `lib/stock-price.ts` is a provider interface; Finnhub `/quote` is implemented.

## Screenshots

TODO

---

Data provided by [CoinGecko](https://www.coingecko.com)
