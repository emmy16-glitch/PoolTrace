# PoolTrace

**PoolTrace flags anomalous Solana liquidity records before they distort pool rankings.**

PoolTrace is a read-only Solana DEX liquidity-intelligence workspace. It compares raw and rankable provider-reported TVL, scans supported liquidity additions and removals, and links observations to on-chain transaction evidence. It does not connect wallets, sign transactions, trade, or take custody.

## The $456M illusion — verified historical case study

At **7 Dec 2026, 19:30 WAT**, a GeckoTerminal API v2 response contained 20 Solana pools with **$483.59M raw provider-reported TVL**. One flagged **USDT/USDT** record represented **94.4%** of that loaded sample; after PoolTrace's anomaly quarantine, **12 anomalous records were excluded**, leaving **$27.30M across 8 rankable pools**. The raw-to-rankable difference was **$456.29M**.

| Historical loaded-sample measure | Value |
|---|---:|
| Raw provider-reported TVL | $483.59M |
| Rankable TVL after quarantine | $27.30M |
| Difference excluded from headline rankings | $456.29M |
| Share represented by the flagged record | 94.4% |
| Anomalous records excluded | 12 |
| Rankable pools | 8 of 20 |

**Scope matters:** these figures describe one dated 20-pool provider response, not all Solana TVL. The record was flagged for confusable token symbols, the same token on both sides, and an extreme reported price change. A data-quality anomaly is not proof of fraud or a security verdict.

## Try it first

Open the public app at **https://pooltrace.vercel.app/app** and choose one of the four guided presets at the top of the landing page or workspace Overview:

1. **The $456M illusion** — compare current raw and rankable TVL, then inspect the dated anomaly case.
2. **PumpSwap drain** — run or restore a Liquidity Radar scan and inspect the largest returned PumpSwap removals, their current-TVL comparisons, and Solscan evidence.
3. **Whale moves pool to pool** — check for a same-sender remove-then-add sequence. If none exists, PoolTrace says so and shows the next-best cross-pool sender observation only when one is present.
4. **Top real pools** — rank the current loaded provider sample by 24-hour volume after high-severity anomaly quarantine.

Every live preset uses provider responses. Missing data remains unavailable; the dated case study is labelled historical and is never presented as a current market snapshot.

## Long Tail hackathon build — Liquidity Radar

**Track:** Trading & Financial Markets · **Hackathon:** Long Tail, CoinGecko API × Superteam · **Submission deadline:** 15 December 2026, 23:59 UTC.

Liquidity Radar is the evidence-first cross-pool workflow built on top of PoolTrace's existing explorer:

- Discovers supported Solana pools through GeckoTerminal API v2 and scans up to 10 rankable pools.
- Uses the CoinGecko Onchain API liquidity-events endpoint for up to 50 recent add/remove events per selected pool, with two event requests in flight at a time.
- Calculates event-sample totals and flags large removals only when both the USD amount and current-reported-TVL comparison cross explicit thresholds.
- Detects a possible cross-pool sequence only when the same provider-reported transaction sender removes in one pool and later adds in another within six hours.
- Links event transactions and sender addresses to Solscan; read-only Solana RPC verification is available for transaction evidence.
- Reports DEX discovery pages checked, fallback ordering used, and every page failure by DEX, page and message.

**Interpretation limits:** event value divided by current reported TVL is a comparison, not historical TVL at the event block. A transaction sender may be a router or intermediary; a sender match does not prove beneficial LP ownership or that the same funds moved. Liquidity Radar is a monitoring tool, not an exploit detector, audit, or trading recommendation.

No API key is committed to the repository. The CoinGecko Analyst API key is read only by server-side Vercel routes and must never be included in frontend code or build artifacts.

### Submission checklist

