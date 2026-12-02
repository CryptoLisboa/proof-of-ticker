# API notes

Date: 2026-12-02

Source: reading the docs pages linked below. Nothing was called live, so no live response was checked. Items marked UNCONFIRMED need a live check before the code relies on them.

## Key findings

- No underlying stock price in CoinGecko. No endpoint found. A third-party price source is needed.
- Analyst is a paid plan ($129/mo, 500 calls/min), but hackathon entrants can request a free Analyst key through the hackathon key form (closes 2026-12-12 23:59 UTC). Build on Demo until it arrives.
- Demo rate limit is documented two ways (100/min and 30/min). UNCONFIRMED. Plan for 30/min.
- Jupiter keyless on the quote route is UNCONFIRMED. The reference says a key is required, but a keyless tier exists.

## 1. Listing tokenized stocks, filtering, contract addresses

| Item | Detail | Source |
|---|---|---|
| RWA endpoints on Demo | `/rwas/list`, `/rwas/markets`, `/rwas/{id}`, `/rwas/issuers/list`, `/rwas/issuers/{id}` | [Demo endpoint overview](https://docs.coingecko.com/demo/reference/endpoint-overview.md) |
| Narrow to one stock | `/rwas/markets` params: `ids`, `names`, `symbols`, `issuer`, `asset_type` (`stock`, `commodity`, `etf`), `per_page` max 250 | [rwas-markets](https://docs.coingecko.com/demo/reference/rwas-markets) |
| Tokens for one stock | `GET /rwas/{id}?tokens=true` returns `tokens[]` with `id, symbol, name, platforms, issuer_details{id,name}` | [rwas-id](https://docs.coingecko.com/demo/reference/rwas-id) |
| Address per chain | `tokens[].platforms` maps chain name to address. Doc example shows only `ethereum`. A `solana` key is implied by the guide, not shown in the reference. UNCONFIRMED | [rwas-id](https://docs.coingecko.com/demo/reference/rwas-id), [RWA data guide](https://www.coingecko.com/learn/tokenized-rwa-data-api-guide) |
| `/rwas/markets` addresses | Not returned | [rwas-markets](https://docs.coingecko.com/demo/reference/rwas-markets) |
| `/rwas/list` filters | `asset_type` only. No chain or issuer filter | [rwas-list](https://docs.coingecko.com/demo/reference/rwas-list) |
| Category route | `/coins/markets?category=<id>` works on Demo, `per_page` max 250, no platforms or addresses in the response | [coins-markets (Demo)](https://docs.coingecko.com/demo/reference/coins-markets) |
| Category ids | `tokenized-stock` confirmed on [category page](https://www.coingecko.com/en/categories/tokenized-stock). Tutorial names `xstocks-ecosystem` and `robinhood-chain-stocks-ecosystem` ([tutorial](https://www.coingecko.com/learn/track-tokenized-stocks-rwa-data)). RWA guide names `tokenized-pre-ipo-stocks`. | [categories list](https://docs.coingecko.com/reference/coins-categories-list) |
| Ondo category | `ondo-tokenized-assets` exists as a [category page](https://www.coingecko.com/en/categories/ondo-tokenized-assets). API id UNCONFIRMED until checked against `/coins/categories/list` | |
| Addresses via `/coins/{id}` | `platforms` (platform id to address) and `detail_platforms` (`contract_address`, `decimal_place`) | [coins-id (Demo)](https://docs.coingecko.com/demo/reference/coins-id) |
| Solana filter | None server-side on any of these. Filter client-side on the `platforms` key | |

Suggested flow:

1. `/rwas/markets?symbols=NVDA` to get the RWA id.
2. `/rwas/{id}?tokens=true` to get tokens and Solana mints.
3. Price each mint with the onchain endpoints (section 2).

UNCONFIRMED: whether xStocks and Ondo both expose a `solana` key for NVDA.

## 2. Solana price, liquidity, 24h volume per mint

| Item | Detail | Source |
|---|---|---|
| Batch tokens | `GET /onchain/networks/solana/tokens/multi/{addresses}` returns `price_usd`, `total_reserve_in_usd`, `volume_usd.h24`. Max 30 addresses (Analyst or above: 50). Page does not label 30 as the Demo limit. | [tokens-multi](https://docs.coingecko.com/demo/reference/tokens-data-contract-addresses) |
| Single token | `GET /onchain/networks/{network}/tokens/{address}`, same fields. `include=top_pools` adds pool details | [token data](https://docs.coingecko.com/demo/reference/token-data-contract-address) |
| Lightweight price | `GET /onchain/simple/networks/{network}/token_price/{addresses}`. Max 30 addresses on Demo, 100 on Analyst or above | [onchain simple price](https://docs.coingecko.com/demo/reference/onchain-simple-price) |
| Simple-price flags | `include_24hr_vol`, `include_total_reserve_in_usd`, `include_market_cap` | [onchain simple price](https://docs.coingecko.com/reference/onchain-simple-price) |
| Per-pool reserve | `GET /onchain/networks/{network}/tokens/{token_address}/pools` returns `reserve_in_usd` and `volume_usd{m5..h24}`. Max 20 pools per page. Paging past 10 pages needs Analyst or above | [token pools](https://docs.coingecko.com/demo/reference/top-pools-contract-address) |
| Field name caveat | Multi-token and token endpoints give `total_reserve_in_usd`. `reserve_in_usd` (singular) is per pool | |
| Tier | Pages are in the Demo spec with the Demo base URL. No paid-only restriction stated | |

### Plans and rate limits

Source: [pricing](https://www.coingecko.com/en/api/pricing.md)

| Plan | Price | Calls/min | Monthly credits |
|---|---|---|---|
| Demo | $0 | 100 | 10k |
| Basic | $35 ($29 annual) | 300 | 100k |
| Analyst | $129 ($103.2 annual) | 500 | 500k |

- Demo conflict: [errors and rate limits](https://docs.coingecko.com/docs/errors-and-rate-limits.md) says "Demo plan: 100 calls/min". Search snippets showed about 30/min for Demo, and one showed Analyst at 300. The pricing page says 100 and 500. UNCONFIRMED. Plan for 30/min.
- Monthly cap: Demo 10k calls/month is tight for a live app. Cache server-side.
- Keyless limits are per IP and shared.
- 429s: no retry-after or backoff guidance in the docs. Failed requests count toward the limit.

## 3. Underlying stock price

| Question | Answer | Source |
|---|---|---|
| CoinGecko API for the underlying price (e.g. NVDA on Nasdaq)? | None documented. The 70-endpoint Demo list has no stock, equity or quote endpoint | [Demo endpoint overview](https://docs.coingecko.com/demo/reference/endpoint-overview.md) |
| `/rwas/{id}` price | `tokenized_market_data.current_price` is the aggregated onchain tokenized market, not the underlying spot market | [rwas-id](https://docs.coingecko.com/demo/reference/rwas-id) |
| CoinGecko's advice | A reference price of the underlying stock is needed from a third-party provider, such as Finnhub | [RWA data guide](https://www.coingecko.com/learn/tokenized-rwa-data-api-guide) |
| `coingecko.com/en/stocks` | Page not fetched, no documented API behind it. UNCONFIRMED | |
| Pro endpoint list | Not checked. Could differ from Demo. Check before any upgrade | [endpoint overview](https://docs.coingecko.com/reference/endpoint-overview.md) |
| Free second source | Finnhub: free plan listed at 60 calls/min with a "Personal Use" license, taken from a search summary. The pricing page returned no plan details | [pricing](https://finnhub.io/pricing) |

- UNCONFIRMED: whether the Finnhub free tier allows a public web app. Read the Terms of Service and pricing page first.
- UNCONFIRMED: whether the Finnhub free tier includes real-time US quotes (`/quote`).

## 4. Demo vs Pro auth and base URLs

| | Demo | Pro (paid, including Analyst) |
|---|---|---|
| Base URL | `https://api.coingecko.com/api/v3` | `https://pro-api.coingecko.com/api/v3` |
| Header | `x-cg-demo-api-key` | `x-cg-pro-api-key` |
| Query alternative | `x_cg_demo_api_key` | `x_cg_pro_api_key` |

Sources: [coins-id Demo](https://docs.coingecko.com/demo/reference/coins-id), [coins-markets Pro](https://docs.coingecko.com/reference/coins-markets), [categories Pro](https://docs.coingecko.com/reference/coins-categories-list), [RWA guide](https://www.coingecko.com/learn/tokenized-rwa-data-api-guide) (Demo keys use the Demo base URL with `x-cg-demo-api-key`, paid plans use the Pro base URL with `x-cg-pro-api-key`).

Implementation: config switch (`COINGECKO_PLAN`) for base URL and header name. Per-call limits change too: 30 to 50 for multi-token, 30 to 100 for simple price.

## 5. Jupiter quotes

Docs host moved: `dev.jup.ag` 301-redirects to `developers.jup.ag`.

| Item | Detail | Source |
|---|---|---|
| Swap V2 quote | `GET https://api.jup.ag/swap/v2/order` with `inputMint`, `outputMint`, `amount` (base units, 100 USDC = `100000000`). Without `taker`: quote only, `transaction: null` | [order reference](https://developers.jup.ag/docs/api-reference/swap/order.md) |
| Response fields | `outAmount`, `priceImpact` (percent; old `priceImpactPct` deprecated), `routePlan`, `router` | [order reference](https://developers.jup.ag/docs/api-reference/swap/order.md) |
| Older quote | `GET https://api.jup.ag/swap/v1/quote` (needs `slippageBps`). Not actively maintained, points to Swap V2. Example sends `x-api-key` | [get-quote](https://developers.jup.ag/docs/swap/get-quote) |
| Ultra | Ultra `/order` and `/execute` map to Swap V2 equivalents, mainly a base URL change | [llms.txt](https://developers.jup.ag/llms.txt) (`ultra-to-order` page) |
| Key | `/swap/v2/order` reference says `x-api-key` header required, key from the [developer portal](https://developers.jup.ag/portal). Setup docs describe a keyless tier. Keyless on `/swap/v2/order` UNCONFIRMED | [setup](https://developers.jup.ag/docs/portal/setup.md) |
| Keyless limit | 0.5 RPS (30/min) | [rate-limits](https://developers.jup.ag/docs/portal/rate-limits.md) |
| Free key limit | 1 RPS (60/min), key required | [rate-limits](https://developers.jup.ag/docs/portal/rate-limits.md) |
| Window and scope | 60-second sliding window, per organisation, not per key | [llms.txt](https://developers.jup.ag/llms.txt) |
| Lite API | `lite-api.jup.ag` is being phased out | [migration](https://developers.jup.ag/docs/portal/migration.md) |

Quote budget: 3 quotes (the $100, $1k and $10k buys) per token times several tokens exceeds 30/min fast. Use a free key (60/min), cache quotes for a few seconds, fetch only on selection.

## Live check (2026-12-02 ~13:40Z, keyless public API)

- `GET https://api.coingecko.com/api/v3/rwas/markets?symbols=NVDA` → 200, one row `id: nvidia`, `asset_type: stock`, `tokenized_market_data.current_price` (aggregated onchain price, not Nasdaq).
- `GET /rwas/nvidia?tokens=true` → 200, 13 tokens; `tokens[].platforms.solana` is present for exactly three:
  - `nvidia-xstock` (xStocks) `Xsc9qvGR1efVDFGLrVsmkzv3qi45LTBjeUKSPmx9qEh`
  - `nvidia-ondo-tokenized-stock` (Ondo Finance) `gEGtLTPNQ7jcg25zTetkbmF7teoDLcrfTnQfmn2ondo`
  - `nvidia-backpack-securities` (Backpack Securities) `NVDAVuiB7hwd3m5Wa1JuHNovPaPG6BH1QNztbKFxNjv`
- This resolves the "solana key UNCONFIRMED" item above: the key name is `solana`.
- `/coins/markets?category=xstocks-ecosystem` → 200 keyless.
- Keyless calls share a per-IP limit; production uses the Demo/Analyst key server-side.

## Live check 2 (2026-12-02 ~13:40-14:10Z, keyless, from the app build)

- CoinGecko `/onchain/networks/solana/tokens/multi/...` and `/onchain/simple/...` → 401 keyless ("Requests without API key are not allowed"). Keyless mode falls back to `/coins/markets?ids=...` (price and volume across all chains, no liquidity).
- Keyless CoinGecko hits 429 after a handful of calls a minute from one IP. The app retries 429 twice (2 s, 6 s), resolves tickers from the cached `/rwas/markets?asset_type=stock&per_page=250` list, and serves the last good value on failure.
- Jupiter `GET /swap/v2/order` works keyless for all three NVDA mints at $100, $1k and $10k. Ondo fills route through `JupiterZ` (RFQ); xStocks and Backpack route through AMMs. Response carries `priceImpactPct`.
- All three NVDA mints are Token-2022 with `scaledUiAmountConfig`. Jupiter `outAmount` is raw; tokens = raw / 10^decimals x effective multiplier (`newMultiplier` once `newMultiplierEffectiveTimestamp` passes). Decimals: NVDAx 8, NVDAon 9, Backpack NVDA 6. With the multiplier the effective prices land within ~0.2% of the CoinGecko price.
- Issuer sources: `https://api.xstocks.fi/api/v1/token` (one page, ~2.7 MB, Solana mints as `svm:<mint>`) and `https://api.backpack.exchange/api/v1/assets` (~2.2 MB). Both exceed Next's 2 MB fetch-cache limit, so the app caches the parsed mint sets in memory.
- Ondo: mint authority of NVDAon is `9foMHsSDq7nMg4WPusSz9eY7tyxyukqborA8GyU5cUxD`, which equals PDA(["mint_authority"], `XzTT4XB8m7sLD2xi6snefSasaswsKCxx5Tifjondogm`) (unit test in `lib/pda.test.ts`).
