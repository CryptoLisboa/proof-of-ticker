# Proof of Ticker

Proof of Ticker is a one-page, read-only web app. You pick a US stock, and it lists the tokenized copies of that stock on Solana, found through the CoinGecko API. For each token it shows price, liquidity and 24h volume, live Jupiter quotes for $100, $1k and $10k buys, the premium or discount against the real stock reference price, and whether the token is on its issuer's official list. There is no wallet, no database and no auth. CoinGecko calls run server-side only.

Stack: Next.js (App Router, TypeScript), deployed on Vercel.

Status: in development (hackathon build from 2026-12-01)

Built for the CoinGecko x Superteam "Long Tail" hackathon.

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

All calls run server-side (`lib/coingecko.ts`) through one in-process cache that serves the last good value if a refresh fails.

1. `GET /rwas/markets?symbols=NVDA` resolves the ticker to an RWA id (cached 10 min).
2. `GET /rwas/{id}?tokens=true` lists every tokenized copy; the app keeps those with a `platforms.solana` mint (cached 10 min).
3. With a key: `GET /onchain/networks/solana/tokens/multi/{mints}` gives Solana price, total reserve (liquidity) and 24h volume (cached 60 s). Keyless: `GET /coins/markets?ids=...` gives price and volume across all chains.
4. `GET /rwas/markets?asset_type=stock&per_page=250` fills the ticker picker (cached 1 h).

The table caption and the footer link to CoinGecko with "Data provided by CoinGecko".

## How Solana is used

- **Quotes:** Jupiter Swap V2 `GET /swap/v2/order` (no taker, so quote only) buys each mint with $100, $1,000 and $10,000 USDC. Effective price = USDC in / tokens out. Calls run one at a time at the documented rate and are cached 15 s.
- **Mint accounts:** one `getMultipleAccounts` RPC call reads decimals, the Token-2022 scaled UI multiplier (the scheduled `newMultiplier` once its timestamp passes) and the pause flag. Tokens out = raw amount / 10^decimals x multiplier.
- **Issuer checks** (`lib/issuers.ts`):
  - xStocks: mint appears as a Solana deployment in `https://api.xstocks.fi/api/v1/token`.
  - Backpack: mint appears as a Solana contract in `https://api.backpack.exchange/api/v1/assets`.
  - Ondo: no public machine-readable list (the full list is a file download linked from docs.ondo.finance/addresses), so the app checks that the mint is Token-2022 and that its mint, scaled-amount and pause authorities all equal the `mint_authority` PDA of Ondo's Global Markets program `XzTT4XB8m7sLD2xi6snefSasaswsKCxx5Tifjondogm`, derived in `lib/pda.ts`. This is weaker than a list (a mint creator can assign any authority), and the UI says so. Tokens only come from CoinGecko's mapping, which limits exposure.
- "Best" goes to the cheapest effective price at the selected size among tokens that pass their issuer check. A token that fails gets a caution chip and never gets "Best".
- Reference price: `lib/stock-price.ts` is a provider interface; Finnhub `/quote` is implemented.

## Screenshots

TODO

---

Data provided by [CoinGecko](https://www.coingecko.com)