- [x] Public GitHub repository
- [ ] Claim the complimentary CoinGecko Analyst key by 12 December 2026, 23:59 UTC — not independently confirmed
- [ ] Public live demo with the server-side CoinGecko Analyst key — re-check after this branch is deployed
- [ ] End-to-end live Radar scan with real provider records — re-check after this branch is deployed
- [ ] Demo video of no more than three minutes — Emmanuel to record separately
- [x] README attribution and explanation of CoinGecko API usage
- [ ] Two to four screenshots or GIFs from real provider data — Emmanuel to capture separately
- [x] Explanation of meaningful Solana integration: read-only RPC verification and Solscan transaction/address evidence
- [ ] Submission completed on Superteam Earn before 15 December 2026, 23:59 UTC

## What currently works

- Live Solana top-pool discovery and pool search through GeckoTerminal API v2
- Four one-click guided investigation presets on the landing page and workspace Overview
- A dated anomaly case study that separates historical proof from the current provider snapshot
- A read-only pool exit-impact estimator with $1k, $10k and $50k shortcuts; it is explicitly a balanced 50/50 constant-product proxy, not an executable quote
- Pool filters for DEX, minimum liquidity, and minimum 24-hour volume
- Current pool liquidity, 24-hour volume, base-token price, price change, age, and transaction counts when supplied by the provider
- Pool-specific historical price and volume charts from real OHLCV candles
- Pool-specific recent trade feed with wallet addresses and Solscan transaction links
- Provider-reported liquidity additions and removals for supported PumpSwap and Meteora DAMM v2 pools through CoinGecko API
- Cross-pool Liquidity Radar scanning up to 10 supported pools and up to 50 recent events per pool
- Downloadable CSV evidence report with pool, event, sender, timestamp, TVL comparison, and Solscan references
- Large-removal observations and possible same-sender remove-then-add sequences with Solscan evidence links
- Event filters by add/remove type and minimum USD value
- Cursor-based liquidity-event pagination
- DEX liquidity and volume summaries calculated from the pools currently returned by the API
- Browser-persisted watchlist addresses, refreshed from the provider
- Transparent market signals calculated from explicit thresholds on provider-reported metrics
- Manual refresh and optional 60-second refresh of the top-pool list

## Data integrity rules

- The exit-cost estimator uses aggregate provider TVL with an explicitly stated balanced 50/50 constant-product assumption because the pool-list response does not expose both live reserve balances. It is not a swap quote, and concentrated, dynamic or imbalanced pools can differ materially.

- The production frontend contains no sample market figures or fabricated pool, trade, event, or alert records.
- Missing provider fields display as unavailable; they are not silently converted to zero.
- Totals and DEX shares are explicitly scoped to the pools returned by the current API response. They are not presented as total Solana-wide TVL.
- Net buy volume is labelled as trading flow, not liquidity-provider flow.
- Liquidity-event support is currently limited to Solana PumpSwap and Meteora DAMM v2 pools. Other DEXes are shown as unsupported; swap transactions are never relabelled as LP add/remove events.
- CoinGecko liquidity-event history is available from May 2026 onward.
- Liquidity event amounts are positive token quantities; the event `kind` field determines whether liquidity was added or removed.
- Beneficial LP identity, wallet clustering, and common LP ownership are not inferred. Liquidity Radar reports same transaction-sender patterns only; it does not prove that the same LP or funds moved between pools.
- AI insights, exploit detection, and automated security scores are not shown because no validated model or security-audit source is integrated.
- Market signals are threshold-based observations, not security audits or exploit detections.
- Historical TVL snapshots are not currently available in PoolTrace.

## Data providers

### GeckoTerminal public API v2

- Base URL: https://api.geckoterminal.com/api/v2
- Network: `solana`
- Used for pool discovery, pool search, pool metrics, OHLCV history, and recent swaps.
- Provider documentation: https://api.geckoterminal.com/docs/index.html

The public endpoint is rate limited. The DEX pool-list endpoint uses provider DEX IDs exactly as returned by the DEX directory (including the hyphen in `meteora-damm-v2`); page numbers are bounded to 1–10. PoolTrace scans a smaller configured subset and records fallback sort use and failed pages. The dashboard caches responses in memory and only automatically refreshes the top-pool list once per minute. Search and detail requests are user initiated.

### CoinGecko Pro on-chain API

- Base URL: https://pro-api.coingecko.com/api/v3
- Liquidity-events endpoint: `/onchain/networks/solana/pools/{pool_address}/liquidity_events`
- Requires a CoinGecko Analyst plan or higher.
- Current Solana DEX coverage: PumpSwap and Meteora DAMM v2.
- Event history begins in May 2026.
- Supports add/remove filters, minimum USD value, and cursor pagination.

The API key is read only by the serverless route from `COINGECKO_API_KEY`. It is never bundled into the browser. Configure it in Vercel Project Settings → Environment Variables for the environments where the API route will run. The `.env.example` file documents the variable name; do not commit a real key. The paid liquidity-event route is protected by a Vercel Firewall rule (30 GET requests per source IP per 60 seconds), an additional server-side distinct-pool scan budget (20 pools per client per five minutes), request coalescing, and a five-minute shared response cache.


## How CoinGecko API is used

CoinGecko data is part of the product workflow, not a decorative price feed:

- GeckoTerminal API v2 supplies the live Solana pool universe, pool metrics, OHLCV history, and recent swap records used by Overview, Pool Explorer, DEX Overview, Pool Detail, and Trade Activity.
- CoinGecko Onchain API supplies the add/remove liquidity-event records used by Liquidity Events and the new cross-pool Liquidity Radar.
- Liquidity Radar uses event direction, USD event value, timestamp, transaction sender, transaction hash, and pool address to create transparent monitoring observations and a reviewable evidence timeline.
- Protected Analyst+ requests pass through Vercel serverless functions. API keys are server-side only and are never exposed in browser bundles or committed to Git.
- The required attribution appears as **“Built with CoinGecko API”** on the landing page and in the workspace header, with both links pointing to the [official CoinGecko API documentation](https://docs.coingecko.com/reference/introduction).

## How Solana is used

PoolTrace is built around actual Solana DEX pools and Solana transaction references:

- The active network is Solana (network ID: solana) and all pool/token addresses in the live workspace are Solana addresses returned by the data provider.
- Liquidity-event and swap records refer to Solana transactions and transaction-sender addresses.
- Event and sender links open the corresponding transaction/address views in Solscan so a user can independently inspect the on-chain evidence.
- The read-only `/api/solana/verify` route can independently query a pool account or transaction signature through Solana mainnet JSON-RPC, returning account owner/slot or transaction status/slot evidence.
- An optional server-side `SOLANA_RPC_URL` can point to a dedicated HTTPS Solana mainnet RPC provider; if unset, the route uses the public Solana mainnet endpoint.
- Liquidity Radar correlates provider-reported event records across supported Solana pools; it does not claim beneficial wallet ownership or prove that funds moved directly between pools.
- The current product is read-only. It does not request wallet signatures, submit transactions, or custody user assets.


## Product interface

PoolTrace uses a shared visual system across its public landing page and analytics workspace:

- Consistent dark navy surfaces, violet/cyan accent colours, typography, spacing, borders, focus states and button treatments.
- Workspace navigation grouped into Workspace, Explore, Intelligence and Saved.
- Landing page positioning and product explanation organised around Discover, Monitor and Verify.
- Responsive metric cards, charts, filters, event records and pool comparison cards for desktop and mobile.
- Mobile pool comparison actions remain visible without requiring horizontal scrolling.
- Keyboard skip links and visible focus states support more accessible navigation.
- Provider attribution is visible in the landing page and workspace header.

The interface is designed to explain the source and limitations of its data. It does not imply that provider-reported activity is a security verdict or a recommendation to trade.

## Stack

- React 18 and Vite 6
- Vercel Node.js serverless API route for protected CoinGecko Pro requests
- Recharts
- Phosphor Icons

## Run locally

1. Install Node.js 26 (the version pinned by `package.json` and CI).
2. Run `npm install`.
3. Run `npm run dev` for the Vite frontend.
4. To test the serverless API route locally, use the Vercel development runtime (`npx vercel dev`) with `COINGECKO_API_KEY` set in your local environment.

## Build and checks

- `npm run build` creates the production build in `dist`.
- `npm run test:api` tests the serverless route, input validation, provider errors, and DEX mapping using test-only fixtures.
- `npm run test:responsive` runs desktop, tablet, and mobile UI checks. Browser API fixtures are isolated to the test runner and are not bundled into production.
- `npm test` runs the API and responsive test suites.


## Reliability and market research hardening

- GeckoTerminal requests retry transient network, rate-limit, and server errors with bounded backoff.
- DEX discovery uses the provider-canonical `meteora-damm-v2` identifier; after a transient volume-sort failure it can fall back to the documented transaction-count sort, records that fallback, and stops a DEX only after two consecutive failed pages.
- DEX discovery uses the provider-canonical `meteora-damm-v2` identifier; after a transient volume-sort failure it can fall back to the documented transaction-count sort, records that fallback, and stops a DEX only after two consecutive failed pages.
- A bounded in-memory cache keeps recently successful responses available for up to five minutes during provider outages; the interface labels stale data rather than presenting it as live.
- Automatic refresh pauses while the browser tab is hidden and does not start overlapping refreshes.
- The Overview includes field-by-field data coverage and cache freshness for the loaded pool set.
- Market Signals include explicit evidence and trigger rules for price movement, volume-to-reported-liquidity turnover, net trading flow, and transaction-count skew. Transaction-count skew is not described as trade-size or volume imbalance.
- CoinGecko key type is detected server-side. Demo and paid keys use their matching API hosts and headers; the Analyst+ liquidity-events endpoint returns a clear upgrade message when a Demo key is detected.
- These improvements do not add fabricated market data, wallet clustering, historical TVL, or automated security scores.


Freshness policy: stale fallback is limited to the top-pool list, search results and saved-pool lookups, where the interface explicitly labels cached data. Pool detail, OHLCV and trade requests fail visibly rather than showing cached records as if they were current.


## Expanded pool research workflow

- Pool Explorer can request additional GeckoTerminal result pages, up to ten pages per session. Repeated pool addresses are discarded, and pagination stops when the provider returns no new records.
- Cross-pool comparison supports up to three selected pools and compares only provider-reported fields: liquidity, 24H volume, volume-to-reported-TVL ratio, base-token price, price change, net trading flow, transactions, market cap, FDV, and pool age.
- Liquidity concentration reports the largest-pool share, top-five share, and HHI across the currently loaded pool result set only. It is not a Solana-wide concentration estimate or a safety score.
- Trade Activity summarizes the returned trade sample, separates buy and sell records, shows volume coverage, and supports side and size filters plus newest/largest sorting. Sample totals are not represented as complete market totals.
- Vercel rewrites /app and nested /app/* requests to /index.html for BrowserRouter refresh support. API routes remain outside these rewrite patterns.
- Vercel has a sensitive COINGECKO_API_KEY configured for Production and a branch-scoped Preview environment; the key is read only by the serverless route and is never exposed to the browser. The route auto-detects Demo versus Pro credentials, and liquidity events require Analyst or higher.

The Liquidity Radar, provider safeguards, responsive UI and accessibility changes were merged into main on 5 December 2026 and deployed to the Production Vercel project. The production deployment is marked READY at https://pooltrace.vercel.app. The repository's automated build, API tests and responsive UI checks passed for the merge commit. A live successful CoinGecko liquidity-events request is still required to confirm the configured production key's current plan entitlement and provider access.

## Liquidity stress lab and reproducible receipts (integration upgrade)

- Radar now models hypothetical proportional liquidity withdrawal and order size from a rankable provider pool snapshot. The balanced constant-product proxy uses half of reported TVL as each side's USD reserve; modeled average execution impact is order/(reserve+order). This excludes fees, routing, dynamic and concentrated liquidity, and is not a live quote or risk verdict.
- The lab labels snapshot freshness and refuses invalid/missing liquidity or scenario inputs. No new provider calls or wallet privileges are needed.
- A successful Radar scan can be exported as a JSON evidence receipt containing coverage, source, timestamp, transaction references and SHA-256 of the exact UTF-8 payloadJson string. Recompute the digest against an independently trusted hash to detect changes. This is not a signature, on-chain timestamp or proof of source accuracy.
- New unit and responsive checks cover scenario calculations, input rejection, evidence hashing and export.

## Historical monitoring and LP planning (integration upgrade)

- The GeckoTerminal catch-all is replaced with an explicit `/api/gecko-proxy` function and a narrow `/api/gecko/:path*` rewrite, retaining the same upstream allowlist, validation, budgets and caching. Existing browser API URLs stay unchanged. The protected CoinGecko events route is unchanged.
- The browser preserves the proxy's original `X-Data-Fetched-At` instead of assigning a new timestamp on cached replies. The local history records only fresh, timestamped, rankable top-pool observations while the workspace is open. Limits: 40 pools per response, five-minute minimum interval per pool, 2,400 records, 30 days. This is not a continuous data service, historical backfill or complete Solana history. TVL changes may reflect price changes rather than LP actions. Alert threshold crossings are computed from retained observations, not push notifications.
- LP planner compares an idealized balanced full-range constant-product LP with holding both assets, using relative price change and user-entered fees. It does not quote protocol-specific positions or predict fees or returns.

## Design system — Graphite & Mint

The integration redesign uses shared semantic tokens, restrained typography, a real provider-backed landing preview, clear tool links, task-based research cards, grouped workspace navigation and a scan-first Radar with in-page jumps. Charts, tables, filters, forms and states retain the existing data contracts. Motion is brief and respects reduced-motion preferences. Existing Phosphor icons are retained; no third-party gallery assets or fonts are copied. Design inspiration references: curated.design, landing.love, saaspo.com, navbar.gallery, cta.gallery, appmotion.design, mobbin.com, rebrand.gallery, hugeicons.com, component.gallery, awwwards.com, land-book.com, refero.design, onepagelove.com, lapa.ninja, siteinspire.com, dribbble.com, behance.net, httpster.net, recent.design, footer.design.

## Mobile-first navigation and progressive disclosure

Restores the original navy/violet/cyan brand. Landing opens Explore first. Mobile navigation exposes Home, Explore, Activity and Saved; all existing routes remain in the drawer. Explore prioritizes pool identity, reported TVL and 24h price change on mobile, with extra fields available in pool detail. Filters and concentration/coverage are expandable. Pool detail separates independent verification into its own tab. Radar uses Activity, Stress test, History and LP planner tabs; switching tabs preserves active scan and form state. Existing data, provider security and read-only architecture are unchanged. No external animation or icon dependencies added.

Mobile layout collision fix: pool identity, TVL, price change and action controls occupy explicit non-overlapping grid areas; legacy absolute-positioned action rules are neutralized. Token badges remain within a reserved 36px avatar column. Icon glyphs are 17px with 44px hit targets. Responsive tests now assert row-level geometry across mobile widths and flagged fixtures, not only document width.

Investigation-first Home: direct actions to Explore, Radar, flagged data and Saved; advanced market summary is collapsed. Flagged pool cards and volume bars open pool details. Completed Radar scans can be explicitly saved locally (up to 12 reports, no silent eviction), reopened and exported with their original evidence digest. The watchlist gives immediate persistence-aware feedback. Local reports are device/browser-specific, not cloud accounts or new live data.
